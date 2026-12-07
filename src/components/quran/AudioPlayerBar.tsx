import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { EnrichedAyah, QuranSurah } from '../../types/domain';
import { useAppSettings } from '../../hooks/useAppSettings';
import { formatSurahName } from '../../i18n';
import {
  downloadSurahAudioToCache,
  getAyahAudioUrl,
  isSurahAudioCached,
  removeSurahAudioFromCache,
  resolveAyahPlaybackSrc,
  VERIFIED_RECITERS,
} from '../../lib/audioCache';

interface AudioPlayerBarProps {
  activeAyah: EnrichedAyah | null;
  nextAyah?: EnrichedAyah | null;
  currentSurah: QuranSurah | undefined;
  reciterId: string;
  isMinimized?: boolean;
  hideMinimizedPill?: boolean;
  raiseFloatingPill?: boolean;
  onChangeMinimized?: (minimized: boolean) => void;
  onChangeReciter: (reciterId: string) => void;
  onStepAyah: (delta: number) => void;
  onClosePlayer: () => void;
}

type AudioErrorKey = 'streamError' | 'prepareError' | 'playStartError' | 'serverConnError';

export const AudioPlayerBar: React.FC<AudioPlayerBarProps> = ({
  activeAyah,
  nextAyah = null,
  currentSurah,
  reciterId,
  isMinimized = false,
  hideMinimizedPill = false,
  raiseFloatingPill = false,
  onChangeMinimized,
  onChangeReciter,
  onStepAyah,
  onClosePlayer,
}) => {
  const { locale, isRtl, t, formatNum } = useAppSettings();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadAudioRef = useRef<HTMLAudioElement | null>(null);
  const revokeRef = useRef<(() => void) | null>(null);
  const preloadedRef = useRef<{
    key: string;
    src: string;
    isFromCache: boolean;
    revoke?: () => void;
  } | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isFromOfflineCache, setIsFromOfflineCache] = useState(false);
  const [audioErrorKey, setAudioErrorKey] = useState<AudioErrorKey | null>(null);
  const [showDrawer, setShowDrawer] = useState(false);
  const [surahCached, setSurahCached] = useState(false);
  const [downloading, setDownloading] = useState<{ completed: number; total: number } | null>(null);
  const [cacheMessage, setCacheMessage] = useState<string | null>(null);

  const currentReciter =
    VERIFIED_RECITERS.find((r) => r.id === reciterId) ?? VERIFIED_RECITERS[0];

  const localizedReciter = t.quran.audio.reciters[currentReciter.id];
  const reciterDisplayName = localizedReciter?.name ?? currentReciter.name;

  // Check whether current surah is cached for selected reciter
  useEffect(() => {
    if (!currentSurah) return;
    isSurahAudioCached(reciterId, currentSurah.number, currentSurah.ayahCount)
      .then(setSurahCached)
      .catch(() => setSurahCached(false));
  }, [currentSurah, reciterId]);

  // Background lookahead preloader: warms the NEXT ayah in memory/HTTP cache while current ayah plays
  // so transitions between consecutive ayahs are near-gapless (< 50ms instead of waiting for network).
  useEffect(() => {
    if (!nextAyah) return;
    const nextKey = `${reciterId}:${nextAyah.surahNumber}:${nextAyah.nInSurah}`;
    if (preloadedRef.current?.key === nextKey) return;

    let cancelled = false;
    const nextUrl = getAyahAudioUrl(reciterId, nextAyah.surahNumber, nextAyah.nInSurah);

    // Warm browser audio buffer immediately as universal fallback (works even if CORS blocks fetch)
    if (preloadAudioRef.current) {
      preloadAudioRef.current.src = nextUrl;
      preloadAudioRef.current.load();
    }

    const runPreload = async () => {
      try {
        if (surahCached) {
          const resolved = await resolveAyahPlaybackSrc(
            reciterId,
            nextAyah.surahNumber,
            nextAyah.nInSurah
          );
          if (cancelled) {
            resolved.revoke?.();
            return;
          }
          if (preloadedRef.current?.revoke) preloadedRef.current.revoke();
          preloadedRef.current = {
            key: nextKey,
            src: resolved.src,
            isFromCache: resolved.isFromCache,
            revoke: resolved.revoke,
          };
          return;
        }

        const res = await fetch(nextUrl, { mode: 'cors' });
        if (!res.ok || cancelled) return;
        const blob = await res.blob();
        if (cancelled) return;
        const blobUrl = URL.createObjectURL(blob);
        if (preloadedRef.current?.revoke) preloadedRef.current.revoke();
        preloadedRef.current = {
          key: nextKey,
          src: blobUrl,
          isFromCache: false,
          revoke: () => URL.revokeObjectURL(blobUrl),
        };
      } catch {
        // Ignore CORS/network errors — preloadAudioRef already warmed HTTP cache
      }
    };

    runPreload();
    return () => {
      cancelled = true;
    };
  }, [nextAyah, reciterId, surahCached]);

  // Load & play requested Ayah on demand (consuming preloaded buffer immediately when available)
  useEffect(() => {
    const el = audioRef.current;
    if (!activeAyah || !el) return;

    let cancelled = false;
    setAudioErrorKey(null);
    const activeKey = `${reciterId}:${activeAyah.surahNumber}:${activeAyah.nInSurah}`;

    // Instant gapless path: if next ayah was preloaded into RAM Blob URL, play in 0ms!
    if (preloadedRef.current && preloadedRef.current.key === activeKey) {
      const pre = preloadedRef.current;
      preloadedRef.current = null;
      if (revokeRef.current) {
        revokeRef.current();
      }
      revokeRef.current = pre.revoke ?? null;
      setIsFromOfflineCache(pre.isFromCache);
      el.src = pre.src;
      el.play()
        .then(() => {
          if (!cancelled) setIsPlaying(true);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setIsPlaying(false);
          const errName = err instanceof DOMException ? err.name : '';
          if (errName !== 'NotAllowedError' && errName !== 'AbortError') {
            setAudioErrorKey('streamError');
          }
        });
      return () => {
        cancelled = true;
      };
    }

    // Fast path when Surah is not cached: assign remote URL immediately so mobile user-gesture activation stays intact
    if (!surahCached) {
      if (revokeRef.current) {
        revokeRef.current();
        revokeRef.current = null;
      }
      setIsFromOfflineCache(false);
      el.src = getAyahAudioUrl(reciterId, activeAyah.surahNumber, activeAyah.nInSurah);
      el.play()
        .then(() => {
          if (!cancelled) setIsPlaying(true);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          setIsPlaying(false);
          const errName = err instanceof DOMException ? err.name : '';
          if (errName !== 'NotAllowedError' && errName !== 'AbortError') {
            setAudioErrorKey('streamError');
          }
        });
      return () => {
        cancelled = true;
      };
    }

    // Offline cache path when Surah has been downloaded to local Cache Storage
    resolveAyahPlaybackSrc(reciterId, activeAyah.surahNumber, activeAyah.nInSurah)
      .then(({ src, isFromCache, revoke }) => {
        if (cancelled) {
          revoke?.();
          return;
        }
        if (revokeRef.current) {
          revokeRef.current();
        }
        revokeRef.current = revoke ?? null;
        setIsFromOfflineCache(isFromCache);

        el.src = src;
        el.play()
          .then(() => {
            if (!cancelled) setIsPlaying(true);
          })
          .catch((err: unknown) => {
            if (cancelled) return;
            setIsPlaying(false);
            const errName = err instanceof DOMException ? err.name : '';
            if (errName !== 'NotAllowedError' && errName !== 'AbortError') {
              setAudioErrorKey('streamError');
            }
          });
      })
      .catch(() => {
        if (!cancelled) {
          setAudioErrorKey('prepareError');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeAyah, reciterId, surahCached]);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      if (revokeRef.current) {
        revokeRef.current();
      }
      if (preloadedRef.current?.revoke) {
        preloadedRef.current.revoke();
      }
    };
  }, []);

  const togglePlayPause = () => {
    const el = audioRef.current;
    if (!el || !activeAyah) return;
    setAudioErrorKey(null);
    if (!el.src) {
      el.src = getAyahAudioUrl(reciterId, activeAyah.surahNumber, activeAyah.nInSurah);
    }
    if (el.paused) {
      el.play()
        .then(() => setIsPlaying(true))
        .catch(() => setAudioErrorKey('playStartError'));
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const handleStopAndClose = () => {
    setShowDrawer(false);
    onChangeMinimized?.(false);
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
    onClosePlayer();
  };

  const handleMinimizeKeepPlaying = () => {
    setShowDrawer(false);
    onChangeMinimized?.(true);
  };

  const handleDownloadSurah = async () => {
    if (!currentSurah || downloading) return;
    setCacheMessage(null);
    const localizedCurrent = formatSurahName(currentSurah.name, currentSurah.englishName, locale);
    setDownloading({ completed: 0, total: currentSurah.ayahCount });
    const res = await downloadSurahAudioToCache({
      reciterId,
      surahNumber: currentSurah.number,
      ayahCount: currentSurah.ayahCount,
      locale,
      onProgress: (p) => setDownloading(p),
    });
    setDownloading(null);
    if (res.ok) {
      setSurahCached(true);
      setCacheMessage(t.quran.audio.savedSuccessMsg(localizedCurrent));
    } else {
      setCacheMessage(res.error);
    }
  };

  const handleDeleteSurahCache = async () => {
    if (!currentSurah) return;
    const localizedCurrent = formatSurahName(currentSurah.name, currentSurah.englishName, locale);
    await removeSurahAudioFromCache(reciterId, currentSurah.number, currentSurah.ayahCount);
    setSurahCached(false);
    setCacheMessage(t.quran.audio.deletedSuccessMsg(localizedCurrent));
  };

  const audioErrorText = audioErrorKey ? t.quran.audio[audioErrorKey] : null;
  const PrevSkipIcon = isRtl ? SkipForward : SkipBack;
  const NextSkipIcon = isRtl ? SkipBack : SkipForward;

  const localizedActiveSurah = activeAyah
    ? formatSurahName(activeAyah.surahName, activeAyah.surahEnglishName, locale)
    : '';
  const localizedCurrentSurah = currentSurah
    ? formatSurahName(currentSurah.name, currentSurah.englishName, locale)
    : '';

  return (
    <>
      {/* Keep <audio> mounted at all times so minimizing the bar NEVER interrupts recitation */}
      <audio
        ref={audioRef}
        preload="auto"
        onEnded={() => onStepAyah(1)}
        onPause={() => setIsPlaying(false)}
        onPlay={() => {
          setIsPlaying(true);
          setAudioErrorKey(null);
        }}
        onError={() => {
          if (!activeAyah) return;
          setIsPlaying(false);
          setAudioErrorKey('serverConnError');
        }}
      />
      {/* Silent hidden preloader element for warming the next ayah HTTP buffer */}
      <audio ref={preloadAudioRef} preload="auto" muted className="hidden" aria-hidden="true" />

      {/* Minimized Floating Mini-Pill: only shown when reader bottom bar isn't already showing the audio button */}
      {activeAyah && isMinimized && !hideMinimizedPill && (
        <div
          className={`pointer-events-none absolute end-3 z-30 flex items-center transition-transform ${
            raiseFloatingPill ? 'bottom-36' : 'bottom-13'
          }`}
        >
          <div
            className="pointer-events-auto flex items-center gap-1 rounded-full border py-1 ps-2.5 pe-1 shadow-lg"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--accent)',
            }}
          >
            <button
              type="button"
              onClick={() => onChangeMinimized?.(false)}
              aria-label={t.quran.audio.expandPlayerAria}
              className="smooth-press flex min-h-[34px] items-center gap-1.5 px-1 text-xs font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              <Volume2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
              <span className="max-w-[125px] truncate">
                {localizedActiveSurah} · {formatNum(activeAyah.nInSurah)}
              </span>
              <ChevronUp className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
            </button>

            <button
              type="button"
              onClick={togglePlayPause}
              aria-label={isPlaying ? t.quran.audio.pauseAria : t.quran.audio.playAria}
              className="smooth-press flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-text)',
              }}
            >
              {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      )}

      {/* Compact Full Audio Control Bar (when expanded) */}
      {activeAyah && !isMinimized && (
        <div
          className="shrink-0 border-t px-3 py-2"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-2">
            {/* Obvious 1-Tap Reciter Switcher & Ayah Info Pill */}
            <button
              type="button"
              onClick={() => setShowDrawer(true)}
              className="smooth-press flex min-w-0 flex-1 items-center gap-2 rounded-xl border px-2.5 py-1.5 text-start"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
              }}
              aria-label={t.quran.audio.settingsAria}
            >
              <Volume2 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  {reciterDisplayName}
                </div>
                <div className="truncate text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                  {localizedActiveSurah} · {formatNum(activeAyah.nInSurah)}
                  {isFromOfflineCache ? ` · ${t.quran.audio.fromOfflineCache}` : ''}
                </div>
              </div>
              <ChevronDown className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            </button>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => onStepAyah(-1)}
                disabled={activeAyah.n <= 1}
                aria-label={t.quran.audio.prevAyahAria}
                className="smooth-press flex min-h-[38px] min-w-[34px] items-center justify-center rounded-xl disabled:opacity-35"
                style={{ color: 'var(--text-secondary)' }}
              >
                <PrevSkipIcon className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={togglePlayPause}
                aria-label={isPlaying ? t.quran.audio.pauseAria : t.quran.audio.playAria}
                className="smooth-press flex h-9 w-9 items-center justify-center rounded-full"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-text)',
                }}
              >
                {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </button>

              <button
                type="button"
                onClick={() => onStepAyah(1)}
                disabled={activeAyah.n >= 6236}
                aria-label={t.quran.audio.nextAyahAria}
                className="smooth-press flex min-h-[38px] min-w-[34px] items-center justify-center rounded-xl disabled:opacity-35"
                style={{ color: 'var(--text-secondary)' }}
              >
                <NextSkipIcon className="h-4 w-4" />
              </button>

              {/* Reciter & Download Sheet Trigger */}
              <button
                type="button"
                onClick={() => setShowDrawer(true)}
                aria-label={t.quran.audio.chooseReciterAria}
                className="smooth-press flex min-h-[38px] min-w-[34px] items-center justify-center rounded-xl"
                style={{
                  backgroundColor: showDrawer ? 'var(--accent-soft)' : 'transparent',
                  color: 'var(--accent)',
                }}
              >
                <Volume2 className="h-4 w-4" />
              </button>

              {/* Minimize / Hide Bar WITHOUT Stopping Audio */}
              <button
                type="button"
                onClick={handleMinimizeKeepPlaying}
                aria-label={t.quran.audio.minimizePlayerAria}
                title={t.quran.audio.minimizePlayerAria}
                className="smooth-press flex min-h-[38px] items-center gap-0.5 rounded-xl border px-2 text-[11px] font-bold"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                <span>{t.quran.audio.minimizePlayerLabel}</span>
              </button>

              {/* Stop Recitation & Close Player */}
              <button
                type="button"
                onClick={handleStopAndClose}
                aria-label={t.quran.audio.stopPlayerAria}
                title={t.quran.audio.stopPlayerAria}
                className="smooth-press flex min-h-[38px] min-w-[34px] items-center justify-center rounded-xl"
                style={{ color: 'var(--danger)' }}
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            </div>
          </div>

          {audioErrorText && (
            <p className="mt-1 text-[11px]" style={{ color: 'var(--danger)' }}>
              {audioErrorText}
            </p>
          )}
        </div>
      )}

      {/* Dismissible Reciter & Offline Surah Download Sheet (Never Crushes Mushaf or Stops Audio!) */}
      {activeAyah && showDrawer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.quran.audio.chooseReciterAria}
          className="absolute inset-0 z-40 flex flex-col justify-end bg-black/45 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowDrawer(false);
          }}
        >
          <div
            className="mx-auto w-full max-w-lg space-y-3 rounded-t-3xl border-t p-4 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                {t.quran.audio.reciterSelectLabel}
              </span>
              <button
                type="button"
                onClick={() => setShowDrawer(false)}
                aria-label={t.common.close}
                className="smooth-press flex h-9 w-9 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <select
              id="reciter-select"
              value={reciterId}
              onChange={(e) => {
                onChangeReciter(e.target.value);
                setShowDrawer(false);
              }}
              className="min-h-[46px] w-full rounded-xl border px-3 py-2 text-base font-semibold"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              {VERIFIED_RECITERS.map((r) => {
                const loc = t.quran.audio.reciters[r.id];
                const rName = loc?.name ?? r.name;
                const rStyle = loc?.style ?? r.style;
                return (
                  <option key={r.id} value={r.id}>
                    {rName} ({rStyle})
                  </option>
                );
              })}
            </select>

            {currentSurah && (
              <div className="space-y-2">
                {downloading ? (
                  <div className="text-xs font-medium" style={{ color: 'var(--accent)' }}>
                    {t.quran.audio.downloadingProgress(
                      localizedCurrentSurah,
                      formatNum(downloading.completed),
                      formatNum(downloading.total)
                    )}
                  </div>
                ) : surahCached ? (
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="flex min-w-0 items-center gap-1.5 text-xs font-semibold"
                      style={{ color: 'var(--accent)' }}
                    >
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                      <span className="truncate">
                        {t.quran.audio.surahSavedOffline(localizedCurrentSurah)}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={handleDeleteSurahCache}
                      className="smooth-press flex min-h-[38px] shrink-0 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium"
                      style={{
                        borderColor: 'var(--border-strong)',
                        color: 'var(--danger)',
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t.quran.audio.deleteCacheBtn}</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleDownloadSurah}
                    className="smooth-press flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-3 text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Download className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                    <span className="truncate">
                      {t.quran.audio.downloadSurahBtn(
                        localizedCurrentSurah,
                        formatNum(currentSurah.ayahCount)
                      )}
                    </span>
                  </button>
                )}

                {cacheMessage && (
                  <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    {cacheMessage}
                  </p>
                )}

                <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {t.quran.audio.honestCacheNote}
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowDrawer(false)}
              className="smooth-press flex min-h-[44px] w-full items-center justify-center rounded-xl text-xs font-bold"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-text)',
              }}
            >
              {t.quran.audio.closeDrawerBtn}
            </button>
          </div>
        </div>
      )}
    </>
  );
};
