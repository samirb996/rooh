import { AUDIO_CACHE_NAME, getAyahAudioUrl } from './audioCache';
import { fixVideoBlobDuration } from './mediaDurationFix';
import {
  drawIslamicCardFrame,
  type RenderIslamicCardOptions,
  type ShareCardFormat,
} from './shareImage';

export interface VideoExportAyah {
  surahNumber: number;
  nInSurah: number;
  formattedText: string;
}

export type VideoDisplayMode = 'synced' | 'all';

export interface VideoExportProgress {
  phase: 'loading_audio' | 'recording' | 'finalizing';
  percent: number;
  currentIndex: number;
  totalCount: number;
}

export interface ExportAyahVideoOptions {
  ayahs: VideoExportAyah[];
  reciterId: string;
  reciterName: string;
  cardOptions: RenderIslamicCardOptions;
  displayMode: VideoDisplayMode;
  locale: 'ar' | 'en';
  onProgress?: (progress: VideoExportProgress) => void;
  signal?: AbortSignal;
}

export interface ExportAyahVideoResult {
  blob: Blob;
  mimeType: string;
  ext: 'mp4' | 'webm';
  durationSec: number;
}

export const MAX_VIDEO_AYAHS = 7;

export function isVideoExportSupported(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const hasMediaRecorder = typeof MediaRecorder !== 'undefined';
  const hasAudioContext =
    typeof AudioContext !== 'undefined' ||
    typeof (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext !==
      'undefined';
  const testCanvas = document.createElement('canvas');
  const hasCaptureStream = typeof testCanvas.captureStream === 'function';
  return hasMediaRecorder && hasAudioContext && hasCaptureStream;
}

export function pickSupportedVideoMimeType(): { mimeType: string; ext: 'mp4' | 'webm' } {
  const candidates: Array<{ mimeType: string; ext: 'mp4' | 'webm' }> = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];

  if (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function') {
    for (const c of candidates) {
      if (MediaRecorder.isTypeSupported(c.mimeType)) {
        return c;
      }
    }
  }
  return { mimeType: 'video/webm', ext: 'webm' };
}

async function fetchAyahAudioBuffer(
  reciterId: string,
  surahNumber: number,
  ayahNumberInSurah: number,
  signal?: AbortSignal
): Promise<ArrayBuffer> {
  const url = getAyahAudioUrl(reciterId, surahNumber, ayahNumberInSurah);

  // 1. Offline-first: check local CacheStorage (quran-audio-v1) so downloaded surahs export 100% offline
  if (typeof caches !== 'undefined') {
    try {
      const hasCache = await caches.has(AUDIO_CACHE_NAME);
      if (hasCache) {
        const cache = await caches.open(AUDIO_CACHE_NAME);
        const match = await cache.match(url);
        if (match && match.ok) {
          return await match.arrayBuffer();
        }
      }
    } catch {
      // Fall back to network
    }
  }

  // 2. Network fetch with CORS directly from EveryAyah public CDN (zero server cost)
  const response = await fetch(url, { mode: 'cors', signal });
  if (!response.ok) {
    throw new Error(`AUDIO_FETCH_FAILED_${response.status}`);
  }
  return await response.arrayBuffer();
}

function getVideoDimensions(format: ShareCardFormat): { width: number; height: number } {
  if (format === 'story') return { width: 1080, height: 1920 };
  if (format === 'portrait') return { width: 1080, height: 1350 };
  return { width: 1080, height: 1080 };
}

/**
 * Exports an HD video (MP4 on Safari/Chrome, WebM fallback) completely client-side
 * with synchronized Quran reciter audio, animated audio wave, and chosen background/theme.
 */
