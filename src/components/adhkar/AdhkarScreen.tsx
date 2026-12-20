import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bed,
  BookOpen,
  BookOpenText,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Heart,
  Home,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  Share2,
  Shield,
  Sparkles,
  Sun,
  Sunrise,
  X,
} from 'lucide-react';
import type {
  AdhkarCategory,
  AdhkarCategoryId,
  AdhkarCumulativeStats,
  AdhkarDailyRecord,
  AdhkarDataset,
  EnrichedAyah,
} from '../../types/domain';
import { ShareAyahModal } from '../quran/ShareAyahModal';
import { TafsirModal } from '../quran/TafsirModal';
import { useAppSettings } from '../../hooks/useAppSettings';
import { useQuranData } from '../../hooks/useQuranData';
import { stripLeadingBasmalah } from '../../lib/arabicSearch';
import {
  DEFAULT_ADHKAR_STATS,
  listAllAdhkarDaily,
  loadAdhkarDaily,
  loadAdhkarStats,
  saveAdhkarDaily,
  saveAdhkarStats,
} from '../../db/database';
import { fetchStaticJsonOfflineFirst } from '../../lib/offlineEngine';
import { getEffectiveDayKey, toArabicIndicDigits } from '../../lib/dateUtils';
import { BACK_PRIORITY, useBackHandler } from '../../lib/backNavigation';
import { getTodayFajrTime } from '../../lib/prayerEngine';
import { triggerCountFeedback } from '../../lib/feedback';
import {
  ShareIslamicCardModal,
  type ShareCardInput,
} from '../common/ShareIslamicCardModal';

function CategoryIcon({ name, className }: { name: string; className?: string }) {
  switch (name) {
    case 'sun':
      return <Sun className={className} />;
    case 'moon':
      return <Moon className={className} />;
    case 'sparkles':
      return <Sparkles className={className} />;
    case 'bed':
      return <Bed className={className} />;
    case 'sunrise':
      return <Sunrise className={className} />;
    case 'home':
      return <Home className={className} />;
    case 'shield':
      return <Shield className={className} />;
    case 'book':
      return <BookOpen className={className} />;
    default:
      return <Heart className={className} />;
  }
}

