import type { AdhanSoundId, AdhanVoiceId, AppSettings } from '../types/domain';
import type { PrayerId } from './prayerEngine';

export interface AdhanVoiceMeta {
  id: AdhanVoiceId;
  audioPath: string;
  durationSec: number;
  isFajrWithTathwib?: boolean;
  isShortTakbir?: boolean;
  badgeType: 'haram' | 'nabawi' | 'aqsa' | 'fajr' | 'muezzin' | 'takbir';
}

export const ADHAN_CACHE_NAME = 'rouh-adhan-audio-v1';

/**
 * Verified, silence-trimmed, loudness-normalized authentic human Muezzin recordings
 * bundled locally under /public/audio/adhan/ (zero external CDN dependency, zero music).
 */
export const ADHAN_VOICES: readonly AdhanVoiceMeta[] = [
  {
    id: 'makkah',
    audioPath: '/audio/adhan/makkah.mp3',
    durationSec: 198,
    badgeType: 'haram',
  },
  {
    id: 'madinah',
    audioPath: '/audio/adhan/madinah.mp3',
    durationSec: 210,
    badgeType: 'nabawi',
  },
  {
    id: 'aqsa',
    audioPath: '/audio/adhan/aqsa.mp3',
    durationSec: 230,
    badgeType: 'aqsa',
  },
  {
    id: 'alafasy-fajr',
    audioPath: '/audio/adhan/alafasy-fajr.mp3',
    durationSec: 187,
    isFajrWithTathwib: true,
    badgeType: 'fajr',
  },
  {
    id: 'qatami',
    audioPath: '/audio/adhan/qatami.mp3',
    durationSec: 132,
    badgeType: 'muezzin',
  },
  {
    id: 'abdulbasit',
    audioPath: '/audio/adhan/abdulbasit.mp3',
    durationSec: 133,
    badgeType: 'muezzin',
  },
  {
    id: 'ali-mulla',
    audioPath: '/audio/adhan/ali-mulla.mp3',
    durationSec: 186,
    badgeType: 'haram',
  },
  {
    id: 'cairo',
    audioPath: '/audio/adhan/cairo.mp3',
    durationSec: 196,
    badgeType: 'muezzin',
  },
  {
    id: 'makkah-takbir',
    audioPath: '/audio/adhan/makkah-takbir.mp3',
    durationSec: 17,
    isShortTakbir: true,
    badgeType: 'takbir',
  },
  {
    id: 'madinah-takbir',
    audioPath: '/audio/adhan/madinah-takbir.mp3',
    durationSec: 17,
    isShortTakbir: true,
    badgeType: 'takbir',
  },
  {
    id: 'aqsa-takbir',
    audioPath: '/audio/adhan/aqsa-takbir.mp3',
    durationSec: 18,
    isShortTakbir: true,
    badgeType: 'takbir',
  },
  {
    id: 'qatami-takbir',
    audioPath: '/audio/adhan/qatami-takbir.mp3',
    durationSec: 15,
    isShortTakbir: true,
    badgeType: 'takbir',
  },
] as const;

export function getAdhanVoiceById(voiceId?: string | null): AdhanVoiceMeta {
  const found = ADHAN_VOICES.find((v) => v.id === voiceId);
  return found ?? ADHAN_VOICES[0];
}

export function getAdhanAudioUrl(voiceId: AdhanVoiceId): string {
  return getAdhanVoiceById(voiceId).audioPath;
}

/**
 * Resolves the configured Adhan sound for a specific prayer.
 * - Sunrise ('sunrise') defaults to 'silent' since there is no Islamic Adhan for Sunrise.
 * - All 5 obligatory prayers default to `settings.adhanVoiceId ?? 'makkah'`, unless overridden in `settings.prayerSounds`.
 */
