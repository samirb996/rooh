import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { AUDIO_CACHE_NAME, getAyahAudioUrl } from './audioCache';
import { fixVideoBlobDuration } from './mediaDurationFix';
import {
  drawIslamicCardFrame,
  drawOutroSceneFrame,
  type RenderIslamicCardOptions,
  type ShareBrandWatermark,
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
  /** Optional 2-second closing outro card with dynamic QR Code & app name (default: false) */
  includeOutroCard?: boolean;
  outroBrand?: ShareBrandWatermark | null;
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
export const OUTRO_CARD_DURATION_SEC = 2.0;

interface DecodedSegment {
  ayah: VideoExportAyah;
  buffer: AudioBuffer;
  startSec: number;
  endSec: number;
}

export function isWebCodecsMp4Supported(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    typeof VideoEncoder !== 'undefined' &&
    typeof AudioEncoder !== 'undefined' &&
    typeof VideoFrame !== 'undefined' &&
    typeof AudioData !== 'undefined' &&
    typeof OfflineAudioContext !== 'undefined'
  );
}

export function isVideoExportSupported(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (isWebCodecsMp4Supported()) return true;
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

function getDimensions(format: ShareCardFormat, tier: '1080p' | '720p'): { width: number; height: number } {
  if (tier === '720p') {
    if (format === 'story') return { width: 720, height: 1280 };
    if (format === 'portrait') return { width: 720, height: 900 };
    return { width: 720, height: 720 };
  }
  if (format === 'story') return { width: 1080, height: 1920 };
  if (format === 'portrait') return { width: 1080, height: 1350 };
  return { width: 1080, height: 1080 };
}

/**
 * Selects the highest-compatibility H.264 VideoEncoder config (prefers 1080p, falls back to 720p).
 */
async function pickWebCodecsVideoConfig(
  format: ShareCardFormat
): Promise<{
  config: VideoEncoderConfig;
  width: number;
  height: number;
} | null> {
  const attempts: Array<{ tier: '1080p' | '720p'; codec: string; bitrate: number }> = [
    { tier: '1080p', codec: 'avc1.420028', bitrate: 6_000_000 }, // H.264 Baseline L4.0 (universal WhatsApp/IG/iOS)
    { tier: '1080p', codec: 'avc1.640028', bitrate: 6_000_000 }, // H.264 High L4.0
    { tier: '1080p', codec: 'avc1.4d0028', bitrate: 6_000_000 }, // H.264 Main L4.0
    { tier: '720p', codec: 'avc1.42001f', bitrate: 4_000_000 },  // H.264 Baseline L3.1
    { tier: '720p', codec: 'avc1.64001f', bitrate: 4_000_000 },  // H.264 High L3.1
  ];

  for (const a of attempts) {
    const { width, height } = getDimensions(format, a.tier);
    for (const hw of ['prefer-hardware', 'no-preference'] as const) {
      const candidate: VideoEncoderConfig = {
        codec: a.codec,
        width,
        height,
        bitrate: a.bitrate,
        framerate: 30,
        hardwareAcceleration: hw,
        avc: { format: 'avc' },
      };
      try {
        const res = await VideoEncoder.isConfigSupported(candidate);
        if (res.supported) {
          return { config: candidate, width, height };
        }
      } catch {
        // Try next candidate
      }
    }
  }
  return null;
}

/**
 * Selects the best AAC AudioEncoder config supported by the browser (48kHz stereo preferred).
 */
async function pickWebCodecsAudioConfig(): Promise<{
  config: AudioEncoderConfig;
  sampleRate: number;
  numberOfChannels: number;
} | null> {
  const attempts: Array<{ sampleRate: number; numberOfChannels: number; bitrate: number }> = [
    { sampleRate: 48000, numberOfChannels: 2, bitrate: 128_000 },
    { sampleRate: 44100, numberOfChannels: 2, bitrate: 128_000 },
    { sampleRate: 48000, numberOfChannels: 1, bitrate: 96_000 },
    { sampleRate: 44100, numberOfChannels: 1, bitrate: 96_000 },
  ];

  for (const a of attempts) {
    const candidate: AudioEncoderConfig = {
      codec: 'mp4a.40.2',
      sampleRate: a.sampleRate,
      numberOfChannels: a.numberOfChannels,
      bitrate: a.bitrate,
    };
    try {
      const res = await AudioEncoder.isConfigSupported(candidate);
      if (res.supported) {
        return {
          config: candidate,
          sampleRate: a.sampleRate,
          numberOfChannels: a.numberOfChannels,
        };
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

/**
 * Mixes all decoded Ayah AudioBuffers into a single seamless AudioBuffer at exact target sampleRate.
 */
async function mixSegmentsToAudioBuffer(
  segments: DecodedSegment[],
  totalDurationSec: number,
  sampleRate: number,
  numberOfChannels: number
): Promise<AudioBuffer> {
  const totalFrames = Math.ceil(totalDurationSec * sampleRate);
  const offlineCtx = new OfflineAudioContext(numberOfChannels, totalFrames, sampleRate);

  for (const seg of segments) {
    const source = offlineCtx.createBufferSource();
    source.buffer = seg.buffer;
    source.connect(offlineCtx.destination);
    source.start(seg.startSec);
  }

  return await offlineCtx.startRendering();
}

/**
 * Computes normalized RMS audio level (0..1) around a given time window for smooth animated waveform.
 */
function computeFrameAudioLevel(
  mixed: AudioBuffer,
  timeSec: number,
  windowSec = 0.04
): number {
  const ch0 = mixed.getChannelData(0);
  const start = Math.max(0, Math.floor((timeSec - windowSec / 2) * mixed.sampleRate));
  const end = Math.min(ch0.length, Math.ceil((timeSec + windowSec / 2) * mixed.sampleRate));
  if (end <= start) return 0.12;
  let sumSq = 0;
  const step = Math.max(1, Math.floor((end - start) / 256));
  let count = 0;
  for (let i = start; i < end; i += step) {
    const s = ch0[i];
    sumSq += s * s;
    count += 1;
  }
  const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
  return Math.min(1, rms * 3.8);
}

/**
 * PRIMARY ENGINE: WebCodecs (H.264 + AAC) + mp4-muxer (fast-start non-fragmented progressive MP4).
 *
 * Guarantees:
 * - True progressive MP4 (`ftyp isom` + `moov` before `mdat`) accepted by WhatsApp, Instagram,
 *   TikTok, Facebook, Telegram, iOS Photos, and Android Gallery.
 * - Exact frame-accurate duration (NEVER 0:00 or 0:01).
 * - Faster-than-realtime encoding with ZERO dropped frames.
 */
async function exportWithWebCodecsMp4(params: {
  options: ExportAyahVideoOptions;
  segments: DecodedSegment[];
  totalDurationSec: number;
  videoChoice: { config: VideoEncoderConfig; width: number; height: number };
  audioChoice: { config: AudioEncoderConfig; sampleRate: number; numberOfChannels: number };
}): Promise<ExportAyahVideoResult> {
  const { options, segments, totalDurationSec, videoChoice, audioChoice } = params;
  const { width, height } = videoChoice;
  const FPS = 30;
  const GAP_SEC = 0.35;
  const INTRO_SEC = 0.25;
  const totalFrames = Math.max(1, Math.round(totalDurationSec * FPS));
  const frameDurationUs = Math.round(1_000_000 / FPS);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('CANVAS_UNAVAILABLE');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const target = new ArrayBufferTarget();
  const muxer = new Muxer({
    target,
    video: {
      codec: 'avc',
      width,
      height,
    },
    audio: {
      codec: 'aac',
      numberOfChannels: audioChoice.numberOfChannels,
      sampleRate: audioChoice.sampleRate,
    },
    fastStart: 'in-memory',
    firstTimestampBehavior: 'offset',
  });

  let encodeError: Error | null = null;

  const videoEncoder = new VideoEncoder({
    output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });
  videoEncoder.configure(videoChoice.config);

  const audioEncoder = new AudioEncoder({
    output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
    error: (err) => {
      encodeError = err instanceof Error ? err : new Error(String(err));
    },
  });
  audioEncoder.configure(audioChoice.config);

  try {
    // 1. Mix seamless stereo/mono AudioBuffer and feed exact AAC AudioData chunks
    options.onProgress?.({
      phase: 'recording',
      percent: 22,
      currentIndex: 1,
      totalCount: segments.length,
    });

    const mixedAudio = await mixSegmentsToAudioBuffer(
      segments,
      totalDurationSec,
      audioChoice.sampleRate,
      audioChoice.numberOfChannels
    );

    const CHUNK_FRAMES = 4096;
    const chCount = audioChoice.numberOfChannels;
    const totalSamples = mixedAudio.length;
    const channelArrays: Float32Array[] = [];
    for (let c = 0; c < chCount; c += 1) {
      channelArrays.push(mixedAudio.getChannelData(c));
    }

    for (let offset = 0; offset < totalSamples; offset += CHUNK_FRAMES) {
      if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      if (encodeError) throw encodeError;

      const count = Math.min(CHUNK_FRAMES, totalSamples - offset);
      const planar = new Float32Array(count * chCount);
      for (let c = 0; c < chCount; c += 1) {
        planar.set(channelArrays[c].subarray(offset, offset + count), c * count);
      }

      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate: audioChoice.sampleRate,
        numberOfFrames: count,
        numberOfChannels: chCount,
        timestamp: Math.round((offset / audioChoice.sampleRate) * 1_000_000),
        data: planar,
      });
      audioEncoder.encode(audioData);
      audioData.close();

      while (audioEncoder.encodeQueueSize > 8) {
        await new Promise((r) => setTimeout(r, 4));
      }
    }

    // 2. Render & encode every exact video frame deterministically (faster than real-time!)
    const reciterLabel =
      options.locale === 'ar'
        ? `بصوت القارئ: ${options.reciterName}`
        : `Reciter: ${options.reciterName}`;

    const hasOutroCard = Boolean(options.includeOutroCard && options.outroBrand);
    const contentDurationSec = totalDurationSec - (hasOutroCard ? OUTRO_CARD_DURATION_SEC : 0);

    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx += 1) {
      if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      if (encodeError) throw encodeError;

      const elapsed = frameIdx / FPS;
      const inOutro = hasOutroCard && options.outroBrand && elapsed >= contentDurationSec;

      let activeIdx = segments.length - 1;
      for (let i = 0; i < segments.length; i += 1) {
        if (elapsed <= segments[i].endSec + GAP_SEC * 0.6) {
          activeIdx = i;
          break;
        }
      }

      if (inOutro && options.outroBrand) {
        const outroProgress = Math.max(
          0,
          Math.min(1, (elapsed - contentDurationSec) / OUTRO_CARD_DURATION_SEC)
        );
        drawOutroSceneFrame(
          ctx,
          width,
          height,
          options.cardOptions,
          options.outroBrand,
          options.locale,
          outroProgress
        );
      } else {
        const audioLevel = computeFrameAudioLevel(mixedAudio, elapsed);
        const activeSeg = segments[activeIdx];
        const segDur = Math.max(0.5, activeSeg.endSec - activeSeg.startSec);
        const slideProgress = Math.max(0, Math.min(1, (elapsed - activeSeg.startSec) / segDur));

        const frameBody =
          options.displayMode === 'synced'
            ? activeSeg.ayah.formattedText
            : options.cardOptions.bodyText;

        const slideBadge =
          options.displayMode === 'synced' && segments.length > 1
            ? options.locale === 'ar'
              ? `الآية ${activeIdx + 1} من ${segments.length}`
              : `Ayah ${activeIdx + 1} of ${segments.length}`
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
      }

      const frame = new VideoFrame(canvas, {
        timestamp: frameIdx * frameDurationUs,
        duration: frameDurationUs,
      });
      videoEncoder.encode(frame, { keyFrame: frameIdx % (FPS * 2) === 0 });
      frame.close();

      // Backpressure so mobile GPU/RAM stays cool and responsive
      while (videoEncoder.encodeQueueSize > 4) {
        await new Promise((r) => setTimeout(r, 4));
      }

      if (frameIdx % 6 === 0 || frameIdx === totalFrames - 1) {
        const recPercent = 25 + Math.min(72, Math.round(((frameIdx + 1) / totalFrames) * 72));
        options.onProgress?.({
          phase: 'recording',
          percent: recPercent,
          currentIndex: activeIdx + 1,
          totalCount: segments.length,
        });
        // Yield briefly to keep UI progress bar buttery smooth
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    options.onProgress?.({
      phase: 'finalizing',
      percent: 98,
      currentIndex: segments.length,
      totalCount: segments.length,
    });

    await Promise.all([videoEncoder.flush(), audioEncoder.flush()]);
    if (encodeError) throw encodeError;

    muxer.finalize();

    const buffer = target.buffer;
    const blob = new Blob([buffer], { type: 'video/mp4' });

    options.onProgress?.({
      phase: 'finalizing',
      percent: 100,
      currentIndex: segments.length,
      totalCount: segments.length,
    });

    return {
      blob,
      mimeType: 'video/mp4',
      ext: 'mp4',
      durationSec: totalDurationSec,
    };
  } finally {
    try {
      if (videoEncoder.state !== 'closed') videoEncoder.close();
    } catch {
      // Ignore
    }
    try {
      if (audioEncoder.state !== 'closed') audioEncoder.close();
    } catch {
      // Ignore
    }
  }
}

/**
 * FALLBACK ENGINE: MediaRecorder + binary duration patcher (for browsers lacking WebCodecs H.264/AAC).
 */
async function exportWithMediaRecorderFallback(params: {
  options: ExportAyahVideoOptions;
  segments: DecodedSegment[];
  totalDurationSec: number;
  audioCtx: AudioContext;
}): Promise<ExportAyahVideoResult> {
  const { options, segments, totalDurationSec, audioCtx } = params;
  const GAP_SEC = 0.35;
  const INTRO_SEC = 0.25;
  const format: ShareCardFormat = options.cardOptions.format ?? 'story';
  const { width, height } = getDimensions(format, '720p');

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
  const mediaStream = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...destNode.stream.getAudioTracks(),
  ]);

  const { mimeType, ext } = pickSupportedVideoMimeType();
  const chunks: BlobPart[] = [];
  const activeSources: AudioBufferSourceNode[] = [];
  let rafId = 0;
  let cleaned = false;

  const recorderOptions: MediaRecorderOptions = {
    videoBitsPerSecond: 4_500_000,
    audioBitsPerSecond: 128_000,
  };
  if (mimeType && MediaRecorder.isTypeSupported(mimeType)) {
    recorderOptions.mimeType = mimeType;
  }
  const recorder = new MediaRecorder(mediaStream, recorderOptions);
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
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
    if (recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Ignore
      }
    }
    mediaStream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // Ignore
      }
    });
  };

  const reciterLabel =
    options.locale === 'ar'
      ? `بصوت القارئ: ${options.reciterName}`
      : `Reciter: ${options.reciterName}`;

  drawIslamicCardFrame(
    ctx,
    width,
    height,
    {
      ...options.cardOptions,
      bodyText:
        options.displayMode === 'synced'
          ? segments[0].ayah.formattedText
          : options.cardOptions.bodyText,
    },
    {
      timeSec: 0,
      slideProgress: 0.35,
      audioLevel: 0.15,
      reciterName: reciterLabel,
    }
  );

  try {
    return await new Promise<ExportAyahVideoResult>((resolve, reject) => {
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
        const actualMime = recorder.mimeType || mimeType || 'video/webm';
        const actualExt: 'mp4' | 'webm' = actualMime.includes('mp4') ? 'mp4' : ext;
        const rawBlob = new Blob(chunks, { type: actualMime });
        const fixedBlob = await fixVideoBlobDuration(
          rawBlob,
          Math.round(totalDurationSec * 1000),
          actualMime
        );
        cleanup();
        options.onProgress?.({
          phase: 'finalizing',
          percent: 100,
          currentIndex: segments.length,
          totalCount: segments.length,
        });
        resolve({
          blob: fixedBlob,
          mimeType: actualExt === 'mp4' ? 'video/mp4' : actualMime,
          ext: actualExt,
          durationSec: totalDurationSec,
        });
      };

      recorder.start();
      const audioBaseTime = audioCtx.currentTime + 0.05;
      for (const seg of segments) {
        const source = audioCtx.createBufferSource();
        source.buffer = seg.buffer;
        source.connect(analyser);
        source.start(audioBaseTime + seg.startSec);
        activeSources.push(source);
      }

      const hasOutroCard = Boolean(options.includeOutroCard && options.outroBrand);
      const contentDurationSec = totalDurationSec - (hasOutroCard ? OUTRO_CARD_DURATION_SEC : 0);

      const renderLoop = () => {
        if (options.signal?.aborted || cleaned) return;
        const elapsed = Math.max(0, audioCtx.currentTime - audioBaseTime);
        const inOutro = hasOutroCard && options.outroBrand && elapsed >= contentDurationSec;

        let activeIdx = segments.length - 1;
        for (let i = 0; i < segments.length; i += 1) {
          if (elapsed <= segments[i].endSec + GAP_SEC * 0.6) {
            activeIdx = i;
            break;
          }
        }

        if (inOutro && options.outroBrand) {
          const outroProgress = Math.max(
            0,
            Math.min(1, (elapsed - contentDurationSec) / OUTRO_CARD_DURATION_SEC)
          );
          drawOutroSceneFrame(
            ctx,
            width,
            height,
            options.cardOptions,
            options.outroBrand,
            options.locale,
            outroProgress
          );
        } else {
          analyser.getByteFrequencyData(freqData);
          let sum = 0;
          const binCount = Math.min(28, freqData.length);
          for (let b = 0; b < binCount; b += 1) sum += freqData[b];
          const audioLevel = binCount > 0 ? Math.min(1, sum / (binCount * 165)) : 0.2;

          const activeSeg = segments[activeIdx];
          const segDur = Math.max(0.5, activeSeg.endSec - activeSeg.startSec);
          const slideProgress = Math.max(0, Math.min(1, (elapsed - activeSeg.startSec) / segDur));

          drawIslamicCardFrame(
            ctx,
            width,
            height,
            {
              ...options.cardOptions,
              bodyText:
                options.displayMode === 'synced'
                  ? activeSeg.ayah.formattedText
                  : options.cardOptions.bodyText,
              showBasmalah:
                Boolean(options.cardOptions.showBasmalah) &&
                (options.displayMode === 'all' || activeIdx === 0),
            },
            {
              timeSec: elapsed,
              slideProgress: activeIdx === 0 && elapsed < INTRO_SEC ? 0.5 : slideProgress,
              audioLevel,
              reciterName: reciterLabel,
              slideBadge:
                options.displayMode === 'synced' && segments.length > 1
                  ? options.locale === 'ar'
                    ? `الآية ${activeIdx + 1} من ${segments.length}`
                    : `Ayah ${activeIdx + 1} of ${segments.length}`
                  : undefined,
            }
          );
        }

        const recPercent = 20 + Math.min(78, Math.round((elapsed / totalDurationSec) * 78));
        options.onProgress?.({
          phase: 'recording',
          percent: recPercent,
          currentIndex: activeIdx + 1,
          totalCount: segments.length,
        });

        if (elapsed >= totalDurationSec) {
          if (recorder.state === 'recording') recorder.stop();
          return;
        }
        rafId = requestAnimationFrame(renderLoop);
      };

      rafId = requestAnimationFrame(renderLoop);
    });
  } catch (err) {
    cleanup();
    throw err;
  }
}