export async function exportAyahRecitationVideo(
  options: ExportAyahVideoOptions
): Promise<ExportAyahVideoResult> {
  if (!isVideoExportSupported()) {
    throw new Error('VIDEO_EXPORT_UNSUPPORTED');
  }

  const ayahs = options.ayahs.slice(0, MAX_VIDEO_AYAHS);
  if (ayahs.length === 0) {
    throw new Error('NO_AYAHS_SELECTED');
  }

  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 600)),
      ]);
    } catch {
      // Ignore font timeout
    }
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume().catch(() => {});
  }

  const decodedSegments: Array<{
    ayah: VideoExportAyah;
    buffer: AudioBuffer;
    startSec: number;
    endSec: number;
  }> = [];

  const GAP_SEC = 0.35;
  const INTRO_SEC = 0.25;
  const OUTRO_SEC = 0.55;

  let cleanupDone = false;
  const activeSources: AudioBufferSourceNode[] = [];
  let mediaStream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let rafId = 0;

  const cleanup = () => {
    if (cleanupDone) return;
    cleanupDone = true;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    for (const src of activeSources) {
      try {
        src.stop();
        src.disconnect();
      } catch {
        // Ignore
      }
    }
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Ignore
      }
    }
    if (mediaStream) {
      mediaStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      });
    }
    audioCtx.close().catch(() => {});
  };

  try {
    // 1. Fetch & decode each selected Ayah audio sequentially (light on memory)
    let timelineCursor = INTRO_SEC;
    for (let i = 0; i < ayahs.length; i += 1) {
      if (options.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      options.onProgress?.({
        phase: 'loading_audio',
        percent: Math.round(((i + 0.3) / ayahs.length) * 20),
        currentIndex: i + 1,
        totalCount: ayahs.length,
      });

      const raw = await fetchAyahAudioBuffer(
        options.reciterId,
        ayahs[i].surahNumber,
        ayahs[i].nInSurah,
        options.signal
      );
      if (options.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const decoded = await audioCtx.decodeAudioData(raw.slice(0));
      const startSec = timelineCursor;
      const endSec = startSec + decoded.duration;
      decodedSegments.push({
        ayah: ayahs[i],
        buffer: decoded,
        startSec,
        endSec,
      });
      timelineCursor = endSec + GAP_SEC;
    }

    const totalDurationSec = Math.max(1.5, timelineCursor - GAP_SEC + OUTRO_SEC);

    // 2. Prepare HD Canvas + Audio Graph + MediaRecorder
    const format: ShareCardFormat = options.cardOptions.format ?? 'story';
    const { width, height } = getVideoDimensions(format);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('CANVAS_UNAVAILABLE');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const destNode = audioCtx.createMediaStreamDestination();
    const analyser = audioCtx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.78;
    analyser.connect(destNode);
    const freqData = new Uint8Array(analyser.frequencyBinCount);

    const videoStream = canvas.captureStream(30);
    mediaStream = new MediaStream([
      ...videoStream.getVideoTracks(),
      ...destNode.stream.getAudioTracks(),
    ]);

    const { mimeType, ext } = pickSupportedVideoMimeType();
    const chunks: BlobPart[] = [];

    const recorderOptions: MediaRecorderOptions = {
      videoBitsPerSecond: 8_000_000,
      audioBitsPerSecond: 192_000,
    };
    if (mimeType && MediaRecorder.isTypeSupported(mimeType)) {
      recorderOptions.mimeType = mimeType;
    }
    recorder = new MediaRecorder(mediaStream, recorderOptions);
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) {
        chunks.push(ev.data);
      }
    };

    const reciterLabel =
      options.locale === 'ar'
        ? `بصوت القارئ: ${options.reciterName}`
        : `Reciter: ${options.reciterName}`;

    // Render initial frame before starting MediaRecorder so frame 0 is never black
    drawIslamicCardFrame(
      ctx,
      width,
      height,
      {
        ...options.cardOptions,
        bodyText:
          options.displayMode === 'synced'
            ? decodedSegments[0].ayah.formattedText
            : options.cardOptions.bodyText,
      },
      {
        timeSec: 0,
        slideProgress: 0.35,
        audioLevel: 0.15,
        reciterName: reciterLabel,
        slideBadge:
          options.displayMode === 'synced' && ayahs.length > 1
            ? options.locale === 'ar'
              ? `الآية ١ من ${ayahs.length}`
              : `Ayah 1 of ${ayahs.length}`
            : undefined,
      }
    );

    const recordingPromise = new Promise<ExportAyahVideoResult>((resolve, reject) => {
      if (!recorder) {
        reject(new Error('RECORDER_INIT_FAILED'));
        return;
      }

      const onAbort = () => {
        cleanup();
        reject(new DOMException('Aborted', 'AbortError'));
      };
      options.signal?.addEventListener('abort', onAbort, { once: true });

      recorder.onerror = () => {
        options.signal?.removeEventListener('abort', onAbort);
        cleanup();
        reject(new Error('MEDIA_RECORDER_ERROR'));
      };

      recorder.onstop = async () => {
        options.signal?.removeEventListener('abort', onAbort);
        if (options.signal?.aborted) {
          cleanup();
          reject(new DOMException('Aborted', 'AbortError'));
          return;
        }
        options.onProgress?.({
          phase: 'finalizing',
          percent: 99,
          currentIndex: ayahs.length,
          totalCount: ayahs.length,
        });
        const actualMime = recorder?.mimeType || mimeType || 'video/webm';
        const actualExt: 'mp4' | 'webm' = actualMime.includes('mp4') ? 'mp4' : ext;
        const rawBlob = new Blob(chunks, { type: actualMime });
        const fixedBlob = await fixVideoBlobDuration(
          rawBlob,
          Math.round(totalDurationSec * 1000),
          actualMime
        );
        options.onProgress?.({
          phase: 'finalizing',
          percent: 100,
          currentIndex: ayahs.length,
          totalCount: ayahs.length,
        });
        cleanup();
        resolve({
          blob: fixedBlob,
          mimeType: actualMime,
          ext: actualExt,
          durationSec: totalDurationSec,
        });
      };

      // Start recording without short timeslice so container metadata stays clean & unified
      recorder.start();
      const audioBaseTime = audioCtx.currentTime + 0.05;
      for (const seg of decodedSegments) {
        const source = audioCtx.createBufferSource();
        source.buffer = seg.buffer;
        source.connect(analyser);
        source.start(audioBaseTime + seg.startSec);
        activeSources.push(source);
      }

      const renderLoop = () => {
        if (options.signal?.aborted || cleanupDone) return;
        const elapsed = Math.max(0, audioCtx.currentTime - audioBaseTime);

        // Compute normalized voice energy for animated waveform
        analyser.getByteFrequencyData(freqData);
        let sum = 0;
        const binCount = Math.min(28, freqData.length);
        for (let b = 0; b < binCount; b += 1) {
          sum += freqData[b];
        }
        const audioLevel = binCount > 0 ? Math.min(1, sum / (binCount * 165)) : 0.2;

        // Identify active Ayah segment
        let activeIdx = decodedSegments.length - 1;
        for (let i = 0; i < decodedSegments.length; i += 1) {
          if (elapsed <= decodedSegments[i].endSec + GAP_SEC * 0.6) {
            activeIdx = i;
            break;
          }
        }
        const activeSeg = decodedSegments[activeIdx];
        const segDur = Math.max(0.5, activeSeg.endSec - activeSeg.startSec);
        const slideProgress = Math.max(0, Math.min(1, (elapsed - activeSeg.startSec) / segDur));

        const frameBody =
          options.displayMode === 'synced'
            ? activeSeg.ayah.formattedText
            : options.cardOptions.bodyText;

        const slideBadge =
          options.displayMode === 'synced' && ayahs.length > 1
            ? options.locale === 'ar'
              ? `الآية ${activeIdx + 1} من ${ayahs.length}`
              : `Ayah ${activeIdx + 1} of ${ayahs.length}`
            : undefined;

        drawIslamicCardFrame(
          ctx,
          width,
          height,
          {
            ...options.cardOptions,
            bodyText: frameBody,
            showBasmalah:
              Boolean(options.cardOptions.showBasmalah) &&
              (options.displayMode === 'all' || activeIdx === 0),
          },
          {
            timeSec: elapsed,
            slideProgress: activeIdx === 0 && elapsed < INTRO_SEC ? 0.5 : slideProgress,
            audioLevel,
            reciterName: reciterLabel,
            slideBadge,
          }
        );

        const recPercent = 20 + Math.min(78, Math.round((elapsed / totalDurationSec) * 78));
        options.onProgress?.({
          phase: 'recording',
          percent: recPercent,
          currentIndex: activeIdx + 1,
          totalCount: ayahs.length,
        });

        if (elapsed >= totalDurationSec) {
          if (recorder && recorder.state === 'recording') {
            recorder.stop();
          }
          return;
        }
        rafId = requestAnimationFrame(renderLoop);
      };

      rafId = requestAnimationFrame(renderLoop);
    });

    return await recordingPromise;
  } catch (err) {
    cleanup();
    throw err;
  }
}