export function resolvePrayerSoundId(
  settings: Pick<AppSettings, 'adhanVoiceId' | 'prayerSounds'>,
  prayerId: PrayerId
): AdhanSoundId {
  const explicit = settings.prayerSounds?.[prayerId];
  if (explicit) {
    if (explicit === 'silent') return 'silent';
    if (ADHAN_VOICES.some((v) => v.id === explicit)) return explicit;
  }
  if (prayerId === 'sunrise') return 'silent';
  return getAdhanVoiceById(settings.adhanVoiceId).id;
}

/**
 * Formats playback seconds into Western-numeral MM:SS (e.g. 03:18).
 */
export function formatAudioTimeMMSS(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const whole = Math.floor(seconds);
  const mins = Math.floor(whole / 60);
  const secs = whole % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface AdhanPlaybackSnapshot {
  voiceId: AdhanVoiceId | null;
  isPlaying: boolean;
  isLoading: boolean;
  currentTimeSec: number;
  durationSec: number;
  error: string | null;
}

type PlaybackListener = (snapshot: AdhanPlaybackSnapshot) => void;

let sharedAudio: HTMLAudioElement | null = null;
let currentSnapshot: AdhanPlaybackSnapshot = {
  voiceId: null,
  isPlaying: false,
  isLoading: false,
  currentTimeSec: 0,
  durationSec: 0,
  error: null,
};
const listeners = new Set<PlaybackListener>();

function emitSnapshot(patch: Partial<AdhanPlaybackSnapshot>): void {
  currentSnapshot = { ...currentSnapshot, ...patch };
  for (const listener of listeners) {
    listener(currentSnapshot);
  }
}

export function getAdhanPlaybackSnapshot(): AdhanPlaybackSnapshot {
  return currentSnapshot;
}

export function subscribeAdhanPlayback(listener: PlaybackListener): () => void {
  listeners.add(listener);
  listener(currentSnapshot);
  return () => {
    listeners.delete(listener);
  };
}

function getOrCreateSharedAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!sharedAudio) {
    const el = new Audio();
    el.preload = 'auto';

    el.addEventListener('loadedmetadata', () => {
      const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : currentSnapshot.durationSec;
      emitSnapshot({ durationSec: dur, isLoading: false });
    });

    el.addEventListener('canplay', () => {
      const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : currentSnapshot.durationSec;
      emitSnapshot({ durationSec: dur, isLoading: false });
    });

    el.addEventListener('playing', () => {
      const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : currentSnapshot.durationSec;
      emitSnapshot({ isPlaying: true, isLoading: false, durationSec: dur, error: null });
    });

    el.addEventListener('pause', () => {
      emitSnapshot({ isPlaying: false, isLoading: false });
    });

    el.addEventListener('timeupdate', () => {
      const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : currentSnapshot.durationSec;
      emitSnapshot({ currentTimeSec: el.currentTime || 0, durationSec: dur });
    });

    el.addEventListener('ended', () => {
      emitSnapshot({ isPlaying: false, isLoading: false, currentTimeSec: 0 });
    });

    el.addEventListener('error', () => {
      emitSnapshot({
        isPlaying: false,
        isLoading: false,
        error: 'audio_load_failed',
      });
    });

    sharedAudio = el;
  }
  return sharedAudio;
}

/**
 * Unlocks the singleton HTMLAudioElement during a user tap (e.g. enabling Mosque Mode)
 * and warms the Cache Storage entry so scheduled prayer-time Adhan auto-plays offline on iOS/Android.
 */
export function unlockAdhanAudio(voiceId: AdhanVoiceId = 'makkah'): void {
  const el = getOrCreateSharedAudio();
  if (!el) return;
  const meta = getAdhanVoiceById(voiceId);

  // Warm Cache API in the background without blocking gesture
  cacheAdhanVoiceOffline(meta.id).catch(() => {});

  // Only prime if not currently playing an active Adhan
  if (!el.paused) return;

  try {
    const prevMuted = el.muted;
    el.muted = true;
    if (!el.src || !el.src.endsWith(meta.audioPath)) {
      el.src = meta.audioPath;
    }
    const playPromise = el.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          el.pause();
          el.currentTime = 0;
          el.muted = prevMuted;
          emitSnapshot({ isPlaying: false, isLoading: false, currentTimeSec: 0 });
        })
        .catch(() => {
          el.muted = prevMuted;
        });
    } else {
      el.pause();
      el.muted = prevMuted;
    }
  } catch {
    el.muted = false;
  }
}

