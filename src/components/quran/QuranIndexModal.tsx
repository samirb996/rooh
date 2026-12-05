import React, { useEffect, useMemo, useState } from 'react';
import { Bookmark, CheckCircle2, PlayCircle, Search, Trash2, X } from 'lucide-react';
import type { KhatmahPlan, QuranBookmark, QuranSurah, ReadingPosition } from '../../types/domain';
import type { JuzStartEntry } from '../../hooks/useQuranData';
import { useAppSettings } from '../../hooks/useAppSettings';
import { formatSurahName } from '../../i18n';
import { normalizeArabicQuery, normalizeLatinQuery } from '../../lib/arabicSearch';
import { resolveJuzForPage } from '../../lib/prayerTracker';
import { computeKhatmahMetrics } from '../../lib/khatmahLogic';
import { formatLocalDateKey, toWesternDigits } from '../../lib/dateUtils';
import type { SavedLastAudioSession } from '../../lib/devicePreferences';

export type IndexTab = 'surahs' | 'juz' | 'bookmarks' | 'pages';

interface QuranIndexModalProps {
  isOpen: boolean;
  initialTab?: IndexTab;
  currentPage: number;
  surahs: QuranSurah[];
  juzStarts: JuzStartEntry[];
  bookmarks: QuranBookmark[];
  khatmah?: KhatmahPlan;
  lastReadPosition?: ReadingPosition;
  lastAudioSession?: SavedLastAudioSession | null;
  onClose: () => void;
  onOpenSearch?: () => void;
  onOpenKhatmah?: () => void;
  onNavigateToPage: (page: number, highlightAyahGlobal?: number) => void;
  onResumeAudio?: (session: SavedLastAudioSession) => void;
  onDeleteBookmark: (id: string) => void;
}

