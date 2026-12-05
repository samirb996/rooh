import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  CheckCircle2,
  PlaySquare,
  Search,
  Settings2,
  Trash2,
} from 'lucide-react';
import type { KhatmahPlan, QuranBookmark, QuranSurah, ReadingPosition } from '../../types/domain';
import type { JuzStartEntry } from '../../hooks/useQuranData';
import type { HizbQuarterEntry } from '../../lib/quranIndex';
import { groupBookmarksByJuz, groupHizbQuartersByJuz } from '../../lib/quranIndex';
import { useAppSettings } from '../../hooks/useAppSettings';
import { formatSurahName } from '../../i18n';
import { normalizeArabicQuery, normalizeLatinQuery } from '../../lib/arabicSearch';
import { computeKhatmahMetrics } from '../../lib/khatmahLogic';
import { formatLocalDateKey, toWesternDigits } from '../../lib/dateUtils';
import type { SavedLastAudioSession } from '../../lib/devicePreferences';

export type HubTab = 'surahs' | 'juz' | 'bookmarks';

interface QuranHubViewProps {
  initialTab?: HubTab;
  surahs: QuranSurah[];
  juzStarts: JuzStartEntry[];
  hizbQuarters: HizbQuarterEntry[];
  bookmarks: QuranBookmark[];
  khatmah: KhatmahPlan;
  lastReadPosition: ReadingPosition;
  lastAudioSession: SavedLastAudioSession | null;
  onOpenReaderPage: (page: number, highlightAyahGlobal?: number) => void;
  onResumeAudio: (session: SavedLastAudioSession) => void;
  onOpenSearch: () => void;
  onOpenDisplaySettings: () => void;
  onOpenKhatmah: () => void;
  onDeleteBookmark: (id: string) => void;
}

/**
 * Clean 8-pointed Rub' el-Hizb octagonal star emblem matching authentic Mushaf indexes.
 */
const IslamicStarBadge: React.FC<{ label: string; active?: boolean }> = ({ label, active }) => (
  <span className="relative flex h-9 w-9 shrink-0 items-center justify-center">
    <svg
      viewBox="0 0 36 36"
      className="absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      <rect
        x="6.5"
        y="6.5"
        width="23"
        height="23"
        rx="3.5"
        fill={active ? 'var(--accent-soft)' : 'var(--bg-subtle)'}
        stroke={active ? 'var(--accent)' : 'var(--border-strong)'}
        strokeWidth="1.2"
      />
      <rect
        x="6.5"
        y="6.5"
        width="23"
        height="23"
        rx="3.5"
        transform="rotate(45 18 18)"
        fill={active ? 'var(--accent-soft)' : 'var(--bg-subtle)'}
        stroke={active ? 'var(--accent)' : 'var(--border-strong)'}
        strokeWidth="1.2"
      />
    </svg>
    <span
      className="tabular-nums relative z-10 text-[11px] font-bold leading-none"
      style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}
    >
      {label}
    </span>
  </span>
);

