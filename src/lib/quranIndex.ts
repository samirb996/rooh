import type { EnrichedAyah, QuranBookmark, QuranSurah } from '../types/domain';
import type { JuzStartEntry } from '../hooks/useQuranData';
import { stripLeadingBasmalah } from './arabicSearch';
import { resolveJuzForPage } from './prayerTracker';

export interface HizbQuarterEntry {
  hizbQuarter: number;
  hizb: number;
  quarterIndex: 0 | 1 | 2 | 3;
  badgeLabel: string;
  juz: number;
  page: number;
  surahNumber: number;
  surahName: string;
  surahEnglishName: string;
  ayahNumber: number;
  globalAyahNumber: number;
  ayahSnippet: string;
}

export interface JuzHizbGroup {
  juz: number;
  startPage: number;
  entries: HizbQuarterEntry[];
}

export interface JuzBookmarkGroup {
  juz: number;
  juzStartPage: number;
  items: QuranBookmark[];
}

export interface BalancedMushafMetrics {
  fontSizePx: number;
  lineHeight: number;
  isCenteredOpeningPage: boolean;
  totalChars: number;
}

/**
 * Formats the Hizb / Rub' el-Hizb emblem label matching standard Mushaf convention:
 * - Start of each Hizb (quarterIndex 0): "1", "2", "3", ... "60"
 * - Subsequent quarters within the Hizb: "1/4", "1/2", "3/4"
 * Always uses unified Western digits (0-9).
 */
export function formatHizbQuarterBadge(hizbQuarter: number): string {
  const safeQuarter = Math.max(1, Math.min(240, Math.floor(hizbQuarter)));
  const hizb = Math.ceil(safeQuarter / 4);
  const quarterIndex = ((safeQuarter - 1) % 4) as 0 | 1 | 2 | 3;
  if (quarterIndex === 0) return String(hizb);
  if (quarterIndex === 1) return '1/4';
  if (quarterIndex === 2) return '1/2';
  return '3/4';
}

/**
 * Extracts all 240 Hizb quarters (Rub' el-Hizb) from the Quran dataset in canonical order,
 * recording the opening ayah snippet, Surah, Juz, and Mushaf page for each quarter.
 */
export function buildHizbQuarterEntries(surahs: QuranSurah[]): HizbQuarterEntry[] {
  const seen = new Set<number>();
  const entries: HizbQuarterEntry[] = [];

  for (const surah of surahs) {
    for (const ayah of surah.ayahs) {
      if (seen.has(ayah.hizbQuarter)) continue;
      seen.add(ayah.hizbQuarter);

      const hizb = Math.ceil(ayah.hizbQuarter / 4);
      const quarterIndex = ((ayah.hizbQuarter - 1) % 4) as 0 | 1 | 2 | 3;
      const cleanText = stripLeadingBasmalah(surah.number, ayah.nInSurah, ayah.text).trim();

      entries.push({
        hizbQuarter: ayah.hizbQuarter,
        hizb,
        quarterIndex,
        badgeLabel: formatHizbQuarterBadge(ayah.hizbQuarter),
        juz: ayah.juz,
        page: ayah.page,
        surahNumber: surah.number,
        surahName: surah.name,
        surahEnglishName: surah.englishName,
        ayahNumber: ayah.nInSurah,
        globalAyahNumber: ayah.n,
        ayahSnippet: cleanText.slice(0, 120),
      });
    }
  }

  return entries.sort((a, b) => a.hizbQuarter - b.hizbQuarter);
}

/**
 * Groups the 240 Hizb quarters cleanly under their 30 Juz headers.
 */
export function groupHizbQuartersByJuz(
  entries: HizbQuarterEntry[],
  juzStarts: JuzStartEntry[]
): JuzHizbGroup[] {
  const juzPageMap = new Map<number, number>();
  for (const j of juzStarts) {
    juzPageMap.set(j.juz, j.page);
  }

  const groups: JuzHizbGroup[] = [];
  for (const entry of entries) {
    const last = groups[groups.length - 1];
    if (last && last.juz === entry.juz) {
      last.entries.push(entry);
    } else {
      groups.push({
        juz: entry.juz,
        startPage: juzPageMap.get(entry.juz) ?? entry.page,
        entries: [entry],
      });
    }
  }
  return groups;
}

/**
 * Groups bookmarks under Juz headers in canonical Mushaf order.
 */
export function groupBookmarksByJuz(
  bookmarks: QuranBookmark[],
  juzStarts: JuzStartEntry[]
): JuzBookmarkGroup[] {
  const sorted = [...bookmarks].sort((a, b) => a.globalAyahNumber - b.globalAyahNumber);
  const groups: JuzBookmarkGroup[] = [];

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
}

/**
 * Computes balanced typographic metrics for a Mushaf page so opening pages (1-2) feel
 * centered and ceremonial, while standard 15-line pages balance evenly across portrait
 * and landscape screens while honoring the reader's preferred font size.
 */
export function computeBalancedMushafMetrics(
  page: number,
  ayahs: EnrichedAyah[],
  baseFontSize: number,
  isLandscape: boolean
): BalancedMushafMetrics {
  const clampedBase = Math.max(18, Math.min(44, Math.round(baseFontSize)));
  const totalChars = ayahs.reduce((sum, a) => sum + a.text.length, 0);
  const isCenteredOpeningPage = page === 1 || page === 2;

  if (isCenteredOpeningPage) {
    return {
      fontSizePx: Math.min(44, clampedBase + (isLandscape ? 2 : 3)),
      lineHeight: isLandscape ? 2.15 : 2.4,
      isCenteredOpeningPage: true,
      totalChars,
    };
  }

  if (isLandscape) {
    return {
      fontSizePx: Math.min(44, clampedBase + 2),
      lineHeight: 2.0,
      isCenteredOpeningPage: false,
      totalChars,
    };
  }

  // Standard portrait pages: gently adapt font size & line-height to page density
  // so 15-line Mushaf pages frame cleanly inside one mobile viewport at default zoom
  // while still honoring user font-size adjustments upward or downward.
  if (totalChars > 1050) {
    return {
      fontSizePx: Math.max(18, clampedBase - 5),
      lineHeight: 1.9,
      isCenteredOpeningPage: false,
      totalChars,
    };
  }
  if (totalChars > 820) {
    return {
      fontSizePx: Math.max(18, clampedBase - 4),
      lineHeight: 1.96,
      isCenteredOpeningPage: false,
      totalChars,
    };
  }
  if (totalChars >= 560) {
    return {
      fontSizePx: Math.max(18, clampedBase - 2),
      lineHeight: 2.06,
      isCenteredOpeningPage: false,
      totalChars,
    };
  }

  return {
    fontSizePx: clampedBase,
    lineHeight: 2.22,
    isCenteredOpeningPage: false,
    totalChars,
  };
}