export const QuranIndexModal: React.FC<QuranIndexModalProps> = ({
  isOpen,
  initialTab = 'surahs',
  currentPage,
  surahs,
  juzStarts,
  bookmarks,
  khatmah,
  lastReadPosition,
  lastAudioSession,
  onClose,
  onOpenSearch,
  onOpenKhatmah,
  onNavigateToPage,
  onResumeAudio,
  onDeleteBookmark,
}) => {
  const { locale, t, formatNum } = useAppSettings();
  const [tab, setTab] = useState<IndexTab>(initialTab);
  const [surahQuery, setSurahQuery] = useState('');
  const [pageInput, setPageInput] = useState(String(currentPage));
  const [hasPageError, setHasPageError] = useState(false);
  const [bookmarkSort, setBookmarkSort] = useState<'mushaf' | 'recent'>('mushaf');

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      setPageInput(String(currentPage));
    }
  }, [isOpen, initialTab, currentPage]);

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

  // Interleave Juz divider headers cleanly into the unfiltered Surah list (matching authentic Mushaf index flow)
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

  // Group bookmarks cleanly by Juz when sorted in Mushaf order
  const juzGroupedBookmarks = useMemo(() => {
    const sorted = [...bookmarks].sort((a, b) => a.globalAyahNumber - b.globalAyahNumber);
    const groups: Array<{
      juz: number;
      juzStartPage: number;
      items: QuranBookmark[];
    }> = [];

    for (const bm of sorted) {
      const juz = resolveJuzForPage(bm.page, juzStarts);
      const juzStartEntry = juzStarts.find((j) => j.juz === juz);
      const juzStartPage = juzStartEntry?.page ?? bm.page;
      const lastGroup = groups[groups.length - 1];
      if (lastGroup && lastGroup.juz === juz) {
        lastGroup.items.push(bm);
      } else {
        groups.push({ juz, juzStartPage, items: [bm] });
      }
    }
    return groups;
  }, [bookmarks, juzStarts]);

  const khatmahPct = useMemo(() => {
    if (!khatmah) return 0;
    return computeKhatmahMetrics(khatmah, formatLocalDateKey(new Date())).progressPercent;
  }, [khatmah]);

  const lastReadSurahObj = useMemo(() => {
    const num = lastReadPosition?.surahNumber ?? 1;
    return surahs.find((s) => s.number === num) ?? surahs[0];
  }, [surahs, lastReadPosition]);

  if (!isOpen) return null;

  const handleJumpPage = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(toWesternDigits(pageInput).trim());
    if (!Number.isInteger(num) || num < 1 || num > 604) {
      setHasPageError(true);
      return;
    }
    setHasPageError(false);
    onNavigateToPage(num);
    onClose();
  };

  const quickMilestones = [
    { label: t.quran.indexModal.milestones.fatihah, page: 1 },
    { label: t.quran.indexModal.milestones.kursi, page: 42 },
    { label: t.quran.indexModal.milestones.baqarahEnd, page: 49 },
    { label: t.quran.indexModal.milestones.kahf, page: 293 },
    { label: t.quran.indexModal.milestones.yaseen, page: 440 },
    { label: t.quran.indexModal.milestones.mulk, page: 562 },
  ];

  const qr = t.quran.indexModal.quickResume;
  const lastReadSurahLabel = lastReadSurahObj
    ? formatSurahName(lastReadSurahObj.name, lastReadSurahObj.englishName, locale)
    : t.quran.indexModal.milestones.fatihah;
  const lastReadRef = `${formatNum(lastReadPosition?.surahNumber ?? 1)}:${formatNum(lastReadPosition?.ayahNumber ?? 1)}`;

  const lastAudioLabel = lastAudioSession
    ? formatSurahName(lastAudioSession.surahName, lastAudioSession.surahEnglishName, locale)
    : lastReadSurahLabel;
  const lastAudioRef = lastAudioSession
    ? `${formatNum(lastAudioSession.surahNumber)}:${formatNum(lastAudioSession.ayahNumber)}`
    : qr.noAudioSub;

  const renderBookmarkRow = (bm: QuranBookmark) => {
    const localizedBmSurah = formatSurahName(bm.surahName, bm.surahEnglishName, locale);
    return (
      <div
        key={bm.id}
        className="flex items-center justify-between gap-2 px-3.5 py-3"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <button
          type="button"
          onClick={() => {
            onNavigateToPage(bm.page, bm.globalAyahNumber);
            onClose();
          }}
          className="flex min-w-0 flex-1 items-start justify-between gap-3 text-start"
        >
          <div className="min-w-0 flex-1">
            <p
              dir="rtl"
              className="font-quran line-clamp-2 text-right text-[18px]"
              style={{ color: 'var(--text-primary)', lineHeight: 1.95 }}
            >
              {!bm.ayahSnippet.trimStart().startsWith('۞') && (
                <span style={{ color: 'var(--gold-ornament)' }} aria-hidden="true">
                  ۞{' '}
                </span>
              )}
              {bm.ayahSnippet}
            </p>
            <div
              className="mt-1 flex flex-wrap items-center gap-1.5 text-xs"
              style={{ color: 'var(--text-muted)' }}
            >
              <span>{localizedBmSurah}</span>
              <span aria-hidden="true">·</span>
              <span>{t.quran.ayahLabel(formatNum(bm.ayahNumber))}</span>
              {bm.note && (
                <>
                  <span aria-hidden="true">·</span>
                  <span style={{ color: 'var(--accent)' }}>{bm.note}</span>
                </>
              )}
            </div>
          </div>

          <span
            className="tabular-nums mt-1 shrink-0 text-xs font-semibold"
            style={{ color: 'var(--text-muted)' }}
          >
            {formatNum(bm.page)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onDeleteBookmark(bm.id)}
          aria-label={t.quran.indexModal.deleteBookmarkAria(localizedBmSurah, bm.ayahNumber)}
          className="smooth-press flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl"
          style={{ color: 'var(--danger)' }}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.quran.indexModal.dialogAria}
      className="absolute inset-0 z-40 flex flex-col"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Clean Header with Search Shortcut */}
      <div
        className="flex h-14 shrink-0 items-center justify-between border-b px-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <h2 className="truncate text-base font-bold">{t.quran.indexModal.title}</h2>

        <div className="flex shrink-0 items-center gap-1">
          {onOpenSearch && (
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label={t.quran.indexModal.searchShortcutAria}
              className="smooth-press flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Search className="h-[18px] w-[18px]" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t.quran.indexModal.closeAria}
            className="smooth-press flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
            style={{ color: 'var(--text-secondary)' }}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Underline-Accented Clean Index Tabs (Surah | Juz | Favorites | Pages) */}
      <div
        className="grid shrink-0 grid-cols-4 border-b px-2"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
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
            { id: 'pages', label: t.quran.indexModal.tabs.pages },
          ] as const
        ).map((tabItem) => {
          const active = tab === tabItem.id;
          return (
            <button
              key={tabItem.id}
              type="button"
              onClick={() => setTab(tabItem.id)}
              className="smooth-press relative flex min-h-[46px] items-center justify-center px-1 text-xs font-bold whitespace-nowrap"
              style={{
                color: active ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              <span className="truncate">{tabItem.label}</span>
              {active && (
                <span
                  className="absolute inset-x-3 bottom-0 h-[2.5px] rounded-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Body */}
      <div className="app-scroll flex-1 p-3">
        {tab === 'surahs' && (
          <div className="mx-auto max-w-4xl space-y-2.5">
            {/* 3 Quick-Resume Action Cards (Khatmah | Last Read | Last Audio) */}
            <div className="grid grid-cols-3 gap-2">
              {onOpenKhatmah && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenKhatmah();
                  }}
                  className="smooth-press flex min-h-[82px] flex-col justify-between rounded-2xl border p-2.5 text-start"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    borderColor: 'var(--accent)',
                  }}
                >
                  <div>
                    <div
                      className="truncate text-xs font-bold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {qr.khatmahTitle}
                    </div>
                    <div
                      className="mt-0.5 truncate text-[10.5px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {khatmahPct > 0
                        ? qr.khatmahActiveSub(formatNum(khatmahPct))
                        : qr.khatmahStartSub}
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between">
                    <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                    <span
                      className="tabular-nums text-[10px] font-bold"
                      style={{ color: 'var(--accent)' }}
                    >
                      {formatNum(khatmahPct)}%
                    </span>
                  </div>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onNavigateToPage(lastReadPosition?.page ?? currentPage);
                  onClose();
                }}
                className="smooth-press flex min-h-[82px] flex-col justify-between rounded-2xl border p-2.5 text-start"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div>
                  <div
                    className="truncate text-xs font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {lastReadSurahLabel}
                  </div>
                  <div
                    className="tabular-nums mt-0.5 truncate text-[10.5px]"
                    style={{ color: 'var(--text-secondary)' }}
                    dir="ltr"
                  >
                    {lastReadRef}
                  </div>
                </div>
                <div className="mt-2 flex items-center justify-between gap-1">
                  <span className="truncate text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {qr.lastReadTitle}
                  </span>
                  <Bookmark className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (lastAudioSession && onResumeAudio) {
                    onResumeAudio(lastAudioSession);
                  } else {
                    onNavigateToPage(lastReadPosition?.page ?? currentPage);
                  }
                  onClose();
                }}
                className="smooth-press flex min-h-[82px] flex-col justify-between rounded-2xl border p-2.5 text-start"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div>
                  <div
                    className="truncate text-xs font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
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
                  <PlayCircle
                    className="h-3.5 w-3.5 shrink-0"
                    style={{ color: 'var(--gold-ornament)' }}
                  />
                </div>
              </button>
            </div>

            <div>
              <label htmlFor="surah-filter-input" className="sr-only">
                {t.quran.indexModal.surahFilterSr}
              </label>
              <input
                id="surah-filter-input"
                type="search"
                value={surahQuery}
                onChange={(e) => setSurahQuery(e.target.value)}
                placeholder={t.quran.indexModal.surahFilterPlaceholder}
                className="w-full rounded-xl border px-3.5 py-2.5 text-base"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            <div
              className="overflow-hidden rounded-2xl border"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {surahsWithJuzHeaders.map(({ surah, precedingJuzs }) => {
                const revKey = surah.revelationType === 'Medinan' ? 'Medinan' : 'Meccan';
                const isLastReadSurah = lastReadPosition?.surahNumber === surah.number;
                const isLastAudioSurah = lastAudioSession?.surahNumber === surah.number;

                return (
                  <React.Fragment key={surah.number}>
                    {precedingJuzs.map((jz) => (
                      <button
                        key={`juz-div-${jz.juz}`}
                        type="button"
                        onClick={() => {
                          onNavigateToPage(jz.page);
                          onClose();
                        }}
                        className="flex w-full items-center justify-between border-b px-4 py-2 text-xs font-bold"
                        style={{
                          backgroundColor: 'var(--bg-subtle)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <span>{t.quran.juzLabel(formatNum(jz.juz))}</span>
                        <span className="tabular-nums">{formatNum(jz.page)}</span>
                      </button>
                    ))}

                    <button
                      type="button"
                      onClick={() => {
                        onNavigateToPage(surah.startPage);
                        onClose();
                      }}
                      className="flex min-h-[56px] w-full items-center justify-between gap-2 border-b px-4 py-2.5 text-start transition-colors last:border-b-0"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: isLastReadSurah ? 'var(--accent-soft)' : 'transparent',
                      }}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className="tabular-nums flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            color: 'var(--accent)',
                          }}
                        >
                          {formatNum(surah.number)}
                        </span>
                        <div className="min-w-0">
                          <div
                            className="truncate text-sm font-semibold"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {locale === 'ar'
                              ? surah.name
                              : `${surah.englishName} · ${surah.name}`}
                          </div>
                          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                            {t.quran.revelation[revKey]} ·{' '}
                            {t.quran.indexModal.ayahCountLabel(formatNum(surah.ayahCount))}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        {isLastReadSurah && (
                          <Bookmark
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: 'var(--accent)' }}
                            aria-hidden="true"
                          />
                        )}
                        {isLastAudioSurah && (
                          <PlayCircle
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: 'var(--gold-ornament)' }}
                            aria-hidden="true"
                          />
                        )}
                        <span
                          className="tabular-nums text-xs font-medium"
                          style={{ color: 'var(--text-secondary)' }}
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
          <div
            className="mx-auto max-w-4xl divide-y rounded-2xl border"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {juzStarts.map((entry) => (
              <button
                key={entry.juz}
                type="button"
                onClick={() => {
                  onNavigateToPage(entry.page);
                  onClose();
                }}
                className="flex min-h-[56px] w-full items-center justify-between gap-2 px-4 py-2.5 text-start"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div>
                  <div className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {t.quran.juzLabel(formatNum(entry.juz))}
                  </div>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {t.quran.indexModal.juzStartsAt(
                      formatSurahName(entry.surahName, entry.surahEnglishName, locale),
                      formatNum(entry.ayahNumber)
                    )}
                  </div>
                </div>
                <span
                  className="tabular-nums shrink-0 text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {formatNum(entry.page)}
                </span>
              </button>
            ))}
          </div>
        )}

        {tab === 'bookmarks' && (
          <div className="mx-auto max-w-4xl space-y-3">
            {bookmarks.length === 0 ? (
              <div
                className="rounded-2xl border p-6 text-center"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <p className="text-sm font-semibold">{t.quran.indexModal.emptyBookmarksTitle}</p>
                <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {t.quran.indexModal.emptyBookmarksDesc}
                </p>
              </div>
            ) : (
              <>
                {/* Sort Control: Juz & Mushaf Order vs Recently Saved */}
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
                      color: bookmarkSort === 'mushaf' ? 'var(--accent)' : 'var(--text-secondary)',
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
                      color: bookmarkSort === 'recent' ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    {t.quran.indexModal.sortByRecent}
                  </button>
                </div>

                {bookmarkSort === 'mushaf' ? (
                  <div className="space-y-3">
                    {juzGroupedBookmarks.map((group) => (
                      <section
                        key={group.juz}
                        className="overflow-hidden rounded-2xl border"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <div
                          className="flex items-center justify-between border-b px-4 py-2 text-xs font-bold"
                          style={{
                            backgroundColor: 'var(--bg-subtle)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <span>{t.quran.juzLabel(formatNum(group.juz))}</span>
                          <span className="tabular-nums">{formatNum(group.juzStartPage)}</span>
                        </div>

                        <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                          {group.items.map(renderBookmarkRow)}
                        </div>
                      </section>
                    ))}
                  </div>
                ) : (
                  <div
                    className="divide-y overflow-hidden rounded-2xl border"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    {bookmarks.map(renderBookmarkRow)}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {tab === 'pages' && (
          <div className="mx-auto max-w-4xl space-y-4">
            <form
              onSubmit={handleJumpPage}
              className="rounded-2xl border p-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <label
                htmlFor="direct-page-input"
                className="block text-sm font-semibold"
                style={{ color: 'var(--text-primary)' }}
              >
                {t.quran.indexModal.directPageLabel}
              </label>
              <div className="mt-2.5 flex gap-2">
                <input
                  id="direct-page-input"
                  type="number"
                  min={1}
                  max={604}
                  inputMode="numeric"
                  value={pageInput}
                  onChange={(e) => {
                    setPageInput(e.target.value);
                    setHasPageError(false);
                  }}
                  className="tabular-nums flex-1 rounded-xl border px-3.5 py-2.5 text-base"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="submit"
                  className="smooth-press min-h-[44px] whitespace-nowrap rounded-xl px-5 text-sm font-semibold"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-text)',
                  }}
                >
                  {t.common.go}
                </button>
              </div>
              {hasPageError && (
                <p className="mt-2 text-xs font-medium" style={{ color: 'var(--danger)' }}>
                  {t.quran.indexModal.invalidPageError}
                </p>
              )}
            </form>

            {/* Quick Milestone Pages */}
            <div
              className="rounded-2xl border p-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <h3
                className="mb-2.5 text-xs font-semibold"
                style={{ color: 'var(--text-secondary)' }}
              >
                {t.quran.indexModal.quickMilestonesTitle}
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {quickMilestones.map((m) => (
                  <button
                    key={m.page}
                    type="button"
                    onClick={() => {
                      onNavigateToPage(m.page);
                      onClose();
                    }}
                    className="smooth-press flex min-h-[44px] items-center justify-between gap-1 rounded-xl border px-3 text-xs font-medium"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <span className="truncate">{m.label}</span>
                    <span className="tabular-nums shrink-0" style={{ color: 'var(--text-muted)' }}>
                      {formatNum(m.page)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