/**
 * Starts real human Muezzin Adhan playback immediately and returns a cleanup/stop callback.
 */
export function startAdhanPlayback(voiceId: AdhanVoiceId): () => void {
  const el = getOrCreateSharedAudio();
  const meta = getAdhanVoiceById(voiceId);

  if (!el) {
    return () => {};
  }

  try {
    el.pause();
  } catch {
    // ignore
  }

  el.muted = false;
  el.volume = 1;
  if (!el.src || !el.src.endsWith(meta.audioPath)) {
    el.src = meta.audioPath;
  }
  try {
    el.currentTime = 0;
  } catch {
    // ignore before metadata
  }

  emitSnapshot({
    voiceId: meta.id,
    isPlaying: false,
    isLoading: true,
    currentTimeSec: 0,
    durationSec: meta.durationSec,
    error: null,
  });

  // Ensure offline caching for future offline prayer triggers
  cacheAdhanVoiceOffline(meta.id).catch(() => {});

  try {
    const p = el.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        emitSnapshot({
          isPlaying: false,
          isLoading: false,
          error: 'autoplay_blocked',
        });
      });
    }
  } catch {
    emitSnapshot({
      isPlaying: false,
      isLoading: false,
      error: 'autoplay_blocked',
    });
  }

  return () => {
    stopAdhanPlayback();
  };
}

export function toggleAdhanPause(fallbackVoiceId: AdhanVoiceId = 'makkah'): void {
  const el = getOrCreateSharedAudio();
  if (!el) return;

  if (!currentSnapshot.voiceId || !el.src) {
    startAdhanPlayback(fallbackVoiceId);
    return;
  }

  if (el.paused) {
    el.muted = false;
    const p = el.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {
        emitSnapshot({ isPlaying: false, isLoading: false, error: 'autoplay_blocked' });
      });
    }
  } else {
    el.pause();
  }
}

export function stopAdhanPlayback(): void {
  if (sharedAudio) {
    try {
      sharedAudio.pause();
      sharedAudio.currentTime = 0;
    } catch {
      // ignore
    }
  }
  emitSnapshot({
    voiceId: null,
    isPlaying: false,
    isLoading: false,
    currentTimeSec: 0,
    error: null,
  });
}

export async function cacheAdhanVoiceOffline(voiceId: AdhanVoiceId): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window)) return false;
  const url = getAdhanAudioUrl(voiceId);
  try {
    const cache = await window.caches.open(ADHAN_CACHE_NAME);
    const existing = await cache.match(url);
    if (existing) return true;
    const res = await fetch(url);
    if (res.ok) {
      await cache.put(url, res.clone());
      return true;
    }
  } catch {
    // Offline or storage restricted
  }
  return false;
}

export async function isAdhanVoiceCachedOffline(voiceId: AdhanVoiceId): Promise<boolean> {
  if (typeof window === 'undefined' || !('caches' in window)) return false;
  try {
    const cache = await window.caches.open(ADHAN_CACHE_NAME);
    const match = await cache.match(getAdhanAudioUrl(voiceId));
    return Boolean(match);
  } catch {
    return false;
  }
}

export async function listCachedAdhanVoices(): Promise<Set<AdhanVoiceId>> {
  const result = new Set<AdhanVoiceId>();
  if (typeof window === 'undefined' || !('caches' in window)) return result;
  try {
    const cache = await window.caches.open(ADHAN_CACHE_NAME);
    for (const v of ADHAN_VOICES) {
      const m = await cache.match(v.audioPath);
      if (m) result.add(v.id);
    }
  } catch {
    // Ignore
  }
  return result;
}