export const AdhkarScreen: React.FC = () => {
  const { settings, isRtl, t, formatNum, updateSettings, dbRevision } = useAppSettings();
  const { surahs } = useQuranData();

  const [dataset, setDataset] = useState<AdhkarDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [activeDhikrIndex, setActiveDhikrIndex] = useState<number>(0);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [shareCard, setShareCard] = useState<ShareCardInput | null>(null);
  const [selectedSurahAyah, setSelectedSurahAyah] = useState<EnrichedAyah | null>(null);
  const [tafsirAyah, setTafsirAyah] = useState<EnrichedAyah | null>(null);
  const [shareAyah, setShareAyah] = useState<EnrichedAyah | null>(null);
  const [copiedToast, setCopiedToast] = useState(false);

  // Hierarchical Back Navigation for Adhkar Modals, Surah Ayah Selection, and Category -> Overview
  useBackHandler(showHistoryModal, () => setShowHistoryModal(false), BACK_PRIORITY.MODAL);
  useBackHandler(Boolean(tafsirAyah), () => setTafsirAyah(null), BACK_PRIORITY.MODAL);
  useBackHandler(
    Boolean(selectedSurahAyah),
    () => setSelectedSurahAyah(null),
    BACK_PRIORITY.SELECTION
  );
  useBackHandler(
    Boolean(selectedCategoryId),
    () => {
      setSelectedSurahAyah(null);
      setSelectedCategoryId(null);
    },
    BACK_PRIORITY.SUBSCREEN
  );

  const [dailyRecord, setDailyRecord] = useState<AdhkarDailyRecord | null>(null);
  const [stats, setStats] = useState<AdhkarCumulativeStats>(DEFAULT_ADHKAR_STATS);
  const [historyList, setHistoryList] = useState<AdhkarDailyRecord[]>([]);

  const itemRefs = useRef<Record<string, HTMLElement | null>>({});

  // Compute local YYYY-MM-DD key honoring Midnight vs Local Fajr boundary
  const todayKey = useMemo(() => {
    const now = new Date();
    const fajr = settings.dayBoundary === 'fajr' ? getTodayFajrTime(settings, now) : null;
    return getEffectiveDayKey(now, settings.dayBoundary, fajr);
  }, [settings]);

  // Load verified static Adhkar JSON once
  useEffect(() => {
    let active = true;
    fetchStaticJsonOfflineFirst<AdhkarDataset>('/data/adhkar.json')
      .then((json) => {
        if (active) {
          setDataset(json);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Load daily state & cumulative totals from IndexedDB
  useEffect(() => {
    let active = true;
    Promise.all([loadAdhkarDaily(todayKey), loadAdhkarStats(), listAllAdhkarDaily()])
      .then(([daily, st, allHist]) => {
        if (!active) return;
        setDailyRecord(daily);
        setStats(st);
        setHistoryList(allHist);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [todayKey, dbRevision]);

  const categories = dataset?.categories ?? [];
  const activeCategory: AdhkarCategory | undefined = useMemo(
    () => categories.find((c) => c.id === selectedCategoryId),
    [categories, selectedCategoryId]
  );

  // When selecting a category, start at the first incomplete dhikr (or 0 if all completed)
  useEffect(() => {
    setSelectedSurahAyah(null);
    if (!activeCategory) return;
    const firstIncomplete = activeCategory.items.findIndex(
      (it) => (dailyRecord?.counts[it.id] ?? 0) < it.count
    );
    setActiveDhikrIndex(firstIncomplete >= 0 ? firstIncomplete : 0);
  }, [selectedCategoryId]);

  useEffect(() => {
    setSelectedSurahAyah(null);
  }, [activeDhikrIndex]);

  const getLocalizedCategoryCopy = useCallback(
    (cat: AdhkarCategory) => {
      const mapped = t.adhkar.categories[cat.id as AdhkarCategoryId];
      return mapped ?? { title: cat.title, subtitle: cat.subtitle };
    },
    [t.adhkar.categories]
  );

  const getCategoryProgress = useCallback(
    (cat: AdhkarCategory) => {
      const counts = dailyRecord?.counts ?? {};
      let completedItems = 0;
      for (const item of cat.items) {
        if ((counts[item.id] ?? 0) >= item.count) {
          completedItems += 1;
        }
      }
      return {
        completedItems,
        totalItems: cat.items.length,
        isDone: completedItems === cat.items.length && cat.items.length > 0,
      };
    },
    [dailyRecord]
  );

  const handleCountTap = useCallback(
    async (cat: AdhkarCategory, itemIndex: number) => {
      if (!dailyRecord) return;
      const item = cat.items[itemIndex];
      if (!item) return;

      const currentDone = dailyRecord.counts[item.id] ?? 0;
      if (currentDone >= item.count) return;

      const nextDone = currentDone + 1;
      const justFinishedItem = nextDone === item.count;

      triggerCountFeedback({
        hapticEnabled: settings.hapticEnabled,
        soundClickEnabled: settings.soundClickEnabled,
        isMilestone: justFinishedItem,
      });

      const nextCounts = { ...dailyRecord.counts, [item.id]: nextDone };
      const allCatItemsDone = cat.items.every((it) => (nextCounts[it.id] ?? 0) >= it.count);
      const nextCompletedCats = allCatItemsDone
        ? Array.from(new Set([...dailyRecord.completedCategories, cat.id]))
        : dailyRecord.completedCategories;

      const updatedDaily: AdhkarDailyRecord = {
        dateKey: todayKey,
        counts: nextCounts,
        completedCategories: nextCompletedCats,
        updatedAt: new Date().toISOString(),
      };

      const isFirstCompletionToday =
        dailyRecord.completedCategories.length === 0 && nextCompletedCats.length > 0;

      const updatedStats: AdhkarCumulativeStats = {
        totalRepetitions: (stats.totalRepetitions || 0) + 1,
        completedDaysCount:
          (stats.completedDaysCount || 0) +
          (isFirstCompletionToday && stats.lastActiveDate !== todayKey ? 1 : 0),
        lastActiveDate: isFirstCompletionToday ? todayKey : stats.lastActiveDate,
      };

      setDailyRecord(updatedDaily);
      setStats(updatedStats);
      await Promise.all([saveAdhkarDaily(updatedDaily), saveAdhkarStats(updatedStats)]);

      // Refresh history list locally
      setHistoryList((prev) => {
        const others = prev.filter((r) => r.dateKey !== todayKey);
        return [updatedDaily, ...others].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      });

      // Optional controlled auto-advance to next Dhikr page
      if (justFinishedItem && settings.autoAdvanceAdhkar) {
        const nextIdx = itemIndex + 1;
        if (nextIdx < cat.items.length) {
          window.setTimeout(() => {
            setActiveDhikrIndex(nextIdx);
          }, 260);
        }
      }
    },
    [dailyRecord, todayKey, settings, stats]
  );

  const handleResetCategoryToday = useCallback(
    async (cat: AdhkarCategory) => {
      if (!dailyRecord) return;
      const nextCounts = { ...dailyRecord.counts };
      for (const item of cat.items) {
        delete nextCounts[item.id];
      }
      const updatedDaily: AdhkarDailyRecord = {
        dateKey: todayKey,
        counts: nextCounts,
        completedCategories: dailyRecord.completedCategories.filter((id) => id !== cat.id),
        updatedAt: new Date().toISOString(),
      };
      setDailyRecord(updatedDaily);
      await saveAdhkarDaily(updatedDaily);
    },
    [dailyRecord, todayKey]
  );

  /* ==================== Category Reader View ==================== */
  if (activeCategory) {
    const progress = getCategoryProgress(activeCategory);
    const activeCopy = getLocalizedCategoryCopy(activeCategory);
    const BackIcon = isRtl ? ArrowRight : ArrowLeft;

    return (
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        {/* Top Bar */}
        <header
          className="flex h-[52px] shrink-0 items-center justify-between gap-2 border-b px-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={() => setSelectedCategoryId(null)}
            aria-label={t.adhkar.backToListAria}
            className="smooth-press flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl px-2 text-xs font-bold"
            style={{ color: 'var(--text-primary)' }}
          >
            <BackIcon className="h-4 w-4" />
            <span>{t.adhkar.backLabel}</span>
          </button>

          <h1 className="truncate text-sm font-bold">{activeCopy.title}</h1>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() =>
                updateSettings({ adhkarFontSize: Math.max(16, settings.adhkarFontSize - 2) })
              }
              aria-label={t.adhkar.decreaseFontAria}
              className="smooth-press flex h-9 w-9 items-center justify-center rounded-lg"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Minus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                updateSettings({ adhkarFontSize: Math.min(34, settings.adhkarFontSize + 2) })
              }
              aria-label={t.adhkar.increaseFontAria}
              className="smooth-press flex h-9 w-9 items-center justify-center rounded-lg"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Plus className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => handleResetCategoryToday(activeCategory)}
              aria-label={t.adhkar.resetCategoryAria}
              className="smooth-press flex h-9 w-9 items-center justify-center rounded-lg"
              style={{ color: 'var(--text-muted)' }}
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Subbar: Progress & Optional Auto-Advance Toggle */}
        <div
          className="flex shrink-0 items-center justify-between gap-2 border-b px-3.5 py-2 text-xs"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <span className="tabular-nums font-medium" style={{ color: 'var(--text-secondary)' }}>
            {t.adhkar.completedProgress(
              formatNum(progress.completedItems),
              formatNum(progress.totalItems)
            )}
          </span>

          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={settings.autoAdvanceAdhkar}
              onChange={(e) => updateSettings({ autoAdvanceAdhkar: e.target.checked })}
              className="h-4 w-4 accent-[var(--accent)]"
            />
            <span style={{ color: 'var(--text-secondary)' }}>{t.adhkar.autoAdvanceLabel}</span>
          </label>
        </div>

        {/* Single-Dhikr Focused Page View */}
        {(() => {
          const safeIdx = Math.max(0, Math.min(activeCategory.items.length - 1, activeDhikrIndex));
          const item = activeCategory.items[safeIdx];
          if (!item) return null;
          const doneCount = dailyRecord?.counts[item.id] ?? 0;
          const remaining = Math.max(0, item.count - doneCount);
          const isFinished = remaining === 0;
          const isLast = safeIdx >= activeCategory.items.length - 1;
          const PrevNavIcon = isRtl ? ChevronRight : ChevronLeft;
          const NextNavIcon = isRtl ? ChevronLeft : ChevronRight;
          const progressPct = Math.round(((safeIdx + 1) / activeCategory.items.length) * 100);

          return (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {/* Thin Progress Bar */}
              <div className="h-1 w-full shrink-0" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${progressPct}%`,
                    backgroundColor: 'var(--accent)',
                  }}
                />
              </div>

              {/* Scrollable Single Dhikr Card */}
              <div className="app-scroll flex flex-1 flex-col p-3.5">
                <article
                  key={item.id}
                  className="my-auto flex flex-col justify-between rounded-3xl border p-5 shadow-xs"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: isFinished ? 'var(--accent)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="mb-3 flex items-center justify-between text-[11px] font-semibold">
                    <span
                      className="tabular-nums rounded-full px-2.5 py-0.5"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {formatNum(safeIdx + 1)} / {formatNum(activeCategory.items.length)}
                    </span>
                    {isFinished && (
                      <span
                        className="flex items-center gap-1 rounded-full px-2.5 py-0.5"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent)',
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{t.adhkar.completedPraise}</span>
                      </span>
                    )}
                  </div>

                  {/* Timing & Virtue Banner (when present, e.g. Sunnah Surahs) */}
                  {(item.timing || item.virtue) && (
                    <div
                      dir="rtl"
                      className="mb-3.5 space-y-1.5 rounded-2xl border p-3 text-right"
                      style={{
                        backgroundColor: 'var(--gold-soft)',
                        borderColor: 'var(--border-strong)',
                      }}
                    >
                      {item.timing && (
                        <div className="text-[11px] font-bold" style={{ color: 'var(--accent)' }}>
                          الموعد: {item.timing}
                        </div>
                      )}
                      {item.virtue && (
                        <p
                          className="text-xs leading-relaxed"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {item.virtue}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Full Uthmani Surah Text (when item references a Surah) OR Standard Dhikr Text */}
                  {(() => {
                    const matchedSurah = item.surahNumber
                      ? surahs.find((s) => s.number === item.surahNumber)
                      : undefined;
                    if (matchedSurah) {
                      const showBasmalah = matchedSurah.number !== 1 && matchedSurah.number !== 9;
                      const revLabel =
                        matchedSurah.revelationType === 'Medinan'
                          ? t.quran.revelation.Medinan
                          : t.quran.revelation.Meccan;
                      return (
                        <div dir="rtl" className="space-y-3 text-right">
                          <div
                            className="flex items-center justify-between rounded-xl border px-3.5 py-2 text-center"
                            style={{
                              backgroundColor: 'var(--bg-subtle)',
                              borderColor: 'var(--border-strong)',
                            }}
                          >
                            <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                              {revLabel}
                            </span>
                            <span
                              className="font-quran text-lg"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {matchedSurah.name}
                            </span>
                            <span
                              className="tabular-nums text-[11px]"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {formatNum(matchedSurah.ayahs.length)}{' '}
                              {isRtl ? 'آية' : 'ayahs'}
                            </span>
                          </div>
                          <p
                            className="text-center text-[11px]"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {isRtl
                              ? 'انقر على أي آية للتفسير أو النسخ أو المشاركة كصورة'
                              : 'Tap any ayah for Tafsir, copy, or image share'}
                          </p>
                          {showBasmalah && (
                            <p
                              className="text-center font-quran"
                              style={{
                                fontSize: `${Math.max(18, settings.adhkarFontSize - 2)}px`,
                                color: 'var(--text-primary)',
                              }}
                            >
                              بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                            </p>
                          )}
                          <div
                            className="text-justify font-quran"
                            style={{
                              fontSize: `${settings.adhkarFontSize}px`,
                              lineHeight: 2.15,
                              color: 'var(--text-primary)',
                            }}
                          >
                            {matchedSurah.ayahs.map((a) => {
                              const enriched: EnrichedAyah = {
                                ...a,
                                surahNumber: matchedSurah.number,
                                surahName: matchedSurah.name,
                                surahEnglishName: matchedSurah.englishName,
                                revelationType: matchedSurah.revelationType,
                              };
                              const isSelected = selectedSurahAyah?.n === a.n;
                              return (
                                <span
                                  key={a.n}
                                  role="button"
                                  tabIndex={0}
                                  onClick={() =>
                                    setSelectedSurahAyah((prev) =>
                                      prev?.n === a.n ? null : enriched
                                    )
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      setSelectedSurahAyah((prev) =>
                                        prev?.n === a.n ? null : enriched
                                      );
                                    }
                                  }}
                                  className="cursor-pointer rounded-md px-0.5 transition-colors"
                                  style={{
                                    touchAction: 'manipulation',
                                    WebkitTapHighlightColor: 'transparent',
                                    backgroundColor: isSelected
                                      ? 'var(--gold-soft)'
                                      : 'transparent',
                                  }}
                                >
                                  {stripLeadingBasmalah(
                                    matchedSurah.number,
                                    a.nInSurah,
                                    a.text
                                  )}{' '}
                                  <span
                                    className="inline-block whitespace-nowrap px-0.5 text-[0.76em] select-none"
                                    style={{ color: 'var(--gold-ornament)' }}
                                  >
                                    ﴿{toArabicIndicDigits(a.nInSurah)}﴾
                                  </span>{' '}
                                </span>
                              );
                            })}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <p
                        dir="rtl"
                        className="selectable-text whitespace-pre-line font-quran text-right"
                        style={{
                          fontSize: `${settings.adhkarFontSize}px`,
                          lineHeight: 2.15,
                          color: 'var(--text-primary)',
                        }}
                      >
                        {item.text}
                      </p>
                    );
                  })()}

                  {/* Authentic Source Metadata */}
                  <p
                    dir="rtl"
                    className="mt-4 border-t pt-2.5 text-right text-xs leading-relaxed"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    {item.source}
                  </p>
                </article>
              </div>

              {/* Interactive Ayah Action Bar when an Ayah inside a Surah is tapped */}
              {selectedSurahAyah && (
                <div
                  className="shrink-0 border-t px-3 py-2"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      {selectedSurahAyah.surahName} · {formatNum(selectedSurahAyah.nInSurah)}
                      {copiedToast ? (isRtl ? ' — تم النسخ ✓' : ' — Copied ✓') : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSelectedSurahAyah(null)}
                      className="flex h-6 w-6 items-center justify-center rounded-lg"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setTafsirAyah(selectedSurahAyah);
                        setSelectedSurahAyah(null);
                      }}
                      className="smooth-press flex min-h-[36px] items-center justify-center gap-1 rounded-xl border text-xs font-bold"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'var(--accent)',
                        color: 'var(--accent)',
                      }}
                    >
                      <BookOpenText className="h-3.5 w-3.5" />
                      <span>{isRtl ? 'تفسير' : 'Tafsir'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const text = `${stripLeadingBasmalah(selectedSurahAyah.surahNumber, selectedSurahAyah.nInSurah, selectedSurahAyah.text)} ﴿${toArabicIndicDigits(selectedSurahAyah.nInSurah)}﴾ [${selectedSurahAyah.surahName}]`;
                        await navigator.clipboard?.writeText(text).catch(() => {});
                        setCopiedToast(true);
                        window.setTimeout(() => setCopiedToast(false), 1800);
                      }}
                      className="smooth-press flex min-h-[36px] items-center justify-center gap-1 rounded-xl border text-xs font-bold"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <Copy className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                      <span>{isRtl ? 'نسخ' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShareAyah(selectedSurahAyah);
                        setSelectedSurahAyah(null);
                      }}
                      className="smooth-press flex min-h-[36px] items-center justify-center gap-1 rounded-xl border text-xs font-bold"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <Share2 className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                      <span>{isRtl ? 'مشاركة كصورة' : 'Share'}</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Pinned Bottom Action & Prev/Next Page Controls */}
              <div
                className="shrink-0 space-y-2 border-t px-3.5 py-3"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {/* Large Ergonomic Tap-to-Count Button */}
                <button
                  type="button"
                  disabled={isFinished}
                  onClick={() => handleCountTap(activeCategory, safeIdx)}
                  aria-label={
                    isFinished
                      ? t.adhkar.completedAria(item.count)
                      : t.adhkar.tapAria(remaining, item.count)
                  }
                  className="smooth-press flex min-h-[52px] w-full items-center justify-between rounded-2xl px-4 text-sm font-bold"
                  style={{
                    backgroundColor: isFinished ? 'var(--accent-soft)' : 'var(--accent)',
                    color: isFinished ? 'var(--accent)' : 'var(--accent-text)',
                  }}
                >
                  <span>{isFinished ? t.adhkar.completedPraise : t.adhkar.tapToCount}</span>
                  <span className="tabular-nums text-base">
                    {isFinished ? (
                      <span className="flex items-center gap-1 text-xs">
                        <CheckCircle2 className="h-4 w-4" />
                        <span dir="ltr">
                          {formatNum(item.count)} / {formatNum(item.count)}
                        </span>
                      </span>
                    ) : (
                      <>
                        {t.adhkar.remainingCount(remaining)}{' '}
                        <span className="text-xs font-normal opacity-80">
                          {t.adhkar.ofTotalCount(item.count)}
                        </span>
                      </>
                    )}
                  </span>
                </button>

                {/* Previous / Next Dhikr Page Stepper */}
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={safeIdx <= 0}
                    onClick={() => setActiveDhikrIndex((prev) => Math.max(0, prev - 1))}
                    className="smooth-press flex min-h-[42px] flex-1 items-center justify-center gap-1 rounded-xl border px-3 text-xs font-bold disabled:opacity-35"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <PrevNavIcon className="h-4 w-4" />
                    <span>{isRtl ? 'السابق' : 'Previous'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const body = item.virtue ? `${item.text}\n\n${item.virtue}` : item.text;
                      setShareCard({
                        kind: item.virtue ? 'hadith' : 'dhikr',
                        title: activeCopy.title,
                        bodyText: body,
                        sourceText: item.source,
                        fileName: `rooh-${item.id}`,
                      });
                    }}
                    aria-label={isRtl ? 'مشاركة الذكر كصورة' : 'Share as Image'}
                    title={isRtl ? 'مشاركة كصورة' : 'Share as Image'}
                    className="smooth-press flex min-h-[42px] min-w-[46px] shrink-0 items-center justify-center rounded-xl border px-2.5"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--accent)',
                    }}
                  >
                    <Share2 className="h-4 w-4" />
                  </button>

                  {isLast ? (
                    <button
                      type="button"
                      onClick={() => setSelectedCategoryId(null)}
                      className="smooth-press flex min-h-[42px] flex-1 items-center justify-center gap-1 rounded-xl px-3 text-xs font-bold"
                      style={{
                        backgroundColor: isFinished ? 'var(--accent)' : 'var(--bg-subtle)',
                        color: isFinished ? 'var(--accent-text)' : 'var(--text-primary)',
                      }}
                    >
                      <CheckCircle2 className="h-4 w-4" />
                      <span>{isRtl ? 'إنهاء والعودة' : 'Done'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setActiveDhikrIndex((prev) =>
                          Math.min(activeCategory.items.length - 1, prev + 1)
                        )
                      }
                      className="smooth-press flex min-h-[42px] flex-1 items-center justify-center gap-1 rounded-xl border px-3 text-xs font-bold"
                      style={{
                        backgroundColor: isFinished ? 'var(--accent)' : 'var(--bg-subtle)',
                        borderColor: isFinished ? 'var(--accent)' : 'var(--border-subtle)',
                        color: isFinished ? 'var(--accent-text)' : 'var(--text-primary)',
                      }}
                    >
                      <span>{isRtl ? 'الذكر التالي' : 'Next'}</span>
                      <NextNavIcon className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })()}

        <ShareIslamicCardModal card={shareCard} onClose={() => setShareCard(null)} />
        <ShareAyahModal ayah={shareAyah} onClose={() => setShareAyah(null)} />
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
                return;
              }
            }
          }}
        />
      </div>
    );
  }

  /* ==================== Categories Overview ==================== */
  const completedCatsToday = categories.filter((c) => getCategoryProgress(c).isDone).length;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Header */}
      <header
        className="flex h-[52px] shrink-0 items-center justify-between gap-2 border-b px-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <h1 className="truncate text-base font-bold">{t.adhkar.title}</h1>
        <button
          type="button"
          onClick={() => setShowHistoryModal(true)}
          aria-label={t.adhkar.historyBtnAria}
          className="smooth-press flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-xl px-2.5 text-xs font-semibold"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <CalendarDays className="h-4 w-4" style={{ color: 'var(--accent)' }} />
          <span>{t.adhkar.historyBtn}</span>
        </button>
      </header>

      <div className="app-scroll flex-1 space-y-3.5 p-3.5">
        {/* Strict Separation: Daily Completion vs Cumulative Total */}
        <section className="grid grid-cols-2 gap-2.5">
          <div
            className="rounded-2xl border p-3.5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {t.adhkar.todayProgressLabel(todayKey)}
            </p>
            <p
              className="tabular-nums mt-1 text-xl font-bold"
              style={{ color: 'var(--accent)' }}
              dir="ltr"
            >
              {completedCatsToday} / {categories.length}
            </p>
            <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              {t.adhkar.completedCategoriesSub}
            </p>
          </div>

          <div
            className="rounded-2xl border p-3.5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {t.adhkar.cumulativeTotalLabel}
            </p>
            <p
              className="tabular-nums mt-1 text-xl font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              {stats.totalRepetitions}
            </p>
            <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              {t.adhkar.cumulativeSub(stats.completedDaysCount)}
            </p>
          </div>
        </section>

        {/* Categories List */}
        {loading ? (
          <div className="py-12 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            {t.adhkar.loadingAdhkar}
          </div>
        ) : (
          <div className="space-y-2.5">
            {categories.map((cat) => {
              const prog = getCategoryProgress(cat);
              const copy = getLocalizedCategoryCopy(cat);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className="smooth-press flex min-h-[68px] w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-start"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: prog.isDone ? 'var(--accent)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
                      style={{
                        backgroundColor: prog.isDone ? 'var(--accent)' : 'var(--accent-soft)',
                        color: prog.isDone ? 'var(--accent-text)' : 'var(--accent)',
                      }}
                    >
                      <CategoryIcon name={cat.icon} className="h-5 w-5" />
                    </span>

                    <div className="min-w-0">
                      <h2 className="truncate text-sm font-bold">{copy.title}</h2>
                      <p
                        className="mt-0.5 truncate text-xs"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {copy.subtitle}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-end">
                    <span
                      className="tabular-nums text-xs font-semibold"
                      style={{ color: prog.isDone ? 'var(--accent)' : 'var(--text-secondary)' }}
                      dir="ltr"
                    >
                      {prog.completedItems} / {prog.totalItems}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Daily History Log Modal */}
      {showHistoryModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.adhkar.historyModal.dialogAria}
          className="absolute inset-0 z-40 flex flex-col"
          style={{ backgroundColor: 'var(--bg-canvas)' }}
        >
          <div
            className="flex h-14 shrink-0 items-center justify-between border-b px-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <h2 className="truncate text-base font-bold">{t.adhkar.historyModal.title}</h2>
            <button
              type="button"
              onClick={() => setShowHistoryModal(false)}
              aria-label={t.adhkar.historyModal.closeAria}
              className="smooth-press flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="app-scroll flex-1 space-y-2.5 p-4">
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {t.adhkar.historyModal.explanation}
            </p>
            {historyList.filter((h) => Object.keys(h.counts).length > 0).length === 0 ? (
              <div
                className="rounded-2xl border p-6 text-center text-sm"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {t.adhkar.historyModal.emptyState}
              </div>
            ) : (
              historyList
                .filter((h) => Object.keys(h.counts).length > 0)
                .map((rec) => {
                  const totalRepsThatDay = Object.values(rec.counts).reduce((a, b) => a + b, 0);
                  return (
                    <div
                      key={rec.dateKey}
                      className="flex items-center justify-between rounded-2xl border p-3.5"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div>
                        <div className="tabular-nums text-sm font-bold">{rec.dateKey}</div>
                        <div className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                          {t.adhkar.historyModal.completedCategoriesCount(
                            formatNum(rec.completedCategories.length)
                          )}
                        </div>
                      </div>
                      <span
                        className="tabular-nums text-xs font-semibold"
                        style={{ color: 'var(--accent)' }}
                      >
                        {t.adhkar.historyModal.repetitionsCount(formatNum(totalRepsThatDay))}
                      </span>
                    </div>
                  );
                })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