export const QuranHubView: React.FC<QuranHubViewProps> = ({
  initialTab = 'surahs',
  surahs,
  juzStarts,
  hizbQuarters,
  bookmarks,
  khatmah,
  lastReadPosition,
  lastAudioSession,
  onOpenReaderPage,
  onResumeAudio,
  onOpenSearch,
  onOpenDisplaySettings,
  onOpenKhatmah,
  onDeleteBookmark,
}) => {
  const { locale, t, formatNum } = useAppSettings();
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [surahQuery, setSurahQuery] = useState('');
  const [bookmarkSort, setBookmarkSort] = useState<'mushaf' | 'recent'>('mushaf');

  // Sync external tab intent (e.g. Home -> Favorites)
  React.useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const numericPageJump = useMemo(() => {
    const trimmed = toWesternDigits(surahQuery).trim();
    if (!/^\d{1,3}$/.test(trimmed)) return null;
    const n = Number(trimmed);
    return n >= 1 && n <= 604 ? n : null;
  }, [surahQuery]);

  const filteredSurahs = useMemo(() => {
    const trimmed = toWesternDigits(surahQuery).trim();
    if (!trimmed) return surahs;

    const qNum = Number(trimmed);
    const qAr = normalizeArabicQuery(trimmed);
    const qLat = normalizeLatinQuery(trimmed).replace(/^surah\s+/, '');
    const qLatCompact = qLat.replace(/^al\s*/, '').replace(/\s+/g, '');

    return surahs.filter((s) => {
      if (Number.isInteger(qNum) && s.number === qNum) return true;
      if (qAr && normalizeArabicQuery(s.name).includes(qAr)) return true;
      if (qLat) {
        const sLat = normalizeLatinQuery(s.englishName);
        const sLatCompact = sLat.replace(/^al\s*/, '').replace(/\s+/g, '');
        if (sLat.includes(qLat) || (qLatCompact.length >= 2 && sLatCompact.includes(qLatCompact))) {
          return true;
        }
      }
      return false;
    });
  }, [surahs, surahQuery]);

  // Interleave Juz 1..30 divider rows into unfiltered Surah list
  const surahsWithJuzHeaders = useMemo(() => {
    const isFiltering = surahQuery.trim().length > 0;
    let cursorJuzIdx = 0;

    return filteredSurahs.map((surah, idx) => {
      const precedingJuzs: JuzStartEntry[] = [];
      if (!isFiltering && juzStarts.length > 0) {
        if (idx === 0 && juzStarts[0]) {
          precedingJuzs.push(juzStarts[0]);
          cursorJuzIdx = 1;
        } else {
          while (
            cursorJuzIdx < juzStarts.length &&
            juzStarts[cursorJuzIdx].page <= surah.startPage
          ) {
            precedingJuzs.push(juzStarts[cursorJuzIdx]);
            cursorJuzIdx += 1;
          }
        }
      }
      return { surah, precedingJuzs };
    });
  }, [filteredSurahs, juzStarts, surahQuery]);

  const hizbGroupsByJuz = useMemo(
    () => groupHizbQuartersByJuz(hizbQuarters, juzStarts),
    [hizbQuarters, juzStarts]
  );

  const juzGroupedBookmarks = useMemo(
    () => groupBookmarksByJuz(bookmarks, juzStarts),
    [bookmarks, juzStarts]
  );

  const bookmarkedSurahNumbers = useMemo(
    () => new Set(bookmarks.map((b) => b.surahNumber)),
    [bookmarks]
  );

  const khatmahPct = useMemo(
    () => computeKhatmahMetrics(khatmah, formatLocalDateKey(new Date())).progressPercent,
    [khatmah]
  );

  const lastReadSurahObj = useMemo(() => {
    const num = lastReadPosition.surahNumber || 1;
    return surahs.find((s) => s.number === num) ?? surahs[0];
  }, [surahs, lastReadPosition.surahNumber]);

  const qr = t.quran.indexModal.quickResume;
  const lastReadSurahLabel = lastReadSurahObj
    ? formatSurahName(lastReadSurahObj.name, lastReadSurahObj.englishName, locale)
    : t.quran.indexModal.milestones.fatihah;
  const lastReadRef = `${formatNum(lastReadPosition.surahNumber || 1)}:${formatNum(
    lastReadPosition.ayahNumber || 1
  )}`;

  const lastAudioLabel = lastAudioSession
    ? formatSurahName(lastAudioSession.surahName, lastAudioSession.surahEnglishName, locale)
    : lastReadSurahLabel;
  const lastAudioRef = lastAudioSession
    ? `${formatNum(lastAudioSession.surahNumber)}:${formatNum(lastAudioSession.ayahNumber)}`
    : qr.noAudioSub;

  const renderQuickCards = () => (
    <div className="grid grid-cols-3 gap-2">
      {/* 1. Khatmah Plan */}
      <button
        type="button"
        onClick={onOpenKhatmah}
        className="smooth-press flex min-h-[84px] flex-col justify-between rounded-2xl border p-2.5 text-start"
        style={{
          backgroundColor: 'var(--accent-soft)',
          borderColor: 'var(--accent)',
        }}
      >
        <div>
          <div className="truncate text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
            {qr.khatmahTitle}
          </div>
          <div className="mt-0.5 truncate text-[10.5px]" style={{ color: 'var(--text-secondary)' }}>
            {khatmahPct > 0 ? qr.khatmahActiveSub(formatNum(khatmahPct)) : qr.khatmahStartSub}
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between">
          <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
          <span className="tabular-nums text-[10.5px] font-bold" style={{ color: 'var(--accent)' }}>
            {formatNum(khatmahPct)}%
          </span>
        </div>
      </button>

      {/* 2. Continue Reading / Saved Position (آخر تلاوة · إكمال) */}
      <button
        type="button"
        onClick={() => onOpenReaderPage(lastReadPosition.page || 1)}
        aria-label={`${t.quran.hub.continueSavedBtn} — ${lastReadSurahLabel}`}
        className="smooth-press flex min-h-[84px] flex-col justify-between rounded-2xl border p-2.5 text-start"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div>
          <div className="truncate text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
            {lastReadSurahLabel}
          </div>
          <div
            className="tabular-nums mt-0.5 truncate text-[10.5px] font-medium"
            style={{ color: 'var(--text-secondary)' }}
            dir="ltr"
          >
            {lastReadRef}
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between gap-1">
          <span className="truncate text-[10px] font-semibold" style={{ color: 'var(--accent)' }}>
            {qr.lastReadTitle}
          </span>
          <Bookmark className="h-4 w-4 shrink-0 text-sky-500" fill="currentColor" />
        </div>
      </button>

      {/* 3. Last Audio Session (آخر تشغيل) */}
      <button
        type="button"
        onClick={() => {
          if (lastAudioSession) {
            onResumeAudio(lastAudioSession);
          } else {
            onOpenReaderPage(lastReadPosition.page || 1);
          }
        }}
        className="smooth-press flex min-h-[84px] flex-col justify-between rounded-2xl border p-2.5 text-start"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div>
          <div className="truncate text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
            {lastAudioLabel}
          </div>
          <div
            className="tabular-nums mt-0.5 truncate text-[10.5px]"
            style={{ color: 'var(--text-secondary)' }}
            dir={lastAudioSession ? 'ltr' : undefined}
          >
            {lastAudioRef}
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between gap-1">
          <span className="truncate text-[10px]" style={{ color: 'var(--text-muted)' }}>
            {qr.lastAudioTitle}
          </span>
          <PlaySquare className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
        </div>
      </button>
    </div>
  );

  const renderBookmarkRow = (bm: QuranBookmark) => {
    const localizedBmSurah = formatSurahName(bm.surahName, bm.surahEnglishName, locale);
    return (
      <div
        key={bm.id}
        className="flex items-center justify-between gap-2 px-4 py-3"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <button
          type="button"
          onClick={() => onOpenReaderPage(bm.page, bm.globalAyahNumber)}
          className="flex min-w-0 flex-1 items-start justify-between gap-3 text-start"
        >
          <div className="min-w-0 flex-1">
            <p
              dir="rtl"
              className="font-quran truncate text-right text-[18px]"
              style={{ color: 'var(--text-primary)', lineHeight: 1.9 }}
            >
              {bm.ayahSnippet}
            </p>
            <div
              className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              <span>{t.quran.hub.hizbAyahMeta(localizedBmSurah, formatNum(bm.ayahNumber))}</span>
              {bm.note && (
                <>
                  <span aria-hidden="true">·</span>
                  <span style={{ color: 'var(--accent)' }}>{bm.note}</span>
                </>
              )}
            </div>
          </div>

          <span
            className="tabular-nums mt-1.5 shrink-0 text-xs font-semibold"
            style={{ color: 'var(--text-muted)' }}
          >
            {formatNum(bm.page)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onDeleteBookmark(bm.id)}
          aria-label={t.quran.indexModal.deleteBookmarkAria(localizedBmSurah, bm.ayahNumber)}
          className="smooth-press flex min-h-[42px] min-w-[42px] shrink-0 items-center justify-center rounded-xl"
          style={{ color: 'var(--danger)' }}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    );
  };

  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Subtle Emerald-Washed Quran Header & 3 Clean Underline Tabs */}
      <div
        className="shrink-0 border-b"
        style={{
          background:
            'linear-gradient(180deg, var(--accent-soft) 0%, var(--bg-surface) 100%)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <header className="flex h-[54px] items-center justify-between gap-2 px-4">
          <div className="flex min-w-0 items-center gap-2">
            <BookOpen className="h-5 w-5 shrink-0" style={{ color: 'var(--accent)' }} />
            <h1 className="truncate text-lg font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              {t.quran.hub.headerTitle}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {/* Saved Position Quick-Jump / Continue Button */}
            <button
              type="button"
              onClick={() => onOpenReaderPage(lastReadPosition.page || 1)}
              className="smooth-press flex min-h-[38px] items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-text)',
              }}
            >
              <Bookmark className="h-3.5 w-3.5 shrink-0" fill="currentColor" />
              <span className="whitespace-nowrap">{t.quran.hub.continueSavedBtn}</span>
            </button>

            <button
              type="button"
              onClick={onOpenSearch}
              aria-label={t.quran.searchAria}
              className="smooth-press flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl"
              style={{ color: 'var(--text-primary)' }}
            >
              <Search className="h-[19px] w-[19px]" />
            </button>

            <button
              type="button"
              onClick={onOpenDisplaySettings}
              aria-label={t.quran.hub.settingsAria}
              className="smooth-press flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl"
              style={{ color: 'var(--text-primary)' }}
            >
              <Settings2 className="h-[19px] w-[19px]" />
            </button>
          </div>
        </header>

        {/* 3 Clean Underline Tabs: السورة | الجزء | المفضلة */}
        <div role="tablist" aria-label={t.quran.indexModal.dialogAria} className="grid grid-cols-3 px-2">
          {(
            [
              { id: 'surahs', label: t.quran.indexModal.tabs.surahs },
              { id: 'juz', label: t.quran.indexModal.tabs.juz },
              {
                id: 'bookmarks',
                label:
                  bookmarks.length > 0
                    ? `${t.quran.indexModal.favoritesTabLabel} (${formatNum(bookmarks.length)})`
                    : t.quran.indexModal.favoritesTabLabel,
              },
            ] as const
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className="smooth-press relative flex min-h-[44px] items-center justify-center px-2 text-sm font-bold whitespace-nowrap"
                style={{
                  color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                <span className="truncate">{item.label}</span>
                {active && (
                  <span
                    className="absolute bottom-0 h-[2.5px] w-10 rounded-full"
                    style={{ backgroundColor: 'var(--accent)' }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Hub Body */}
      <div className="app-scroll flex-1">
        {tab === 'surahs' && (
          <div className="mx-auto max-w-4xl">
            {/* Quick-Resume Cards + Inline Surah/Page Filter */}
            <div className="space-y-2.5 p-3">
              {renderQuickCards()}

              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <label htmlFor="hub-surah-filter" className="sr-only">
                    {t.quran.indexModal.surahFilterSr}
                  </label>
                  <input
                    id="hub-surah-filter"
                    type="search"
                    value={surahQuery}
                    onChange={(e) => setSurahQuery(e.target.value)}
                    placeholder={t.quran.indexModal.surahFilterPlaceholder}
                    className="w-full rounded-xl border px-3.5 py-2 text-sm"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
                {numericPageJump !== null && (
                  <button
                    type="button"
                    onClick={() => onOpenReaderPage(numericPageJump)}
                    className="smooth-press min-h-[40px] shrink-0 whitespace-nowrap rounded-xl px-3.5 text-xs font-bold"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-text)',
                    }}
                  >
                    {t.quran.pageLabel(formatNum(numericPageJump))}
                  </button>
                )}
              </div>
            </div>

            {/* Full-Width Surah Index List Grouped by Juz 1..30 */}
            <div className="pb-4">
              {surahsWithJuzHeaders.map(({ surah, precedingJuzs }) => {
                const revKey = surah.revelationType === 'Medinan' ? 'Medinan' : 'Meccan';
                const isLastReadSurah = lastReadPosition.surahNumber === surah.number;
                const isLastAudioSurah = lastAudioSession?.surahNumber === surah.number;
                const hasBookmarkInSurah = bookmarkedSurahNumbers.has(surah.number);

                return (
                  <React.Fragment key={surah.number}>
                    {precedingJuzs.map((jz) => (
                      <button
                        key={`hub-juz-${jz.juz}`}
                        type="button"
                        onClick={() => onOpenReaderPage(jz.page)}
                        className="flex w-full items-center justify-between border-y px-4 py-2 text-xs font-bold"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        <span>{t.quran.juzLabel(formatNum(jz.juz))}</span>
                        <span className="tabular-nums">{formatNum(jz.page)}</span>
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={() => onOpenReaderPage(surah.startPage)}
                      className="flex min-h-[62px] w-full items-center justify-between gap-3 border-b px-4 py-2.5 text-start transition-colors"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: isLastReadSurah
                          ? 'var(--accent-soft)'
                          : 'var(--bg-surface)',
                      }}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <IslamicStarBadge
                          label={formatNum(surah.number)}
                          active={isLastReadSurah}
                        />
                        <div className="min-w-0">
                          <div
                            className="truncate text-[15px] font-bold"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {locale === 'ar'
                              ? surah.name
                              : `${surah.englishName} · ${surah.name}`}
                          </div>
                          <div className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                            {t.quran.revelation[revKey]} ·{' '}
                            {t.quran.indexModal.ayahCountLabel(formatNum(surah.ayahCount))}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        {(isLastReadSurah || hasBookmarkInSurah) && (
                          <Bookmark
                            className="h-4 w-4 shrink-0 text-sky-500"
                            fill={isLastReadSurah ? 'currentColor' : 'none'}
                            aria-hidden="true"
                          />
                        )}
                        {isLastAudioSurah && (
                          <PlaySquare
                            className="h-4 w-4 shrink-0"
                            style={{ color: 'var(--accent)' }}
                            aria-hidden="true"
                          />
                        )}
                        <span
                          className="tabular-nums min-w-[26px] text-end text-xs font-semibold"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {formatNum(surah.startPage)}
                        </span>
                      </div>
                    </button>
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'juz' && (
          <div className="mx-auto max-w-4xl">
            <div className="p-3">{renderQuickCards()}</div>

            {/* 30 Juz Groups containing all 240 Hizb Quarters (1, 1/4, 1/2, 3/4, 2...) */}
            <div className="pb-4">
              {hizbGroupsByJuz.map((group) => (
                <section key={`juz-group-${group.juz}`}>
                  <button
                    type="button"
                    onClick={() => onOpenReaderPage(group.startPage)}
                    className="flex w-full items-center justify-between border-y px-4 py-2 text-xs font-bold"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-muted)',
                    }}
                  >
                    <span>{t.quran.juzLabel(formatNum(group.juz))}</span>
                    <span className="tabular-nums">{formatNum(group.startPage)}</span>
                  </button>

                  {group.entries.map((entry) => {
                    const isSavedHere =
                      lastReadPosition.page === entry.page &&
                      lastReadPosition.surahNumber === entry.surahNumber;
                    const isAudioHere =
                      lastAudioSession?.page === entry.page &&
                      lastAudioSession?.surahNumber === entry.surahNumber;
                    const localizedSurah = formatSurahName(
                      entry.surahName,
                      entry.surahEnglishName,
                      locale
                    );

                    return (
                      <button
                        key={`hq-${entry.hizbQuarter}`}
                        type="button"
                        onClick={() => onOpenReaderPage(entry.page, entry.globalAyahNumber)}
                        className="flex min-h-[68px] w-full items-center justify-between gap-3 border-b px-4 py-2.5 text-start transition-colors"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: isSavedHere
                            ? 'var(--accent-soft)'
                            : 'var(--bg-surface)',
                        }}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <IslamicStarBadge
                            label={entry.badgeLabel}
                            active={entry.quarterIndex === 0}
                          />
                          <div className="min-w-0 flex-1">
                            <p
                              dir="rtl"
                              className="font-quran truncate text-right text-[17px]"
                              style={{ color: 'var(--text-primary)', lineHeight: 1.85 }}
                            >
                              {entry.hizbQuarter > 1 && (
                                <span
                                  style={{ color: 'var(--gold-ornament)' }}
                                  aria-hidden="true"
                                >
                                  ۞{' '}
                                </span>
                              )}
                              {entry.ayahSnippet}
                            </p>
                            <div
                              className="mt-0.5 truncate text-xs"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {t.quran.hub.hizbAyahMeta(
                                localizedSurah,
                                formatNum(entry.ayahNumber)
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {isSavedHere && (
                            <Bookmark
                              className="h-4 w-4 shrink-0 text-sky-500"
                              fill="currentColor"
                              aria-hidden="true"
                            />
                          )}
                          {isAudioHere && (
                            <PlaySquare
                              className="h-4 w-4 shrink-0"
                              style={{ color: 'var(--accent)' }}
                              aria-hidden="true"
                            />
                          )}
                          <span
                            className="tabular-nums min-w-[26px] text-end text-xs font-semibold"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {formatNum(entry.page)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </section>
              ))}
            </div>
          </div>
        )}

        {tab === 'bookmarks' && (
          <div className="mx-auto max-w-4xl pb-4">
            {bookmarks.length === 0 ? (
              <div className="p-4">
                <div
                  className="rounded-2xl border p-6 text-center"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <Bookmark
                    className="mx-auto mb-2.5 h-8 w-8 opacity-40"
                    style={{ color: 'var(--accent)' }}
                  />
                  <p className="text-sm font-bold">{t.quran.indexModal.emptyBookmarksTitle}</p>
                  <p
                    className="mt-1.5 text-xs leading-relaxed"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {t.quran.indexModal.emptyBookmarksDesc}
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenReaderPage(lastReadPosition.page || 1)}
                    className="smooth-press mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl px-4 text-xs font-bold"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-text)',
                    }}
                  >
                    <BookOpen className="h-4 w-4" />
                    <span>{t.quran.hub.continueSavedBtn}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div className="p-3 pb-2">
                  <div
                    className="grid grid-cols-2 gap-1 rounded-xl p-1"
                    style={{ backgroundColor: 'var(--bg-subtle)' }}
                  >
                    <button
                      type="button"
                      onClick={() => setBookmarkSort('mushaf')}
                      className="smooth-press min-h-[36px] truncate rounded-lg px-2 text-xs font-semibold"
                      style={{
                        backgroundColor:
                          bookmarkSort === 'mushaf' ? 'var(--bg-surface)' : 'transparent',
                        color:
                          bookmarkSort === 'mushaf' ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {t.quran.indexModal.sortByMushaf}
                    </button>
                    <button
                      type="button"
                      onClick={() => setBookmarkSort('recent')}
                      className="smooth-press min-h-[36px] truncate rounded-lg px-2 text-xs font-semibold"
                      style={{
                        backgroundColor:
                          bookmarkSort === 'recent' ? 'var(--bg-surface)' : 'transparent',
                        color:
                          bookmarkSort === 'recent' ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {t.quran.indexModal.sortByRecent}
                    </button>
                  </div>
                </div>

                {bookmarkSort === 'mushaf' ? (
                  <div>
                    {juzGroupedBookmarks.map((group) => (
                      <section key={`bm-juz-${group.juz}`}>
                        <div
                          className="flex items-center justify-between border-y px-4 py-2 text-xs font-bold"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          <span>{t.quran.juzLabel(formatNum(group.juz))}</span>
                          <span className="tabular-nums">{formatNum(group.juzStartPage)}</span>
                        </div>
                        <div
                          className="divide-y"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          {group.items.map(renderBookmarkRow)}
                        </div>
                      </section>
                    ))}
                  </div>
                ) : (
                  <div
                    className="divide-y border-y"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    {bookmarks.map(renderBookmarkRow)}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
