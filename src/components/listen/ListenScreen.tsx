import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  HardDrive,
  Headphones,
  Heart,
  Loader2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  RotateCw,
  Search,
  SkipBack,
  SkipForward,
  Sparkles,
  Timer,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { useAppSettings } from '../../hooks/useAppSettings';
import { useQuranData } from '../../hooks/useQuranData';
import { formatSurahName } from '../../i18n';
import { normalizeArabicQuery } from '../../lib/arabicSearch';
import { BACK_PRIORITY, useBackHandler } from '../../lib/backNavigation';
import {
  clearAllOfflineSurahs,
  downloadFullSurahOffline,
  formatAudioTime,
  formatFileSizeMb,
  getBuiltInSpecialReciters,
  loadFavoriteReciterIds,
  loadLastListenedTrack,
  loadListenRecitersCatalog,
  loadOfflineSurahsIndex,
  makeOfflineSurahKey,
  removeOfflineSurah,
  resolveFullSurahPlaybackSrc,
  saveLastListenedTrack,
  toggleFavoriteReciterId,
  type LastListenedTrack,
  type ListenMoshaf,
  type ListenReciter,
  type OfflineSurahEntry,
} from '../../lib/quranListenEngine';

type ListenViewTab = 'reciters' | 'offline';
type RiwayaFilter = 'all' | 'haram' | 'hafs' | 'warsh' | 'mujawwad' | 'other' | 'favorites';

interface ActiveTrack {
  reciterId: string;
  reciterName: string;
  moshaf: ListenMoshaf;
  surahNumber: number;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5] as const;
const SLEEP_PRESETS_MIN = [0, 15, 30, 60] as const;

export interface ListenScreenProps {
  isActive?: boolean;
}