/**
 * Exports a genuine, WhatsApp/Instagram/TikTok-compatible progressive HD MP4 video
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

  try {
    // 1. Fetch & decode each selected Ayah audio sequentially (offline CacheStorage first)
    const GAP_SEC = 0.35;
    const INTRO_SEC = 0.25;
    const OUTRO_SEC = 0.55;
    const segments: DecodedSegment[] = [];
    let timelineCursor = INTRO_SEC;

    for (let i = 0; i < ayahs.length; i += 1) {
      if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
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
      if (options.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
      const decoded = await audioCtx.decodeAudioData(raw.slice(0));
      const startSec = timelineCursor;
      const endSec = startSec + decoded.duration;
      segments.push({ ayah: ayahs[i], buffer: decoded, startSec, endSec });
      timelineCursor = endSec + GAP_SEC;
    }

    const outroExtra = options.includeOutroCard && options.outroBrand ? OUTRO_CARD_DURATION_SEC : 0;
    const totalDurationSec = Math.max(1.5, timelineCursor - GAP_SEC + OUTRO_SEC) + outroExtra;

    // 2. Try PRIMARY WebCodecs + mp4-muxer (100% WhatsApp/IG/TikTok compliant progressive H.264/AAC MP4)
    if (isWebCodecsMp4Supported()) {
      const format: ShareCardFormat = options.cardOptions.format ?? 'story';
      const [videoChoice, audioChoice] = await Promise.all([
        pickWebCodecsVideoConfig(format),
        pickWebCodecsAudioConfig(),
      ]);

      if (videoChoice && audioChoice) {
        try {
          return await exportWithWebCodecsMp4({
            options,
            segments,
            totalDurationSec,
            videoChoice,
            audioChoice,
          });
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') throw err;
          // Fall through cleanly to MediaRecorder fallback on any hardware encoder quirk
        }
      }
    }

    // 3. Fallback to hardened MediaRecorder + binary duration patcher
    return await exportWithMediaRecorderFallback({
      options,
      segments,
      totalDurationSec,
      audioCtx,
    });
  } finally {
    audioCtx.close().catch(() => {});
  }
}
