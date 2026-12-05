import type { DayBoundaryMode } from '../types/domain';
import type { LocaleCode } from '../i18n/types';

/**
 * Formats a local Date into canonical YYYY-MM-DD using device local timezone.
 * Never uses toISOString() directly so UTC offset never shifts the user's local day!
 */
export function formatLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Computes the effective local day key (YYYY-MM-DD) honoring user's day boundary preference:
 * - 'midnight': standard local midnight 00:00
 * - 'fajr': day rolls over at local Fajr time (if current time is before today's Fajr, belongs to previous date)
 */
export function getEffectiveDayKey(
  now: Date = new Date(),
  boundary: DayBoundaryMode = 'midnight',
  todayFajrTime?: Date | null
): string {
  if (boundary === 'fajr' && todayFajrTime instanceof Date && !Number.isNaN(todayFajrTime.getTime())) {
    if (now.getTime() < todayFajrTime.getTime()) {
      const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12, 0, 0);
      return formatLocalDateKey(yesterday);
    }
  }
  return formatLocalDateKey(now);
}

/**
 * Normalizes any Eastern Arabic-Indic (٠-٩), Extended Arabic-Indic (۰-۹),
 * Arabic percent (٪), or Arabic decimal separator (٫) into standard Western digits (0-9).
 */
export function toWesternDigits(value: number | string): string {
  return String(value)
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/\u066A/g, '%')
    .replace(/\u066B/g, '.');
}

/**
 * Formats Hijri date using Umm al-Qura calendar built into standard Intl API (100% offline),
 * localized cleanly for the active UI locale while strictly enforcing Western (0-9) numerals.
 */
export function formatHijriDate(
  date: Date = new Date(),
  timeZone?: string,
  locale: LocaleCode = 'ar'
): string {
  const hijriTag =
    locale === 'ar'
      ? 'ar-SA-u-ca-islamic-umalqura-nu-latn'
      : `${locale}-u-ca-islamic-umalqura-nu-latn`;
  try {
    const formatted = new Intl.DateTimeFormat(hijriTag, {
      timeZone: timeZone || undefined,
      numberingSystem: 'latn',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
    return toWesternDigits(formatted);
  } catch {
    const fallback = new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US', {
      numberingSystem: 'latn',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
    return toWesternDigits(fallback);
  }
}

export function formatGregorianDate(
  date: Date = new Date(),
  timeZone?: string,
  locale: LocaleCode = 'ar'
): string {
  const bcp47 = locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US';
  try {
    const formatted = new Intl.DateTimeFormat(bcp47, {
      timeZone: timeZone || undefined,
      numberingSystem: 'latn',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
    return toWesternDigits(formatted);
  } catch {
    const fallback = new Intl.DateTimeFormat(bcp47, {
      numberingSystem: 'latn',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
    return toWesternDigits(fallback);
  }
}

/** Backward-compatible alias */
export const formatGregorianDateAr = (date?: Date, timeZone?: string) =>
  formatGregorianDate(date, timeZone, 'ar');

/**
 * Unified digit formatter — strictly returns Western numerals (0-9) across all languages.
 */
export function toArabicIndicDigits(value: number | string): string {
  return toWesternDigits(value);
}

/**
 * Calculates days elapsed between two YYYY-MM-DD strings accurately without DST drift.
 */
export function diffDaysBetweenKeys(startKey: string, endKey: string): number {
  const [sy, sm, sd] = startKey.split('-').map(Number);
  const [ey, em, ed] = endKey.split('-').map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) return 0;
  const startUtc = Date.UTC(sy, sm - 1, sd);
  const endUtc = Date.UTC(ey, em - 1, ed);
  return Math.floor((endUtc - startUtc) / 86_400_000);
}