export const ListenScreen: React.FC<ListenScreenProps> = ({ isActive = true }) => {
  const { locale, isRtl, formatNum } = useAppSettings();
  const { surahs } = useQuranData();

  const [viewTab, setViewTab] = useState<ListenViewTab>('reciters');
  const [reciters, setReciters] = useState<ListenReciter[]>(() =>
    getBuiltInSpecialReciters(locale)
  );
  const [catalogLoading, setCatalogLoading] = useState<boolean>(true);
  const [reciterSearch, setReciterSearch] = useState<string>('');
  const [riwayaFilter, setRiwayaFilter] = useState<RiwayaFilter>('all');
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => loadFavoriteReciterIds());

  // Selected Reciter -> Surahs list
  const [selectedReciter, setSelectedReciter] = useState<ListenReciter | null>(null);
  const [selectedMoshafId, setSelectedMoshafId] = useState<string>('');
  const [surahSearch, setSurahSearch] = useState<string>('');

  // Offline Downloaded Surahs
  const [offlineSurahs, setOfflineSurahs] = useState<OfflineSurahEntry[]>(() =>
    loadOfflineSurahsIndex()
  );
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Audio Player State
  const [lastTrack, setLastTrack] = useState<LastListenedTrack | null>(() =>
    loadLastListenedTrack()
  );
  const [activeTrack, setActiveTrack] = useState<ActiveTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isBuffering, setIsBuffering] = useState<boolean>(false);
  const [isPlayingOffline, setIsPlayingOffline] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [repeatOne, setRepeatOne] = useState<boolean>(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [sleepRemainingSec, setSleepRemainingSec] = useState<number>(0);
  const [audioError, setAudioError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const revokeSrcRef = useRef<(() => void) | null>(null);

  const BackIcon = isRtl ? ArrowRight : ArrowLeft;

  // Wire Reciter sub-screen into hierarchical Back Navigation (only when Listen tab is visible)
  useBackHandler(
    isActive && Boolean(selectedReciter),
    () => {
      setSelectedReciter(null);
      setSurahSearch('');
    },
    BACK_PRIORITY.SUBSCREEN
  );

  // Load full 246+ reciters catalog (client-side MP3Quran API + localStorage cache)
  useEffect(() => {
    let active = true;
    setCatalogLoading(true);
    loadListenRecitersCatalog(locale)
      .then(({ reciters: loaded }) => {
        if (!active) return;
        setReciters(loaded);
        setCatalogLoading(false);
      })
      .catch(() => {
        if (active) setCatalogLoading(false);
      });
    return () => {
      active = false;
    };
  }, [locale]);

  // Cleanup audio object URL on unmount
  useEffect(() => {
    return () => {
      if (revokeSrcRef.current) {
        revokeSrcRef.current();
        revokeSrcRef.current = null;
      }
    };
  }, []);

  // Sleep Timer countdown
  useEffect(() => {
    if (sleepRemainingSec <= 0) return;
    const timer = window.setInterval(() => {
      setSleepRemainingSec((prev) => {
        if (prev <= 1) {
          audioRef.current?.pause();
          setIsPlaying(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [sleepRemainingSec > 0]);

  const showNotice = useCallback((msg: string) => {
    setFeedbackMsg(msg);
    window.setTimeout(() => {
      setFeedbackMsg((prev) => (prev === msg ? null : prev));
    }, 2600);
  }, []);

  const surahMap = useMemo(() => {
    const map = new Map<number, { name: string; englishName: string; ayahCount: number }>();
    for (const s of surahs) {
      map.set(s.number, {
        name: s.name,
        englishName: s.englishName,
        ayahCount: s.ayahCount,
      });
    }
    return map;
  }, [surahs]);

  const getSurahTitle = useCallback(
    (num: number) => {
      const s = surahMap.get(num);
      if (!s) return locale === 'ar' ? `سورة ${formatNum(num)}` : `Surah ${num}`;
      return formatSurahName(s.name, s.englishName, locale);
    },
    [surahMap, locale, formatNum]
  );

  const offlineKeysSet = useMemo(() => {
    return new Set(offlineSurahs.map((o) => o.key));
  }, [offlineSurahs]);

  const totalOfflineBytes = useMemo(
    () => offlineSurahs.reduce((sum, item) => sum + (item.sizeBytes || 0), 0),
    [offlineSurahs]
  );

  const activeMoshaf: ListenMoshaf | null = useMemo(() => {
    if (!selectedReciter) return null;
    return (
      selectedReciter.moshafs.find((m) => m.id === selectedMoshafId) ??
      selectedReciter.moshafs[0] ??
      null
    );
  }, [selectedReciter, selectedMoshafId]);

  const openReciter = (reciter: ListenReciter) => {
    setSelectedReciter(reciter);
    setSelectedMoshafId(reciter.moshafs[0]?.id ?? '');
    setSurahSearch('');
  };

  const handleToggleFavorite = (reciterId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setFavoriteIds(toggleFavoriteReciterId(reciterId));
  };

  const playSurahTrack = useCallback(
    async (track: ActiveTrack) => {
      setActiveTrack(track);
      setAudioError(null);
      setIsBuffering(true);
      setCurrentTime(0);
      setDuration(0);

      const saved: LastListenedTrack = {
        reciterId: track.reciterId,
        reciterName: track.reciterName,
        moshafId: track.moshaf.id,
        moshafName: track.moshaf.name,
        server: track.moshaf.server,
        surahNumber: track.surahNumber,
      };
      setLastTrack(saved);
      saveLastListenedTrack(saved);

      try {
        const resolved = await resolveFullSurahPlaybackSrc(track.moshaf.server, track.surahNumber);
        if (revokeSrcRef.current) {
          revokeSrcRef.current();
          revokeSrcRef.current = null;
        }
        revokeSrcRef.current = resolved.revoke ?? null;
        setIsPlayingOffline(resolved.isFromCache);

        const audio = audioRef.current;
        if (!audio) return;
        audio.src = resolved.src;
        audio.playbackRate = playbackRate;
        await audio.play();
        setIsPlaying(true);
        setIsBuffering(false);
      } catch {
        setIsPlaying(false);
        setIsBuffering(false);
        setAudioError(
          locale === 'ar'
            ? 'تعذر تشغيل السورة — تأكد من الاتصال بالإنترنت أو حمّلها للاستماع أوفلاين.'
            : 'Unable to play surah — check internet or download for offline listening.'
        );
      }
    },
    [playbackRate, locale]
  );

  const handleStepSurah = useCallback(
    (delta: number) => {
      if (!activeTrack) return;
      const list = activeTrack.moshaf.surahList;
      const idx = list.indexOf(activeTrack.surahNumber);
      const nextIdx = idx >= 0 ? idx + delta : -1;
      if (nextIdx >= 0 && nextIdx < list.length) {
        playSurahTrack({
          ...activeTrack,
          surahNumber: list[nextIdx],
        });
      }
    },
    [activeTrack, playSurahTrack]
  );

  // Sync playbackRate to audio element
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Lock-screen & notification bar MediaSession controls
  useEffect(() => {
    if (!activeTrack || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: getSurahTitle(activeTrack.surahNumber),
        artist: activeTrack.reciterName,
        album: activeTrack.moshaf.name,
        artwork: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' },
        ],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => {
        audioRef.current?.play().catch(() => {});
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        audioRef.current?.pause();
      });
      navigator.mediaSession.setActionHandler('previoustrack', () => handleStepSurah(-1));
      navigator.mediaSession.setActionHandler('nexttrack', () => handleStepSurah(1));
      navigator.mediaSession.setActionHandler('seekbackward', () => {
        if (audioRef.current) {
          audioRef.current.currentTime = Math.max(0, audioRef.current.currentTime - 10);
        }
      });
      navigator.mediaSession.setActionHandler('seekforward', () => {
        if (audioRef.current) {
          audioRef.current.currentTime = Math.min(
            audioRef.current.duration || 0,
            audioRef.current.currentTime + 10
          );
        }
      });
    } catch {
      // Ignore MediaSession errors on older browsers
    }
  }, [activeTrack, isPlaying, getSurahTitle, handleStepSurah]);

  const handleTogglePlayPause = async () => {
    const audio = audioRef.current;
    if (!audio || !activeTrack) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        playSurahTrack(activeTrack);
      }
    }
  };

  const handleSeekBy = (deltaSec: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(audio.duration)) return;
    audio.currentTime = Math.max(0, Math.min(audio.duration, audio.currentTime + deltaSec));
    setCurrentTime(audio.currentTime);
  };

  const handleDownloadSurah = async (
    reciter: ListenReciter,
    moshaf: ListenMoshaf,
    surahNumber: number,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();
    const key = makeOfflineSurahKey(moshaf.id, surahNumber);
    if (downloadingKey) return;

    if (offlineKeysSet.has(key)) {
      const next = await removeOfflineSurah(key);
      setOfflineSurahs(next);
      showNotice(locale === 'ar' ? 'تم حذف السورة من التخزين أوفلاين' : 'Removed from offline');
      return;
    }

    setDownloadingKey(key);
    try {
      const saved = await downloadFullSurahOffline({
        reciterId: reciter.id,
        reciterName: reciter.name,
        moshafId: moshaf.id,
        moshafName: moshaf.name,
        server: moshaf.server,
        surahNumber,
      });
      setOfflineSurahs((prev) => [saved, ...prev.filter((x) => x.key !== saved.key)]);
      showNotice(
        locale === 'ar'
          ? `تم حفظ ${getSurahTitle(surahNumber)} للاستماع أوفلاين ✓`
          : `Saved ${getSurahTitle(surahNumber)} offline ✓`
      );
    } catch {
      showNotice(
        locale === 'ar'
          ? 'تعذر تنزيل السورة — تحقق من الاتصال بالإنترنت.'
          : 'Download failed — check internet connection.'
      );
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleCycleSleepTimer = () => {
    const currentMin = Math.ceil(sleepRemainingSec / 60);
    const idx = SLEEP_PRESETS_MIN.findIndex((m) => m > currentMin);
    const nextMin = idx >= 0 ? SLEEP_PRESETS_MIN[idx] : 0;
    setSleepRemainingSec(nextMin * 60);
    if (nextMin > 0) {
      showNotice(
        locale === 'ar'
          ? `سيتوقف التشغيل تلقائياً بعد ${formatNum(nextMin)} دقيقة`
          : `Sleep timer set to ${nextMin} min`
      );
    } else {
      showNotice(locale === 'ar' ? 'تم إلغاء مؤقت النوم' : 'Sleep timer off');
    }
  };

  const handleCycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(playbackRate as (typeof SPEED_OPTIONS)[number]);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setPlaybackRate(next);
  };

  // Filtered Reciters list
  const filteredReciters = useMemo(() => {
    const normQuery = normalizeArabicQuery(reciterSearch);
    const lowerQuery = reciterSearch.trim().toLowerCase();

    return reciters.filter((r) => {
      if (riwayaFilter === 'favorites' && !favoriteIds.includes(r.id)) return false;
      if (riwayaFilter === 'haram' && !r.isHaramSpecial) return false;

      if (
        riwayaFilter === 'hafs' &&
        !r.moshafs.some((m) => /حفص|hafs/i.test(m.name))
      ) {
        return false;
      }
      if (
        riwayaFilter === 'warsh' &&
        !r.moshafs.some((m) => /ورش|warsh/i.test(m.name))
      ) {
        return false;
      }
      if (
        riwayaFilter === 'mujawwad' &&
        !r.moshafs.some((m) => /مجود|مجوّد|mujawwad/i.test(m.name))
      ) {
        return false;
      }
      if (
        riwayaFilter === 'other' &&
        !r.moshafs.some((m) =>
          /قالون|الدوري|السوسي|شعبة|خلف|البزي|قنبل|السوسى|المعلم|qalun|duri|susi|shubah|teacher/i.test(
            m.name
          )
        )
      ) {
        return false;
      }

      if (!lowerQuery) return true;
      const matchName =
        normalizeArabicQuery(r.name).includes(normQuery) ||
        r.name.toLowerCase().includes(lowerQuery);
      const matchMoshaf = r.moshafs.some(
        (m) =>
          normalizeArabicQuery(m.name).includes(normQuery) ||
          m.name.toLowerCase().includes(lowerQuery)
      );
      return matchName || matchMoshaf;
    });
  }, [reciters, reciterSearch, riwayaFilter, favoriteIds]);

  // Filtered Surahs for selected Reciter & Moshaf
  const filteredSurahNumbers = useMemo(() => {
    if (!activeMoshaf) return [];
    const norm = normalizeArabicQuery(surahSearch);
    const lower = surahSearch.trim().toLowerCase();
    if (!lower) return activeMoshaf.surahList;
    return activeMoshaf.surahList.filter((num) => {
      if (String(num) === lower) return true;
      const meta = surahMap.get(num);
      if (!meta) return false;
      return (
        normalizeArabicQuery(meta.name).includes(norm) ||
        meta.englishName.toLowerCase().includes(lower)
      );
    });
  }, [activeMoshaf, surahSearch, surahMap]);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Hidden Persistent HTML5 Audio Element */}
      <audio
        ref={audioRef}
        preload="none"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onPlaying={() => {
          setIsPlaying(true);
          setIsBuffering(false);
        }}
        onPause={() => setIsPlaying(false)}
        onWaiting={() => setIsBuffering(true)}
        onEnded={() => {
          if (repeatOne && audioRef.current) {
            audioRef.current.currentTime = 0;
            audioRef.current.play().catch(() => {});
          } else {
            handleStepSurah(1);
          }
        }}
        onError={() => {
          setIsPlaying(false);
          setIsBuffering(false);
          setAudioError(
            locale === 'ar'
              ? 'تعذر تحميل التلاوة — جرّب التحقق من الإنترنت أو اختيار سورة محمّلة أوفلاين.'
              : 'Audio stream error — check internet or play an offline surah.'
          );
        }}
      />

      {/* Top Header */}
      <header
        className="flex h-[54px] shrink-0 items-center justify-between gap-2 border-b px-3.5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {selectedReciter ? (
          <>
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setSelectedReciter(null);
                  setSurahSearch('');
                }}
                aria-label={locale === 'ar' ? 'العودة إلى قائمة القراء' : 'Back to Reciters'}
                className="smooth-press flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <BackIcon className="h-4 w-4" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  {selectedReciter.name}
                </h1>
                <p className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {activeMoshaf?.name}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleToggleFavorite(selectedReciter.id)}
              aria-label={locale === 'ar' ? 'تفضيل القارئ' : 'Favorite reciter'}
              className="smooth-press flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: favoriteIds.includes(selectedReciter.id)
                  ? 'var(--accent-soft)'
                  : 'var(--bg-subtle)',
                color: favoriteIds.includes(selectedReciter.id)
                  ? 'var(--accent)'
                  : 'var(--text-muted)',
              }}
            >
              <Heart
                className="h-4 w-4"
                fill={favoriteIds.includes(selectedReciter.id) ? 'currentColor' : 'none'}
              />
            </button>
          </>
        ) : (
          <>
            <div className="flex min-w-0 items-center gap-2">
              <Headphones className="h-5 w-5 shrink-0" style={{ color: 'var(--accent)' }} />
              <h1 className="truncate text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                {locale === 'ar' ? 'استماع القرآن' : 'Listen to Quran'}
              </h1>
            </div>

            <div
              className="flex shrink-0 items-center rounded-xl border p-0.5"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <button
                type="button"
                onClick={() => setViewTab('reciters')}
                className="smooth-press flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold"
                style={{
                  backgroundColor: viewTab === 'reciters' ? 'var(--accent)' : 'transparent',
                  color: viewTab === 'reciters' ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
              >
                <span>{locale === 'ar' ? 'القراء' : 'Reciters'}</span>
                <span className="tabular-nums text-[10px] opacity-80">
                  ({formatNum(reciters.length)})
                </span>
              </button>

              <button
                type="button"
                onClick={() => setViewTab('offline')}
                className="smooth-press flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold"
                style={{
                  backgroundColor: viewTab === 'offline' ? 'var(--accent)' : 'transparent',
                  color: viewTab === 'offline' ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
              >
                <HardDrive className="h-3 w-3" />
                <span>{locale === 'ar' ? 'أوفلاين' : 'Offline'}</span>
                {offlineSurahs.length > 0 && (
                  <span className="tabular-nums text-[10px]">
                    ({formatNum(offlineSurahs.length)})
                  </span>
                )}
              </button>
            </div>
          </>
        )}
      </header>

      {/* Main Scrollable Content */}
      <div className="app-scroll flex-1 space-y-3 p-3.5">
        {/* Status / Toast Feedback */}
        {feedbackMsg && (
          <div
            role="status"
            className="rounded-xl border px-3 py-2 text-center text-xs font-bold"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent)',
              color: 'var(--accent)',
            }}
          >
            {feedbackMsg}
          </div>
        )}

        {/* ==================== VIEW 1: Selected Reciter -> Full Surahs ==================== */}
        {selectedReciter && activeMoshaf ? (
          <>
            {/* Multiple Moshafs / Recordings Switcher (e.g. Saud Al-Shuraim's 4 recordings!) */}
            {selectedReciter.moshafs.length > 1 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                  {locale === 'ar'
                    ? `اختر التلاوة / الرواية (${formatNum(selectedReciter.moshafs.length)}):`
                    : `Select Recitation / Riwaya (${selectedReciter.moshafs.length}):`}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {selectedReciter.moshafs.map((m) => {
                    const active = m.id === activeMoshaf.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedMoshafId(m.id)}
                        className="smooth-press rounded-xl border px-2.5 py-1.5 text-[11px] font-bold"
                        style={{
                          backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                          borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                          color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                        }}
                      >
                        {m.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Surah Search Input */}
            <div
              className="flex items-center gap-2 rounded-xl border px-3 py-2"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
              <input
                type="search"
                value={surahSearch}
                onChange={(e) => setSurahSearch(e.target.value)}
                placeholder={locale === 'ar' ? 'ابحث عن سورة...' : 'Search Surah...'}
                className="w-full bg-transparent text-sm outline-none"
                style={{ color: 'var(--text-primary)' }}
              />
              {surahSearch && (
                <button
                  type="button"
                  onClick={() => setSurahSearch('')}
                  className="text-xs"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Full Surahs List */}
            <div className="space-y-1.5">
              {filteredSurahNumbers.map((num) => {
                const key = makeOfflineSurahKey(activeMoshaf.id, num);
                const isCached = offlineKeysSet.has(key);
                const isDownloadingThis = downloadingKey === key;
                const isCurrent =
                  activeTrack?.moshaf.id === activeMoshaf.id && activeTrack?.surahNumber === num;
                const meta = surahMap.get(num);

                return (
                  <div
                    key={num}
                    role="button"
                    tabIndex={0}
                    onClick={() => {
                      if (isCurrent) {
                        handleTogglePlayPause();
                      } else {
                        playSurahTrack({
                          reciterId: selectedReciter.id,
                          reciterName: selectedReciter.name,
                          moshaf: activeMoshaf,
                          surahNumber: num,
                        });
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        playSurahTrack({
                          reciterId: selectedReciter.id,
                          reciterName: selectedReciter.name,
                          moshaf: activeMoshaf,
                          surahNumber: num,
                        });
                      }
                    }}
                    className="smooth-press flex cursor-pointer items-center justify-between gap-2.5 rounded-2xl border p-3 transition-colors"
                    style={{
                      backgroundColor: isCurrent ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      borderColor: isCurrent ? 'var(--accent)' : 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="tabular-nums flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold"
                        style={{
                          backgroundColor: isCurrent ? 'var(--accent)' : 'var(--bg-subtle)',
                          color: isCurrent ? 'var(--accent-text)' : 'var(--text-primary)',
                        }}
                      >
                        {isCurrent && isPlaying ? (
                          <Pause className="h-4 w-4" />
                        ) : isCurrent ? (
                          <Play className="h-4 w-4" />
                        ) : (
                          formatNum(num)
                        )}
                      </span>

                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="truncate text-sm font-bold"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {getSurahTitle(num)}
                          </span>
                          {isCached && (
                            <span
                              className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold"
                              style={{
                                backgroundColor: 'var(--accent-soft)',
                                color: 'var(--accent)',
                              }}
                            >
                              {locale === 'ar' ? 'أوفلاين ✓' : 'Offline ✓'}
                            </span>
                          )}
                        </div>
                        {meta && (
                          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {locale === 'ar'
                              ? `${formatNum(meta.ayahCount)} آية · تلاوة كاملة متصلة`
                              : `${meta.ayahCount} Ayahs · Continuous`}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Offline Download / Remove Button */}
                    <button
                      type="button"
                      disabled={Boolean(downloadingKey) && !isDownloadingThis}
                      onClick={(e) => handleDownloadSurah(selectedReciter, activeMoshaf, num, e)}
                      aria-label={
                        isCached
                          ? locale === 'ar'
                            ? 'حذف من الأوفلاين'
                            : 'Remove offline'
                          : locale === 'ar'
                            ? 'تنزيل للاستماع أوفلاين'
                            : 'Download for offline'
                      }
                      className="smooth-press flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border disabled:opacity-40"
                      style={{
                        backgroundColor: isCached ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                        borderColor: isCached ? 'var(--accent)' : 'var(--border-subtle)',
                        color: isCached ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {isDownloadingThis ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : isCached ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <Download className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        ) : viewTab === 'offline' ? (
          /* ==================== VIEW 2: Offline Downloaded Surahs ==================== */
          <div className="space-y-3">
            <div
              className="flex items-center justify-between gap-2 rounded-2xl border p-3.5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div>
                <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  {locale === 'ar'
                    ? `السور المحفوظة على جهازك (${formatNum(offlineSurahs.length)})`
                    : `Downloaded on Device (${offlineSurahs.length})`}
                </p>
                <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {locale === 'ar'
                    ? `الحجم المستخدم: ${formatFileSizeMb(totalOfflineBytes)} · تعمل 100% بدون إنترنت`
                    : `Storage used: ${formatFileSizeMb(totalOfflineBytes)} · 100% Offline`}
                </p>
              </div>
              {offlineSurahs.length > 0 && (
                <button
                  type="button"
                  onClick={async () => {
                    await clearAllOfflineSurahs();
                    setOfflineSurahs([]);
                    showNotice(
                      locale === 'ar' ? 'تم مسح جميع السور المحمّلة' : 'Cleared offline surahs'
                    );
                  }}
                  className="smooth-press flex items-center gap-1 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold"
                  style={{
                    backgroundColor: 'var(--danger-soft)',
                    borderColor: 'var(--danger)',
                    color: 'var(--danger)',
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{locale === 'ar' ? 'مسح الكل' : 'Clear All'}</span>
                </button>
              )}
            </div>

            {offlineSurahs.length === 0 ? (
              <div
                className="rounded-2xl border p-6 text-center"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <Download
                  className="mx-auto mb-2 h-8 w-8 opacity-50"
                  style={{ color: 'var(--accent)' }}
                />
                <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  {locale === 'ar' ? 'لا توجد سور محمّلة بعد' : 'No offline surahs yet'}
                </p>
                <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  {locale === 'ar'
                    ? 'افتح أي قارئ واضغط أيقونة التنزيل بجانب السورة لحفظها على جهازك والاستماع لها بدون إنترنت.'
                    : 'Open any reciter and tap the download icon next to a surah to listen offline.'}
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                {offlineSurahs.map((entry) => {
                  const isCurrent =
                    activeTrack?.moshaf.id === entry.moshafId &&
                    activeTrack?.surahNumber === entry.surahNumber;
                  return (
                    <div
                      key={entry.key}
                      role="button"
                      tabIndex={0}
                      onClick={() =>
                        playSurahTrack({
                          reciterId: entry.reciterId,
                          reciterName: entry.reciterName,
                          moshaf: {
                            id: entry.moshafId,
                            name: entry.moshafName,
                            server: entry.server,
                            surahList: [entry.surahNumber],
                            source: 'mp3quran',
                          },
                          surahNumber: entry.surahNumber,
                        })
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          playSurahTrack({
                            reciterId: entry.reciterId,
                            reciterName: entry.reciterName,
                            moshaf: {
                              id: entry.moshafId,
                              name: entry.moshafName,
                              server: entry.server,
                              surahList: [entry.surahNumber],
                              source: 'mp3quran',
                            },
                            surahNumber: entry.surahNumber,
                          });
                        }
                      }}
                      className="smooth-press flex cursor-pointer items-center justify-between gap-2.5 rounded-2xl border p-3"
                      style={{
                        backgroundColor: isCurrent ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        borderColor: isCurrent ? 'var(--accent)' : 'var(--border-subtle)',
                      }}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                          style={{
                            backgroundColor: 'var(--accent)',
                            color: 'var(--accent-text)',
                          }}
                        >
                          {isCurrent && isPlaying ? (
                            <Pause className="h-4 w-4" />
                          ) : (
                            <Play className="h-4 w-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <div
                            className="truncate text-sm font-bold"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {getSurahTitle(entry.surahNumber)}
                          </div>
                          <div className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {entry.reciterName} · {formatFileSizeMb(entry.sizeBytes)}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={async (e) => {
                          e.stopPropagation();
                          const next = await removeOfflineSurah(entry.key);
                          setOfflineSurahs(next);
                        }}
                        aria-label={locale === 'ar' ? 'حذف السورة' : 'Delete surah'}
                        className="smooth-press flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                        style={{ color: 'var(--danger)' }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* ==================== VIEW 3: Reciters Directory (246+ Reciters & Haram Archives) ==================== */
          <>
            {/* Resume Last Played Track Banner */}
            {lastTrack && !activeTrack && (
              <button
                type="button"
                onClick={() =>
                  playSurahTrack({
                    reciterId: lastTrack.reciterId,
                    reciterName: lastTrack.reciterName,
                    moshaf: {
                      id: lastTrack.moshafId,
                      name: lastTrack.moshafName,
                      server: lastTrack.server,
                      surahList: Array.from({ length: 114 }, (_, i) => i + 1),
                      source: 'mp3quran',
                    },
                    surahNumber: lastTrack.surahNumber,
                  })
                }
                className="smooth-press flex w-full items-center justify-between gap-3 rounded-2xl border p-3 text-start"
                style={{
                  backgroundColor: 'var(--gold-soft)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-text)',
                    }}
                  >
                    <Play className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold" style={{ color: 'var(--accent)' }}>
                      {locale === 'ar' ? 'متابعة آخر استماع' : 'Resume Listening'}
                    </div>
                    <div
                      className="truncate text-sm font-bold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {getSurahTitle(lastTrack.surahNumber)} — {lastTrack.reciterName}
                    </div>
                  </div>
                </div>
              </button>
            )}

            {/* Instant Search Bar */}
            <div
              className="flex items-center gap-2 rounded-xl border px-3 py-2"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
              <input
                type="search"
                value={reciterSearch}
                onChange={(e) => setReciterSearch(e.target.value)}
                placeholder={
                  locale === 'ar'
                    ? 'ابحث عن قارئ (الشريم، السديس، الحصري، ورش...)'
                    : 'Search 246+ reciters or riwayat...'
                }
                className="w-full bg-transparent text-sm outline-none"
                style={{ color: 'var(--text-primary)' }}
              />
              {reciterSearch && (
                <button
                  type="button"
                  onClick={() => setReciterSearch('')}
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Riwaya / Category Filter Chips */}
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {(
                [
                  { id: 'all' as const, ar: 'الكل', en: 'All' },
                  { id: 'haram' as const, ar: 'الشريم والحرم', en: 'Shuraim & Haram' },
                  { id: 'favorites' as const, ar: 'المفضلة', en: 'Favorites' },
                  { id: 'hafs' as const, ar: 'حفص', en: 'Hafs' },
                  { id: 'warsh' as const, ar: 'ورش', en: 'Warsh' },
                  { id: 'mujawwad' as const, ar: 'مجوّد', en: 'Mujawwad' },
                  { id: 'other' as const, ar: 'قالون وروايات أخرى', en: 'Other Riwayat' },
                ] as const
              ).map((f) => {
                const active = riwayaFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setRiwayaFilter(f.id)}
                    className="smooth-press shrink-0 rounded-full border px-3 py-1.5 text-[11px] font-bold"
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                      borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                      color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                    }}
                  >
                    {locale === 'ar' ? f.ar : f.en}
                  </button>
                );
              })}
            </div>

            {catalogLoading && (
              <div
                className="flex items-center justify-center gap-2 py-2 text-xs"
                style={{ color: 'var(--text-muted)' }}
              >
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>
                  {locale === 'ar'
                    ? 'جاري تحديث دليل الـ 246 قارئاً...'
                    : 'Loading full reciters directory...'}
                </span>
              </div>
            )}

            {/* Reciters List */}
            <div className="space-y-2">
              {filteredReciters.map((reciter) => {
                const isFav = favoriteIds.includes(reciter.id);
                return (
                  <div
                    key={reciter.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openReciter(reciter)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openReciter(reciter);
                      }
                    }}
                    className="smooth-press flex cursor-pointer items-center justify-between gap-2.5 rounded-2xl border p-3.5"
                    style={{
                      backgroundColor: reciter.isHaramSpecial
                        ? 'var(--gold-soft)'
                        : 'var(--bg-surface)',
                      borderColor: reciter.isHaramSpecial
                        ? 'var(--border-strong)'
                        : 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                        style={{
                          backgroundColor: reciter.isHaramSpecial
                            ? 'var(--accent)'
                            : 'var(--accent-soft)',
                          color: reciter.isHaramSpecial
                            ? 'var(--accent-text)'
                            : 'var(--accent)',
                        }}
                      >
                        {reciter.isHaramSpecial ? (
                          <Sparkles className="h-4 w-4" />
                        ) : (
                          <Volume2 className="h-4 w-4" />
                        )}
                      </span>

                      <div className="min-w-0">
                        <div
                          className="truncate text-sm font-bold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {reciter.name}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px]">
                          <span className="truncate" style={{ color: 'var(--text-secondary)' }}>
                            {reciter.moshafs[0]?.name}
                          </span>
                          {reciter.moshafs.length > 1 && (
                            <span
                              className="shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold"
                              style={{
                                backgroundColor: 'var(--accent-soft)',
                                color: 'var(--accent)',
                              }}
                            >
                              +{formatNum(reciter.moshafs.length - 1)}{' '}
                              {locale === 'ar' ? 'تلاوات' : 'more'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => handleToggleFavorite(reciter.id, e)}
                      aria-label={locale === 'ar' ? 'إضافة للمفضلة' : 'Toggle favorite'}
                      className="smooth-press flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                      style={{ color: isFav ? 'var(--accent)' : 'var(--text-muted)' }}
                    >
                      <Heart className="h-4 w-4" fill={isFav ? 'currentColor' : 'none'} />
                    </button>
                  </div>
                );
              })}

              {filteredReciters.length === 0 && (
                <div
                  className="rounded-2xl border p-6 text-center text-xs"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }}
                >
                  {locale === 'ar'
                    ? 'لم يتم العثور على قارئ مطابق للبحث.'
                    : 'No matching reciters found.'}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* ==================== DOCKED CONTINUOUS AUDIO PLAYER ==================== */}
      {activeTrack && (
        <div
          className="shrink-0 border-t px-3 py-2.5 shadow-xl"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
          }}
        >
          {/* Track Title + Offline Badge + Close */}
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className="truncate text-xs font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {getSurahTitle(activeTrack.surahNumber)}
                </span>
                {isPlayingOffline && (
                  <span
                    className="shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent)',
                    }}
                  >
                    {locale === 'ar' ? 'أوفلاين ✓' : 'Offline ✓'}
                  </span>
                )}
              </div>
              <p className="truncate text-[10px]" style={{ color: 'var(--text-muted)' }}>
                {activeTrack.reciterName} · {activeTrack.moshaf.name}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                audioRef.current?.pause();
                setIsPlaying(false);
                setActiveTrack(null);
              }}
              aria-label={locale === 'ar' ? 'إغلاق المشغل' : 'Close player'}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {audioError && (
            <p className="mb-1.5 text-[11px] font-semibold" style={{ color: 'var(--danger)' }}>
              {audioError}
            </p>
          )}

          {/* Seek Bar */}
          <div className="mb-2 flex items-center gap-2" dir="ltr">
            <span
              className="tabular-nums w-10 text-[10px] font-semibold"
              style={{ color: 'var(--text-muted)' }}
            >
              {formatAudioTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              value={Math.min(currentTime, duration || 100)}
              onChange={(e) => {
                const next = Number(e.target.value);
                if (audioRef.current) audioRef.current.currentTime = next;
                setCurrentTime(next);
              }}
              aria-label={locale === 'ar' ? 'شريط التقدم' : 'Seek audio'}
              className="h-1.5 flex-1 accent-[var(--accent)]"
            />
            <span
              className="tabular-nums w-10 text-end text-[10px] font-semibold"
              style={{ color: 'var(--text-muted)' }}
            >
              {formatAudioTime(duration)}
            </span>
          </div>

          {/* Transport + Utility Controls */}
          <div className="flex items-center justify-between gap-1">
            {/* Utility Left: Repeat + Speed */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setRepeatOne((v) => !v)}
                aria-label={locale === 'ar' ? 'تكرار السورة' : 'Repeat surah'}
                className="smooth-press flex h-8 w-8 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: repeatOne ? 'var(--accent-soft)' : 'transparent',
                  color: repeatOne ? 'var(--accent)' : 'var(--text-muted)',
                }}
              >
                <Repeat className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleCycleSpeed}
                aria-label={locale === 'ar' ? 'سرعة التشغيل' : 'Playback speed'}
                className="smooth-press tabular-nums flex h-8 items-center justify-center rounded-xl px-1.5 text-[11px] font-bold"
                style={{
                  backgroundColor: playbackRate !== 1 ? 'var(--accent-soft)' : 'transparent',
                  color: playbackRate !== 1 ? 'var(--accent)' : 'var(--text-secondary)',
                }}
                dir="ltr"
              >
                {playbackRate}x
              </button>
            </div>

            {/* Core Transport Center */}
            <div className="flex items-center gap-1.5" dir="ltr">
              <button
                type="button"
                onClick={() => handleStepSurah(-1)}
                aria-label={locale === 'ar' ? 'السورة السابقة' : 'Previous surah'}
                className="smooth-press flex h-8 w-8 items-center justify-center rounded-xl"
                style={{ color: 'var(--text-primary)' }}
              >
                <SkipBack className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => handleSeekBy(-10)}
                aria-label="-10s"
                className="smooth-press flex h-8 w-8 items-center justify-center rounded-xl"
                style={{ color: 'var(--text-secondary)' }}
              >
                <RotateCcw className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={handleTogglePlayPause}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="smooth-press flex h-10 w-10 items-center justify-center rounded-full shadow-sm"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-text)',
                }}
              >
                {isBuffering ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="h-5 w-5" />
                ) : (
                  <Play className="h-5 w-5 translate-x-0.5" />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleSeekBy(10)}
                aria-label="+10s"
                className="smooth-press flex h-8 w-8 items-center justify-center rounded-xl"
                style={{ color: 'var(--text-secondary)' }}
              >
                <RotateCw className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={() => handleStepSurah(1)}
                aria-label={locale === 'ar' ? 'السورة التالية' : 'Next surah'}
                className="smooth-press flex h-8 w-8 items-center justify-center rounded-xl"
                style={{ color: 'var(--text-primary)' }}
              >
                <SkipForward className="h-4 w-4" />
              </button>
            </div>

            {/* Utility Right: Sleep Timer */}
            <button
              type="button"
              onClick={handleCycleSleepTimer}
              aria-label={locale === 'ar' ? 'مؤقت النوم' : 'Sleep timer'}
              className="smooth-press flex h-8 items-center gap-1 rounded-xl px-2 text-[11px] font-bold"
              style={{
                backgroundColor: sleepRemainingSec > 0 ? 'var(--accent-soft)' : 'transparent',
                color: sleepRemainingSec > 0 ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              <Timer className="h-4 w-4" />
              {sleepRemainingSec > 0 && (
                <span className="tabular-nums text-[10px]" dir="ltr">
                  {formatAudioTime(sleepRemainingSec)}
                </span>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
