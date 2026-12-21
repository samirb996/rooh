import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlignJustify,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Bookmark,
  BookOpen,
  BookOpenText,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  EyeOff,
  Layers,
  MessageSquarePlus,
  MonitorSmartphone,
  Play,
  Plus,
  Search,
  Share2,
  SlidersHorizontal,
  Smartphone,
  Volume2,
  X,
} from 'lucide-react';
import type { EnrichedAyah, KhatmahPlan, QuranBookmark, ReadingPosition } from '../../types/domain';
import { useAppSettings } from '../../hooks/useAppSettings';
import { useQuranData } from '../../hooks/useQuranData';
import { formatSurahName } from '../../i18n';
import {
  createDefaultKhatmah,
  DEFAULT_READING_POSITION,
  listBookmarks,
  loadKhatmah,
  loadReadingPosition,
  putBookmark,
  removeBookmark,
  saveKhatmah,
  saveReadingPosition,
} from '../../db/database';
import { formatLocalDateKey, toArabicIndicDigits } from '../../lib/dateUtils';
import { BACK_PRIORITY, useBackHandler } from '../../lib/backNavigation';
import {
  loadLastAudioSession,
  saveLastAudioSession,
  type SavedLastAudioSession,
} from '../../lib/devicePreferences';
import { QuranHubView, type HubTab } from './QuranHubView';
import { MushafPageView } from './MushafPageView';
import { AyahListView } from './AyahListView';
import { QuranSearchModal } from './QuranSearchModal';
import { KhatmahModal } from './KhatmahModal';
import { ShareAyahModal } from './ShareAyahModal';
import { TafsirModal } from './TafsirModal';
import { AudioPlayerBar } from './AudioPlayerBar';
import { QuranDisplaySheet } from './QuranDisplaySheet';

export interface QuranRouteContext {
  mode: 'hub' | 'reader';
  page: number;
  surahNumber?: number;
  surahNameAr?: string;
  surahNameEn?: string;
}

export interface QuranScreenProps {
  initialIntent?: 'hub' | 'reader' | 'favorites' | 'khatmah' | null;
  initialPage?: number | null;
  initialSurah?: number | null;
  onConsumeInitialIntent?: () => void;
  onImmersiveChange?: (immersive: boolean) => void;
  onRouteContextChange?: (ctx: QuranRouteContext) => void;
  onOpenSettings?: () => void;
}

