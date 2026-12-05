import type { EnrichedAyah, QuranDataset } from '../types/domain';
import { toWesternDigits } from './dateUtils';

// Arabic diacritics, Quranic pause marks, tatweel, and ornamental marks (excluding U+0670 superscript alef handled separately)
const DIACRITICS_REGEX = /[\u0610-\u061A\u064B-\u065F\u06D6-\u06ED\u0640]/g;

function normalizeBaseLetters(input: string): string {
  return input
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/[ئى]/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ءا/g, 'ا')
    .replace(/[^\u0621-\u063A\u0641-\u064A\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes Latin search queries (for English/Latin Surah & City searches)
 * so "Al-Kahf", "alkahf", "kahf", "Ya-Sin", "yaseen" normalize cleanly.
 */
export function normalizeLatinQuery(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s:]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes ordinary user search queries (modern standard Arabic orthography without tashkeel).
 */
export function normalizeArabicQuery(query: string): string {
  const stripped = query.replace(DIACRITICS_REGEX, '').replace(/\u0670/g, '');
  return normalizeBaseLetters(stripped);
}

/**
 * Produces a dual-orthography search index string for an Uthmani Ayah so both:
 * - words omitting dagger-alef in modern spelling (الرحمن، هذا، ذلك، الله) AND
 * - words writing full alef in modern spelling (العالمين، الصلاة، الزكاة، إبراهيم، كتاب، قرآن)
 * match seamlessly without requiring the user to type Uthmani symbols.
 */
export function buildUthmaniSearchIndexText(uthmaniText: string): string {
  const noMarks = uthmaniText.replace(DIACRITICS_REGEX, '');

  // Variant A: drop dagger alef (\u0670) -> matches الرحمن, هذا, ذلك, الله, لكن
  const variantDropDagger = normalizeBaseLetters(noMarks.replace(/\u0670/g, ''));

  // Variant B: expand Uthmani وٰ / يٰ / ٰ into standard ا -> matches العالمين, الصلاة, الزكاة, ابراهيم, كتاب
  const expandedUthmani = noMarks
    .replace(/[وي]\u0670/g, 'ا')
    .replace(/\u0670/g, 'ا');
  const variantExpandDagger = normalizeBaseLetters(expandedUthmani);

  if (variantDropDagger === variantExpandDagger) {
    return variantDropDagger;
  }
  return `${variantDropDagger} | ${variantExpandDagger}`;
}

export interface IndexedAyah {
  ayah: EnrichedAyah;
  searchTarget: string;
  latinSurahTarget: string;
}

export function buildQuranSearchIndex(dataset: QuranDataset): IndexedAyah[] {
  const index: IndexedAyah[] = [];
  for (const surah of dataset.surahs) {
    const latinSurah = normalizeLatinQuery(surah.englishName);
    const latinCompact = latinSurah.replace(/^al\s*/, '').replace(/\s+/g, '');
    const latinTarget = `${latinSurah} ${latinCompact}`;

    for (const ayah of surah.ayahs) {
      const enriched: EnrichedAyah = {
        ...ayah,
        surahNumber: surah.number,
        surahName: surah.name,
        surahEnglishName: surah.englishName,
        revelationType: surah.revelationType,
      };
      index.push({
        ayah: enriched,
        searchTarget: buildUthmaniSearchIndexText(ayah.text),
        latinSurahTarget: latinTarget,
      });
    }
  }
  return index;
}

export interface QuranSearchResult {
  ayah: EnrichedAyah;
  matchedQuery: string;
}

export function searchQuranIndex(
  index: IndexedAyah[],
  rawQuery: string,
  limit = 60
): QuranSearchResult[] {
  const trimmed = toWesternDigits(rawQuery).trim();
  if (trimmed.length < 2) return [];

  // 1. Direct Surah:Ayah reference (e.g. "2:255" or "18:10")
  const refMatch = trimmed.match(/^(\d{1,3})\s*:\s*(\d{1,3})$/);
  if (refMatch) {
    const sNum = Number(refMatch[1]);
    const aNum = Number(refMatch[2]);
    const found = index.find(
      (entry) => entry.ayah.surahNumber === sNum && entry.ayah.nInSurah === aNum
    );
    return found ? [{ ayah: found.ayah, matchedQuery: `${sNum}:${aNum}` }] : [];
  }

  // 2. Arabic Uthmani dual-orthography search
  const normalizedAr = normalizeArabicQuery(trimmed);
  if (normalizedAr.length >= 2) {
    const results: QuranSearchResult[] = [];
    for (let i = 0; i < index.length; i++) {
      const entry = index[i];
      if (entry.searchTarget.includes(normalizedAr)) {
        results.push({
          ayah: entry.ayah,
          matchedQuery: normalizedAr,
        });
        if (results.length >= limit) break;
      }
    }
    return results;
  }

  // 3. Latin / English Surah name search (e.g. "Kahf", "Al-Mulk", "Baqara")
  const normalizedLat = normalizeLatinQuery(trimmed).replace(/^surah\s+/, '');
  if (normalizedLat.length >= 2) {
    const compactLat = normalizedLat.replace(/^al\s*/, '').replace(/\s+/g, '');
    const results: QuranSearchResult[] = [];
    for (let i = 0; i < index.length; i++) {
      const entry = index[i];
      if (
        entry.latinSurahTarget.includes(normalizedLat) ||
        (compactLat.length >= 3 && entry.latinSurahTarget.includes(compactLat))
      ) {
        results.push({
          ayah: entry.ayah,
          matchedQuery: normalizedLat,
        });
        if (results.length >= limit) break;
      }
    }
    return results;
  }

  return [];
}

/**
 * Strips leading Basmalah from Ayah 1 of Surahs 2..114 (except Surah 9 At-Tawbah which has none,
 * and Surah 1 Al-Fatihah where Basmalah IS Ayah 1) so Mushaf view renders Basmalah cleanly as a centered header.
 */
const UTHMANI_BASMALAH_PREFIXES = [
  'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ',
  'بِّسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ',
];

export function stripLeadingBasmalah(
  surahNumber: number,
  ayahNumberInSurah: number,
  text: string
): string {
  if (surahNumber === 1 || surahNumber === 9 || ayahNumberInSurah !== 1) {
    return text;
  }
  for (const prefix of UTHMANI_BASMALAH_PREFIXES) {
    if (text.startsWith(prefix)) {
      return text.slice(prefix.length).trim();
    }
  }
  return text;
}