export const QuranScreen: React.FC<QuranScreenProps> = ({
  initialIntent = null,
  initialPage = null,
  initialSurah = null,
  onConsumeInitialIntent,
  onImmersiveChange,
  onRouteContextChange,
  onOpenSettings,
}) => {
  const {
    settings,
    locale,
    isRtl,
    t,
    formatNum,
    effectiveOrientation,
    viewportTransform,
    setOrientationMode,
    flipLandscapeRotationDir,
    updateSettings,
    dbRevision,
  } = useAppSettings();
  const { loading, error, surahs, pagesMap, juzStarts, hizbQuarters, searchIndex } =
    useQuranData();

  // First page of the Mushaf tab is always the Full-Screen Surah Index Hub
  const [screenMode, setScreenMode] = useState<'hub' | 'reader'>('hub');
  const [hubTab, setHubTab] = useState<HubTab>('surahs');
  const [controlsVisible, setControlsVisible] = useState<boolean>(true);

  const [currentPage, setCurrentPage] = useState<number>(1);
  const [lastReadPos, setLastReadPos] = useState<ReadingPosition>(DEFAULT_READING_POSITION);
  const [lastAudioSession, setLastAudioSession] = useState<SavedLastAudioSession | null>(() =>
    loadLastAudioSession()
  );
  const [selectedAyah, setSelectedAyah] = useState<EnrichedAyah | null>(null);
  const [isMultiSelectMode, setIsMultiSelectMode] = useState<boolean>(false);
  const [multiSelectedAyahs, setMultiSelectedAyahs] = useState<EnrichedAyah[]>([]);
  const [playingAyah, setPlayingAyah] = useState<EnrichedAyah | null>(null);
  const [isAudioMinimized, setIsAudioMinimized] = useState(false);
  const [shareAyah, setShareAyah] = useState<EnrichedAyah | null>(null);
  const [shareAyahs, setShareAyahs] = useState<EnrichedAyah[]>([]);
  const [tafsirAyah, setTafsirAyah] = useState<EnrichedAyah | null>(null);
  const [bookmarks, setBookmarks] = useState<QuranBookmark[]>([]);
  const [khatmah, setKhatmah] = useState<KhatmahPlan>(() => createDefaultKhatmah());

  const [showSearchModal, setShowSearchModal] = useState(false);
  const [showKhatmahModal, setShowKhatmahModal] = useState(false);
  const [showDisplaySheet, setShowDisplaySheet] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [bookmarkNoteDraft, setBookmarkNoteDraft] = useState('');
  const [showNoteInput, setShowNoteInput] = useState(false);

  // Hierarchical Back Navigation for Quran Modals, Selection Bar, Audio Player & Reader -> Hub
  useBackHandler(showDisplaySheet, () => setShowDisplaySheet(false), BACK_PRIORITY.MODAL);
  useBackHandler(showSearchModal, () => setShowSearchModal(false), BACK_PRIORITY.MODAL);
  useBackHandler(showKhatmahModal, () => setShowKhatmahModal(false), BACK_PRIORITY.MODAL);
  useBackHandler(Boolean(tafsirAyah), () => setTafsirAyah(null), BACK_PRIORITY.MODAL);
  useBackHandler(
    Boolean(selectedAyah) || multiSelectedAyahs.length > 0,
    () => {
      setSelectedAyah(null);
      setIsMultiSelectMode(false);
      setMultiSelectedAyahs([]);
      setShowNoteInput(false);
    },
    BACK_PRIORITY.SELECTION
  );
  useBackHandler(
    Boolean(playingAyah) && !isAudioMinimized,
    () => setIsAudioMinimized(true),
    BACK_PRIORITY.SELECTION
  );
  useBackHandler(
    screenMode === 'reader',
    () => {
      setSelectedAyah(null);
      setShowNoteInput(false);
      setScreenMode('hub');
    },
    BACK_PRIORITY.SUBSCREEN
  );

  // Sync full-screen immersive state with AppShell (hides bottom tab bar while reading)
  useEffect(() => {
    onImmersiveChange?.(screenMode === 'reader');
    return () => {
      onImmersiveChange?.(false);
    };
  }, [screenMode, onImmersiveChange]);

  // Handle entry intents & deep links (/quran/page/:page, /quran/surah/:surah)
  useEffect(() => {
    if (initialPage && initialPage >= 1 && initialPage <= 604) {
      setCurrentPage(initialPage);
      setScreenMode('reader');
      setControlsVisible(true);
      onConsumeInitialIntent?.();
      return;
    }
    if (initialSurah && initialSurah >= 1 && initialSurah <= 114) {
      if (surahs.length === 0) return; // Wait until Quran dataset resolves Surah start page
      const target = surahs.find((s) => s.number === initialSurah);
      if (target && target.ayahs[0]) {
        setCurrentPage(target.ayahs[0].page);
        setScreenMode('reader');
        setControlsVisible(true);
      }
      onConsumeInitialIntent?.();
      return;
    }
    if (!initialIntent) return;
    if (initialIntent === 'hub') {
      setScreenMode('hub');
      setHubTab('surahs');
    } else if (initialIntent === 'reader') {
      setScreenMode('reader');
      setControlsVisible(true);
    } else if (initialIntent === 'favorites') {
      setScreenMode('hub');
      setHubTab('bookmarks');
    } else if (initialIntent === 'khatmah') {
      setShowKhatmahModal(true);
    }
    onConsumeInitialIntent?.();
  }, [initialIntent, initialPage, initialSurah, surahs, onConsumeInitialIntent]);

  // Load persisted reading position, bookmarks, and khatmah from IndexedDB
  useEffect(() => {
    let active = true;
    const hasExplicitDeepLink = Boolean(initialPage || initialSurah);
    Promise.all([loadReadingPosition(), listBookmarks(), loadKhatmah()])
      .then(([pos, bms, kh]) => {
        if (!active) return;
        const clamped = Math.min(604, Math.max(1, pos.page || 1));
        if (!hasExplicitDeepLink) {
          setCurrentPage(clamped);
        }
        setLastReadPos({ ...pos, page: clamped });
        setBookmarks(bms);
        setKhatmah(kh);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [dbRevision]);

  // Keep screen awake while reading Quran when enabled (default: true)
  useEffect(() => {
    if (settings.keepScreenAwake === false) return;
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;

    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const acquireWakeLock = async () => {
      if (cancelled || document.visibilityState !== 'visible') return;
      try {
        sentinel = await navigator.wakeLock.request('screen');
      } catch {
        // Silently ignore on unsupported browsers or low-power restrictions
      }
    };

    acquireWakeLock();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        acquireWakeLock();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      sentinel?.release().catch(() => {});
    };
  }, [settings.keepScreenAwake]);

  // Persist last audio session whenever playingAyah changes
  useEffect(() => {
    if (!playingAyah) return;
    const session: SavedLastAudioSession = {
      globalAyahNumber: playingAyah.n,
      surahNumber: playingAyah.surahNumber,
      surahName: playingAyah.surahName,
      surahEnglishName: playingAyah.surahEnglishName,
      ayahNumber: playingAyah.nInSurah,
      page: playingAyah.page,
      updatedAt: new Date().toISOString(),
    };
    setLastAudioSession(session);
    saveLastAudioSession(session);
  }, [playingAyah]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  const currentPageAyahs = useMemo(() => {
    return pagesMap?.get(currentPage) ?? [];
  }, [pagesMap, currentPage]);

  const bookmarkedAyahNumbers = useMemo(() => {
    return new Set(bookmarks.map((b) => b.globalAyahNumber));
  }, [bookmarks]);

  const multiSelectedNumbers = useMemo(() => {
    return new Set(multiSelectedAyahs.map((a) => a.n));
  }, [multiSelectedAyahs]);

  const clearSelection = useCallback(() => {
    setSelectedAyah(null);
    setIsMultiSelectMode(false);
    setMultiSelectedAyahs([]);
    setShowNoteInput(false);
  }, []);

  const handleMushafSelectAyah = useCallback(
    (ayah: EnrichedAyah) => {
      setShowNoteInput(false);
      if (isMultiSelectMode) {
        setMultiSelectedAyahs((prev) => {
          const exists = prev.some((a) => a.n === ayah.n);
          if (exists) {
            const next = prev.filter((a) => a.n !== ayah.n);
            if (next.length === 0) {
              setIsMultiSelectMode(false);
              setSelectedAyah(null);
            } else {
              setSelectedAyah(next[0]);
            }
            return next;
          }
          if (prev.length >= 20) {
            showToast(locale === 'ar' ? 'الحد الأقصى 20 آية في الصورة الواحدة' : 'Max 20 ayahs per image');
            return prev;
          }
          const next = [...prev, ayah].sort((a, b) => a.n - b.n);
          setSelectedAyah(next[0]);
          return next;
        });
        return;
      }
      setSelectedAyah((prev) => (prev?.n === ayah.n ? null : ayah));
    },
    [isMultiSelectMode, locale, showToast]
  );

  const handleAddNextAyahToMulti = useCallback(() => {
    const baseList =
      multiSelectedAyahs.length > 0
        ? multiSelectedAyahs
        : selectedAyah
          ? [selectedAyah]
          : [];
    if (baseList.length === 0 || baseList.length >= 20) return;
    const last = baseList[baseList.length - 1];
    const nextGlobal = last.n + 1;
    if (nextGlobal > 6236) return;
    for (const s of surahs) {
      const match = s.ayahs.find((a) => a.n === nextGlobal);
      if (match) {
        const nextEnriched: EnrichedAyah = {
          ...match,
          surahNumber: s.number,
          surahName: s.name,
          surahEnglishName: s.englishName,
          revelationType: s.revelationType,
        };
        setIsMultiSelectMode(true);
        const merged = [...baseList.filter((a) => a.n !== nextEnriched.n), nextEnriched].sort(
          (a, b) => a.n - b.n
        );
        setMultiSelectedAyahs(merged);
        setSelectedAyah(merged[0]);
        return;
      }
    }
  }, [multiSelectedAyahs, selectedAyah, surahs]);

  const handleCopyMultipleAyahs = useCallback(
    async (list: EnrichedAyah[]) => {
      if (list.length === 0) return;
      const body = list
        .map((a) => `${a.text} ﴿${toArabicIndicDigits(a.nInSurah)}﴾`)
        .join(' ');
      const first = list[0];
      const last = list[list.length - 1];
      const refLabel =
        first.surahNumber === last.surahNumber
          ? `${formatSurahName(first.surahName, first.surahEnglishName, locale)} (${formatNum(first.nInSurah)}–${formatNum(last.nInSurah)})`
          : `${formatSurahName(first.surahName, first.surahEnglishName, locale)} – ${formatSurahName(last.surahName, last.surahEnglishName, locale)}`;
      try {
        await navigator.clipboard.writeText(`${body}\n[${refLabel}]`);
        showToast(locale === 'ar' ? `تم نسخ ${formatNum(list.length)} آيات` : `Copied ${list.length} ayahs`);
      } catch {
        // Ignore clipboard failure
      }
    },
    [locale, formatNum, showToast]
  );

  const navigateToPage = useCallback(
    (nextPage: number, highlightAyahGlobal?: number, enterReader = true) => {
      const clamped = Math.max(1, Math.min(604, nextPage));
      setCurrentPage(clamped);
      if (enterReader) {
        setScreenMode('reader');
      }
      const pageAyahs = pagesMap?.get(clamped) ?? [];
      const targetAyah = highlightAyahGlobal
        ? pageAyahs.find((a) => a.n === highlightAyahGlobal) ?? pageAyahs[0]
        : pageAyahs[0];

      if (highlightAyahGlobal && targetAyah) {
        setSelectedAyah(targetAyah);
      } else {
        setSelectedAyah(null);
      }
      setShowNoteInput(false);

      if (targetAyah) {
        const nextPos: ReadingPosition = {
          page: clamped,
          surahNumber: targetAyah.surahNumber,
          ayahNumber: targetAyah.nInSurah,
          updatedAt: new Date().toISOString(),
        };
        setLastReadPos(nextPos);
        saveReadingPosition(nextPos).catch(() => {});
      }
    },
    [pagesMap]
  );

  const handleResumeAudioSession = useCallback(
    (session: SavedLastAudioSession) => {
      navigateToPage(session.page, session.globalAyahNumber, true);
      const found = searchIndex[session.globalAyahNumber - 1]?.ayah;
      if (found) {
        setIsAudioMinimized(false);
        setPlayingAyah(found);
      }
    },
    [navigateToPage, searchIndex]
  );

  const handleToggleBookmark = useCallback(
    async (ayah: EnrichedAyah, note = '') => {
      const existing = bookmarks.find((b) => b.globalAyahNumber === ayah.n);
      if (existing) {
        await removeBookmark(existing.id);
        setBookmarks((prev) => prev.filter((b) => b.id !== existing.id));
        showToast(t.quran.ayahActions.toastBookmarkRemoved);
      } else {
        const newBm: QuranBookmark = {
          id: `bm-${ayah.n}`,
          page: ayah.page,
          surahNumber: ayah.surahNumber,
          surahName: ayah.surahName,
          surahEnglishName: ayah.surahEnglishName,
          ayahNumber: ayah.nInSurah,
          globalAyahNumber: ayah.n,
          ayahSnippet: ayah.text.slice(0, 140),
          note: note.trim(),
          createdAt: new Date().toISOString(),
        };
        await putBookmark(newBm);
        setBookmarks((prev) => [newBm, ...prev]);
        setBookmarkNoteDraft('');
        setShowNoteInput(false);
        showToast(t.quran.ayahActions.toastBookmarkSaved);
      }
    },
    [bookmarks, showToast, t.quran.ayahActions]
  );

  const handleBookmarkCurrentPage = useCallback(() => {
    const first = currentPageAyahs[0];
    if (!first) return;
    handleToggleBookmark(first);
  }, [currentPageAyahs, handleToggleBookmark]);

  const handleCopyAyah = useCallback(
    async (ayah: EnrichedAyah) => {
      const refLine =
        locale === 'ar'
          ? `[${ayah.surahName}: ${toArabicIndicDigits(ayah.nInSurah)} — صفحة ${toArabicIndicDigits(ayah.page)}]`
          : `[${formatSurahName(ayah.surahName, ayah.surahEnglishName, locale)} ${ayah.surahNumber}:${ayah.nInSurah} — ${t.quran.pageLabel(String(ayah.page))}]`;
      const formatted = `﴿ ${ayah.text} ﴾\n${refLine}`;
      try {
        await navigator.clipboard.writeText(formatted);
        showToast(t.quran.ayahActions.toastCopied);
      } catch {
        showToast(t.quran.ayahActions.toastCopyFallback);
      }
    },
    [locale, showToast, t.quran]
  );

  const handleStepAudioAyah = useCallback(
    (delta: number) => {
      if (!playingAyah || searchIndex.length === 0) return;
      const nextGlobal = playingAyah.n + delta;
      if (nextGlobal < 1 || nextGlobal > 6236) {
        setPlayingAyah(null);
        return;
      }
      const nextEntry = searchIndex[nextGlobal - 1];
      if (!nextEntry) return;
      setPlayingAyah(nextEntry.ayah);
      if (nextEntry.ayah.page !== currentPage) {
        navigateToPage(nextEntry.ayah.page, undefined, true);
      }
    },
    [playingAyah, searchIndex, currentPage, navigateToPage]
  );

  const handleQuickRotateToggle = useCallback(() => {
    setOrientationMode(effectiveOrientation === 'landscape' ? 'portrait' : 'landscape');
  }, [effectiveOrientation, setOrientationMode]);

  const handleToggleControls = useCallback(() => {
    setControlsVisible((prev) => {
      const next = !prev;
      if (!next) {
        setSelectedAyah(null);
        setShowNoteInput(false);
        showToast(t.quran.reader.controlsHiddenToast);
      }
      return next;
    });
  }, [showToast, t.quran.reader.controlsHiddenToast]);

  const activeSurahForAudio = useMemo(() => {
    const refAyah = playingAyah ?? currentPageAyahs[0];
    if (!refAyah) return undefined;
    return surahs.find((s) => s.number === refAyah.surahNumber);
  }, [playingAyah, currentPageAyahs, surahs]);

  const todayKey = formatLocalDateKey(new Date());

  const headerSurahLabel = currentPageAyahs[0]
    ? formatSurahName(
        currentPageAyahs[0].surahName,
        currentPageAyahs[0].surahEnglishName,
        locale
      )
    : t.quran.defaultTitle;

  // Report live Quran route & Surah metadata upward for clean URLs and dynamic SEO
  useEffect(() => {
    const first = currentPageAyahs[0];
    onRouteContextChange?.({
      mode: screenMode,
      page: currentPage,
      surahNumber: first?.surahNumber,
      surahNameAr: first?.surahName,
      surahNameEn: first?.surahEnglishName,
    });
  }, [screenMode, currentPage, currentPageAyahs, onRouteContextChange]);

  const isCurrentPageBookmarked = Boolean(
    currentPageAyahs[0] && bookmarkedAyahNumbers.has(currentPageAyahs[0].n)
  );

  const brightness = settings.quranBrightness ?? 100;
  const dimVeilOpacity = brightness < 100 ? ((100 - brightness) / 100) * 0.52 : 0;
  const hasSelectedAyahOverlay = Boolean(selectedAyah && settings.quranViewMode === 'page');

  const BackIcon = isRtl ? ArrowRight : ArrowLeft;
  const PrevIcon = isRtl ? ChevronRight : ChevronLeft;
  const NextIcon = isRtl ? ChevronLeft : ChevronRight;
  const isLandscape = effectiveOrientation === 'landscape';

  // Auto-hide all reader chrome in landscape mode for pure distraction-free Quran reading
  useEffect(() => {
    if (screenMode !== 'reader') return;
    if (isLandscape && settings.quranViewMode === 'page') {
      setControlsVisible(false);
    } else if (!isLandscape) {
      setControlsVisible(true);
    }
  }, [isLandscape, screenMode, settings.quranViewMode]);

  const effectiveControlsVisible =
    settings.quranViewMode === 'list' ? true : controlsVisible;

  const isExpandedAudioOpen = Boolean(playingAyah && !isAudioMinimized);

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      {loading ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
          <p className="text-sm font-semibold">{t.quran.loadingTitle}</p>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {t.quran.loadingSubtitle}
          </p>
        </div>
      ) : error ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
          <p className="text-sm font-semibold" style={{ color: 'var(--danger)' }}>
            {t.quran.loadError}
          </p>
        </div>
      ) : screenMode === 'hub' ? (
        <QuranHubView
          initialTab={hubTab}
          surahs={surahs}
          juzStarts={juzStarts}
          hizbQuarters={hizbQuarters}
          bookmarks={bookmarks}
          khatmah={khatmah}
          lastReadPosition={lastReadPos}
          lastAudioSession={lastAudioSession}
          onOpenReaderPage={(page, highlightGlobal) => {
            setControlsVisible(true);
            navigateToPage(page, highlightGlobal, true);
          }}
          onResumeAudio={handleResumeAudioSession}
          onOpenSearch={() => setShowSearchModal(true)}
          onOpenDisplaySettings={() => setShowDisplaySheet(true)}
          onOpenKhatmah={() => setShowKhatmahModal(true)}
          onDeleteBookmark={async (id) => {
            await removeBookmark(id);
            setBookmarks((prev) => prev.filter((b) => b.id !== id));
          }}
        />
      ) : (
        /* Full-Screen Balanced Mushaf Reader */
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          {/* Floating Translucent Top Reader Bar (Hidden when controlsVisible is false) */}
          {effectiveControlsVisible && (
            <header
              className="absolute inset-x-0 top-0 z-20 flex h-[50px] items-center justify-between gap-1.5 border-b px-2 backdrop-blur-md"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {/* Start: Back to Surah Index Hub + Active Surah Title */}
              <div className="flex min-w-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedAyah(null);
                    setScreenMode('hub');
                  }}
                  aria-label={t.quran.reader.backToHubAria}
                  className="smooth-press flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-xl"
                  style={{ color: 'var(--text-primary)' }}
                >
                  <BackIcon className="h-5 w-5" />
                </button>
                <h1
                  className="max-w-[115px] truncate text-xs font-bold sm:max-w-[190px]"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {headerSurahLabel}
                </h1>
              </div>

              {/* End: Dedicated Landscape Reading Button + Hide UI + Display + Search */}
              <div className="flex shrink-0 items-center gap-1">
                {/* 1-Tap Landscape / Portrait Reading Button */}
                <button
                  type="button"
                  onClick={handleQuickRotateToggle}
                  aria-label={t.quran.quickRotateAria}
                  aria-pressed={isLandscape}
                  className="smooth-press flex min-h-[38px] items-center gap-1 rounded-xl border px-2 text-[11px] font-bold whitespace-nowrap"
                  style={{
                    backgroundColor: isLandscape ? 'var(--accent)' : 'var(--bg-subtle)',
                    borderColor: isLandscape ? 'var(--accent)' : 'var(--border-subtle)',
                    color: isLandscape ? 'var(--accent-text)' : 'var(--text-primary)',
                  }}
                >
                  {isLandscape ? (
                    <Smartphone className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <MonitorSmartphone className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>
                    {isLandscape ? t.quran.reader.portraitLabel : t.quran.reader.landscapeLabel}
                  </span>
                </button>

                {viewportTransform.cssRotated && (
                  <button
                    type="button"
                    onClick={flipLandscapeRotationDir}
                    aria-label={t.settings.flipRotationAria}
                    className="smooth-press flex min-h-[38px] min-w-[36px] items-center justify-center rounded-xl border"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--accent)',
                    }}
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                  </button>
                )}

                {/* 1-Tap Hide Controls for Distraction-Free Full-Screen Mushaf */}
                {settings.quranViewMode === 'page' && (
                  <button
                    type="button"
                    onClick={handleToggleControls}
                    aria-label={t.quran.reader.hideControlsAria}
                    className="smooth-press flex min-h-[38px] items-center gap-1 rounded-xl px-2 text-[11px] font-semibold whitespace-nowrap"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <EyeOff className="h-3.5 w-3.5 shrink-0" />
                    <span className="hidden min-[360px]:inline">
                      {t.quran.reader.hideControlsLabel}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowDisplaySheet(true)}
                  aria-label={t.quran.typographyAria}
                  aria-expanded={showDisplaySheet}
                  className="smooth-press flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: showDisplaySheet ? 'var(--accent-soft)' : 'transparent',
                    color: showDisplaySheet ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  <SlidersHorizontal className="h-[17px] w-[17px]" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowSearchModal(true)}
                  aria-label={t.quran.searchAria}
                  className="smooth-press flex min-h-[38px] min-w-[36px] items-center justify-center rounded-xl"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Search className="h-[17px] w-[17px]" />
                </button>
              </div>
            </header>
          )}

          {/* Main Reader Canvas */}
          <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
            {settings.quranViewMode === 'page' ? (
              <MushafPageView
                page={currentPage}
                ayahs={currentPageAyahs}
                fontSize={settings.quranFontSize}
                controlsVisible={effectiveControlsVisible}
                selectedAyahGlobalNumber={selectedAyah?.n ?? null}
                selectedAyahGlobalNumbers={isMultiSelectMode ? multiSelectedNumbers : undefined}
                playingAyahGlobalNumber={playingAyah?.n ?? null}
                bookmarkedAyahNumbers={bookmarkedAyahNumbers}
                onSelectAyah={handleMushafSelectAyah}
                onToggleControls={handleToggleControls}
                onChangePage={(p) => navigateToPage(p, undefined, true)}
              />
            ) : (
              <AyahListView
                page={currentPage}
                ayahs={currentPageAyahs}
                fontSize={settings.quranFontSize}
                playingAyahGlobalNumber={playingAyah?.n ?? null}
                bookmarkedAyahNumbers={bookmarkedAyahNumbers}
                onPlayAyah={(ayah) => {
                  setIsAudioMinimized(false);
                  setPlayingAyah(ayah);
                }}
                onTafsirAyah={(ayah) => setTafsirAyah(ayah)}
                onToggleBookmark={(ayah) => handleToggleBookmark(ayah)}
                onCopyAyah={handleCopyAyah}
                onShareAyah={(ayah) => setShareAyah(ayah)}
                onChangePage={(p) => navigateToPage(p, undefined, true)}
              />
            )}

            {dimVeilOpacity > 0 && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-10 transition-opacity"
                style={{ backgroundColor: `rgba(0, 0, 0, ${dimVeilOpacity.toFixed(3)})` }}
              />
            )}

            {/* Pure-Reading / Landscape Corner Pill: 1-tap to reveal controls or exit landscape */}
            {settings.quranViewMode === 'page' && !effectiveControlsVisible && (
              <div className="pointer-events-none absolute top-2.5 end-2.5 z-30 flex items-center gap-1.5">
                {isLandscape && (
                  <button
                    type="button"
                    onClick={() => setOrientationMode('portrait')}
                    aria-label={t.quran.reader.portraitLabel}
                    className="pointer-events-auto smooth-press flex min-h-[34px] items-center gap-1 rounded-full border px-2.5 text-[11px] font-bold opacity-75 shadow-sm backdrop-blur-md transition-opacity hover:opacity-100"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--bg-surface) 85%, transparent)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Smartphone className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                    <span>{t.quran.reader.portraitLabel}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setControlsVisible(true)}
                  aria-label={t.quran.reader.showControlsAria}
                  className="pointer-events-auto smooth-press flex h-[34px] w-[34px] items-center justify-center rounded-full border opacity-70 shadow-sm backdrop-blur-md transition-opacity hover:opacity-100"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--bg-surface) 85%, transparent)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Eye className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Compact Floating Selected-Ayah Action Sheet moved below canvas so it NEVER covers ayahs */}
          </div>

          {/* Docked Non-Overlapping Selected-Ayah Action Bar (Single or Multi-Ayah Selection — NEVER covers any ayah) */}
          {selectedAyah && settings.quranViewMode === 'page' && (
            <div
              className="pb-safe shrink-0 border-t px-2.5 py-2 shadow-lg"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <div className="mx-auto max-w-md">
                {isMultiSelectMode ? (
                  <>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="rounded-full px-2 py-0.5 text-[11px] font-bold"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            color: 'var(--accent)',
                          }}
                        >
                          {locale === 'ar'
                            ? `${formatNum(multiSelectedAyahs.length)} آيات محددة`
                            : `${multiSelectedAyahs.length} Ayahs Selected`}
                        </span>
                        <span
                          className="truncate text-[11px]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {locale === 'ar'
                            ? 'انقر على آيات إضافية لتحديدها'
                            : 'Tap more ayahs to add'}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={handleAddNextAyahToMulti}
                          className="smooth-press flex h-7 items-center gap-1 rounded-lg border px-2 text-[11px] font-bold"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            borderColor: 'var(--accent)',
                            color: 'var(--accent)',
                          }}
                        >
                          <Plus className="h-3 w-3" />
                          <span>{locale === 'ar' ? 'التالية' : 'Next'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={clearSelection}
                          aria-label={t.quran.ayahActions.closeAria}
                          className="smooth-press flex h-7 w-7 items-center justify-center rounded-lg"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const list =
                            multiSelectedAyahs.length > 0 ? multiSelectedAyahs : [selectedAyah];
                          setShareAyahs(list);
                          setShareAyah(list[0]);
                          clearSelection();
                        }}
                        className="smooth-press flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-bold"
                        style={{
                          backgroundColor: 'var(--accent)',
                          color: 'var(--accent-text)',
                        }}
                      >
                        <Share2 className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {locale === 'ar'
                            ? `تصدير كصورة (${formatNum(multiSelectedAyahs.length)})`
                            : `Export Image (${multiSelectedAyahs.length})`}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          handleCopyMultipleAyahs(multiSelectedAyahs);
                          clearSelection();
                        }}
                        className="smooth-press flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-bold"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-strong)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <Copy className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                        <span>{locale === 'ar' ? 'نسخ الآيات' : 'Copy Ayahs'}</span>
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="truncate text-[11px] font-bold"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {formatSurahName(
                            selectedAyah.surahName,
                            selectedAyah.surahEnglishName,
                            locale
                          )}{' '}
                          · {formatNum(selectedAyah.nInSurah)}
                        </span>

                        {!bookmarkedAyahNumbers.has(selectedAyah.n) && (
                          <button
                            type="button"
                            onClick={() => setShowNoteInput((prev) => !prev)}
                            aria-label={t.quran.ayahActions.noteToggleBtn}
                            className="smooth-press flex h-6 w-6 items-center justify-center rounded-md"
                            style={{
                              backgroundColor: showNoteInput
                                ? 'var(--accent-soft)'
                                : 'var(--bg-subtle)',
                              color: 'var(--accent)',
                            }}
                          >
                            <MessageSquarePlus className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setIsMultiSelectMode(true);
                            setMultiSelectedAyahs([selectedAyah]);
                            setShowNoteInput(false);
                          }}
                          className="smooth-press flex h-6 items-center gap-1 rounded-lg border px-2 text-[10px] font-bold"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            borderColor: 'var(--accent)',
                            color: 'var(--accent)',
                          }}
                        >
                          <Layers className="h-3 w-3 shrink-0" />
                          <span>{locale === 'ar' ? '+ تحديد عدة آيات' : '+ Multi-Select'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={clearSelection}
                          aria-label={t.quran.ayahActions.closeAria}
                          className="smooth-press flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-5 gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setIsAudioMinimized(false);
                          setPlayingAyah(selectedAyah);
                          clearSelection();
                        }}
                        aria-label={t.quran.ayahActions.recite}
                        className="smooth-press flex min-h-[34px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 text-[10px] font-semibold"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <Play className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                        <span className="max-w-full truncate">{t.quran.ayahActions.recite}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setTafsirAyah(selectedAyah);
                          clearSelection();
                        }}
                        aria-label={locale === 'ar' ? 'تفسير' : 'Tafsir'}
                        className="smooth-press flex min-h-[34px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 text-[10px] font-semibold"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          borderColor: 'var(--accent)',
                          color: 'var(--accent)',
                        }}
                      >
                        <BookOpenText className="h-3.5 w-3.5" />
                        <span className="max-w-full truncate">
                          {locale === 'ar' ? 'تفسير' : 'Tafsir'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleBookmark(selectedAyah, bookmarkNoteDraft)}
                        aria-label={t.quran.ayahActions.saveBookmark}
                        className="smooth-press flex min-h-[34px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 text-[10px] font-semibold"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <Bookmark
                          className="h-3.5 w-3.5"
                          style={{ color: 'var(--accent)' }}
                          fill={bookmarkedAyahNumbers.has(selectedAyah.n) ? 'currentColor' : 'none'}
                        />
                        <span className="max-w-full truncate">
                          {bookmarkedAyahNumbers.has(selectedAyah.n)
                            ? t.quran.ayahActions.removeBookmark
                            : t.quran.ayahActions.saveBookmark}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          handleCopyAyah(selectedAyah);
                          clearSelection();
                        }}
                        aria-label={t.quran.ayahActions.copy}
                        className="smooth-press flex min-h-[34px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 text-[10px] font-semibold"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                        <span className="max-w-full truncate">{t.quran.ayahActions.copy}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setShareAyahs([selectedAyah]);
                          setShareAyah(selectedAyah);
                          clearSelection();
                        }}
                        aria-label={t.quran.ayahActions.shareImage}
                        className="smooth-press flex min-h-[34px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 text-[10px] font-semibold"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <Share2 className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                        <span className="max-w-full truncate">{t.quran.ayahActions.shareImage}</span>
                      </button>
                    </div>

                    {showNoteInput && !bookmarkedAyahNumbers.has(selectedAyah.n) && (
                      <div className="mt-2">
                        <label htmlFor="bookmark-note-input" className="sr-only">
                          {t.quran.ayahActions.noteLabelSr}
                        </label>
                        <input
                          id="bookmark-note-input"
                          type="text"
                          value={bookmarkNoteDraft}
                          onChange={(e) => setBookmarkNoteDraft(e.target.value)}
                          placeholder={t.quran.ayahActions.notePlaceholder}
                          className="w-full rounded-lg border px-2.5 py-1.5 text-base"
                          style={{
                            backgroundColor: 'var(--bg-canvas)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        />
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          )}

          {/* Docked Non-Overlapping Bottom Reader Bar (Never covers any ayah) */}
          {effectiveControlsVisible && !isExpandedAudioOpen && !selectedAyah && (
            <div
              className="pb-safe flex h-[50px] shrink-0 items-center justify-between gap-1 border-t px-2"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <button
                type="button"
                onClick={() => currentPage > 1 && navigateToPage(currentPage - 1, undefined, true)}
                disabled={currentPage <= 1}
                aria-label={t.quran.prevPageAria}
                className="smooth-press flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-xl px-2 text-xs font-semibold disabled:opacity-35"
                style={{ color: 'var(--text-secondary)' }}
              >
                <PrevIcon className="h-4 w-4 shrink-0" />
                <span className="hidden min-[360px]:inline">{t.quran.prevPage}</span>
              </button>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleBookmarkCurrentPage}
                  aria-label={t.quran.reader.bookmarkPageAria}
                  aria-pressed={isCurrentPageBookmarked}
                  className="smooth-press flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl"
                  style={{
                    color: isCurrentPageBookmarked ? '#0EA5E9' : 'var(--text-secondary)',
                  }}
                >
                  <Bookmark
                    className="h-[17px] w-[17px]"
                    fill={isCurrentPageBookmarked ? 'currentColor' : 'none'}
                  />
                </button>

                <span
                  className="tabular-nums px-1.5 text-xs font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {formatNum(currentPage)} / {formatNum(604)}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    if (playingAyah) {
                      setIsAudioMinimized(false);
                      return;
                    }
                    const first = currentPageAyahs[0];
                    if (first) {
                      setIsAudioMinimized(false);
                      setPlayingAyah(first);
                    }
                  }}
                  aria-label={
                    playingAyah ? t.quran.audio.expandPlayerAria : t.quran.reader.playPageAria
                  }
                  className="smooth-press flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: playingAyah ? 'var(--accent-soft)' : 'transparent',
                    color: 'var(--accent)',
                  }}
                >
                  {playingAyah ? (
                    <Volume2 className="h-[17px] w-[17px]" />
                  ) : (
                    <Play className="h-[17px] w-[17px]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    updateSettings({
                      quranViewMode: settings.quranViewMode === 'page' ? 'list' : 'page',
                    })
                  }
                  aria-label={
                    settings.quranViewMode === 'page'
                      ? t.quran.switchToListAria
                      : t.quran.switchToPageAria
                  }
                  className="smooth-press flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {settings.quranViewMode === 'page' ? (
                    <AlignJustify className="h-[17px] w-[17px]" />
                  ) : (
                    <BookOpen className="h-[17px] w-[17px]" />
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={() =>
                  currentPage < 604 && navigateToPage(currentPage + 1, undefined, true)
                }
                disabled={currentPage >= 604}
                aria-label={t.quran.nextPageAria}
                className="smooth-press flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-xl px-2 text-xs font-semibold disabled:opacity-35"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span className="hidden min-[360px]:inline">{t.quran.nextPage}</span>
                <NextIcon className="h-4 w-4 shrink-0" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Subtle Non-Obstructive Bottom Toast Feedback */}
      {toastMessage && (
        <div
          role="status"
          className="pointer-events-none absolute bottom-11 left-1/2 z-40 max-w-[90%] -translate-x-1/2 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-center text-[11px] font-semibold shadow-lg backdrop-blur-md"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-surface) 92%, transparent)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          {toastMessage}
        </div>
      )}

      {/* Optional On-Demand Minimizable Audio Player with Next-Ayah Lookahead Preloading */}
      <AudioPlayerBar
        activeAyah={playingAyah}
        nextAyah={(() => {
          if (!playingAyah) return null;
          const nextGlobal = playingAyah.n + 1;
          if (nextGlobal > 6236) return null;
          for (const s of surahs) {
            const match = s.ayahs.find((a) => a.n === nextGlobal);
            if (match) {
              return {
                ...match,
                surahNumber: s.number,
                surahName: s.name,
                surahEnglishName: s.englishName,
                revelationType: s.revelationType,
              };
            }
          }
          return null;
        })()}
        currentSurah={activeSurahForAudio}
        reciterId={settings.reciterId}
        isMinimized={isAudioMinimized}
        hideMinimizedPill={screenMode === 'reader' && effectiveControlsVisible}
        raiseFloatingPill={hasSelectedAyahOverlay || (screenMode === 'reader' && effectiveControlsVisible)}
        onChangeMinimized={setIsAudioMinimized}
        onChangeReciter={(reciterId) => updateSettings({ reciterId })}
        onStepAyah={handleStepAudioAyah}
        onClosePlayer={() => {
          setIsAudioMinimized(false);
          setPlayingAyah(null);
        }}
      />

      {/* Modals */}
      <QuranDisplaySheet
        isOpen={showDisplaySheet}
        onClose={() => setShowDisplaySheet(false)}
        onOpenGlobalSettings={onOpenSettings}
      />

      <QuranSearchModal
        isOpen={showSearchModal}
        searchIndex={searchIndex}
        onClose={() => setShowSearchModal(false)}
        onSelectResult={(ayah) => {
          setControlsVisible(true);
          navigateToPage(ayah.page, ayah.n, true);
        }}
      />

      <KhatmahModal
        isOpen={showKhatmahModal}
        plan={khatmah}
        todayKey={todayKey}
        currentPage={currentPage}
        onClose={() => setShowKhatmahModal(false)}
        onUpdatePlan={(next) => {
          setKhatmah(next);
          saveKhatmah(next).catch(() => {});
        }}
        onNavigateToPage={(page) => {
          setControlsVisible(true);
          navigateToPage(page, undefined, true);
        }}
      />

      <ShareAyahModal
        ayah={shareAyah}
        initialAyahs={shareAyahs}
        onClose={() => {
          setShareAyah(null);
          setShareAyahs([]);
        }}
      />

      <TafsirModal
        ayah={tafsirAyah}
        onClose={() => setTafsirAyah(null)}
        onStepAyah={(delta) => {
          if (!tafsirAyah) return;
          const targetGlobal = tafsirAyah.n + delta;
          if (targetGlobal < 1 || targetGlobal > 6236) return;
          for (const surah of surahs) {
            const match = surah.ayahs.find((a) => a.n === targetGlobal);
            if (match) {
              setTafsirAyah({
                ...match,
                surahNumber: surah.number,
                surahName: surah.name,
                surahEnglishName: surah.englishName,
                revelationType: surah.revelationType,
              });
              if (match.page !== currentPage) {
                navigateToPage(match.page, match.n, false);
              }
              return;
            }
          }
        }}
      />
    </div>
  );
};
