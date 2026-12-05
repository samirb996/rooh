import type { PrayerCalendarMode } from '../types/domain';
import type { LocaleCode } from '../i18n/types';
import { formatLocalDateKey, toWesternDigits } from './dateUtils';

export interface CivilDateParts {
  gYear: number;
  gMonth: number; // 1..12
  gDay: number; // 1..31
}

export interface HijriDateParts {
  hYear: number;
  hMonth: number; // 1..12
  hDay: number; // 1..30
}

export interface IslamicHolidayDef {
  id: string;
  hMonth: number; // 1..12
  hDay: number; // 1..30
  durationDays?: number;
  isMajorEid?: boolean;
}

export interface ResolvedIslamicHoliday {
  id: string;
  hYear: number;
  hMonth: number;
  hDay: number;
  durationDays: number;
  isMajorEid: boolean;
  date: Date;
  dateKey: string;
  daysFromToday: number;
}

export interface CalendarDayCell {
  date: Date;
  dateKey: string;
  weekdayIndex: number; // 0 = Sunday .. 6 = Saturday
  gYear: number;
  gMonth: number;
  gDay: number;
  hYear: number;
  hMonth: number;
  hDay: number;
  primaryDay: number;
  secondaryDay: number;
  holidays: IslamicHolidayDef[];
  isWhiteDay: boolean;
}

export interface CalendarMonthSheet {
  mode: PrayerCalendarMode;
  anchorYear: number; // hYear when mode === 'hijri', gYear when mode === 'gregorian'
  anchorMonth: number; // 1..12
  primaryTitle: string;
  secondarySubtitle: string;
  leadingEmptyCells: number; // 0..6 before day 1 (Sunday = 0)
  days: CalendarDayCell[];
}

export interface QuickMonthOption {
  key: string;
  year: number;
  month: number;
  label: string;
  firstDayDate: Date;
}

export const HIJRI_MONTHS_AR: readonly string[] = [
  'محرم',
  'صفر',
  'ربيع الأول',
  'ربيع الثاني',
  'جمادى الأولى',
  'جمادى الثاني',
  'رجب',
  'شعبان',
  'رمضان',
  'شوال',
  'ذو القعدة',
  'ذو الحجة',
] as const;

export const HIJRI_MONTHS_EN: readonly string[] = [
  'Muharram',
  'Safar',
  'Rabi al-Awwal',
  'Rabi al-Thani',
  'Jumada al-Ula',
  'Jumada al-Thani',
  'Rajab',
  'Shaban',
  'Ramadan',
  'Shawwal',
  'Dhu al-Qidah',
  'Dhu al-Hijjah',
] as const;

export const GREGORIAN_MONTHS_AR: readonly string[] = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
] as const;

export const GREGORIAN_MONTHS_EN: readonly string[] = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export const WEEKDAYS_SHORT_AR: readonly string[] = [
  'الأحد',
  'الاثنين',
  'الثلاثاء',
  'الأربعاء',
  'الخميس',
  'الجمعة',
  'السبت',
] as const;

export const WEEKDAYS_SHORT_EN: readonly string[] = [
  'Sun',
  'Mon',
  'Tue',
  'Wed',
  'Thu',
  'Fri',
  'Sat',
] as const;

/**
 * Canonical Islamic Holidays & Blessed Occasions across the Hijri year (1..12).
 */
export const ISLAMIC_HOLIDAY_DEFS: readonly IslamicHolidayDef[] = [
  { id: 'islamic_new_year', hMonth: 1, hDay: 1 },
  { id: 'tasua', hMonth: 1, hDay: 9 },
  { id: 'ashura', hMonth: 1, hDay: 10 },
  { id: 'isra_miraj', hMonth: 7, hDay: 27 },
  { id: 'mid_shaban', hMonth: 8, hDay: 15 },
  { id: 'ramadan_start', hMonth: 9, hDay: 1 },
  { id: 'laylat_al_qadr', hMonth: 9, hDay: 27 },
  { id: 'eid_al_fitr', hMonth: 10, hDay: 1, durationDays: 3, isMajorEid: true },
  { id: 'dhul_hijjah_ten', hMonth: 12, hDay: 1 },
  { id: 'day_of_tarwiyah', hMonth: 12, hDay: 8 },
  { id: 'day_of_arafah', hMonth: 12, hDay: 9 },
  { id: 'eid_al_adha', hMonth: 12, hDay: 10, durationDays: 4, isMajorEid: true },
] as const;

const ummAlQuraUtcFormatter = (() => {
  try {
    return new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      timeZone: 'UTC',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    });
  } catch {
    return new Intl.DateTimeFormat('en-u-ca-islamic-nu-latn', {
      timeZone: 'UTC',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    });
  }
})();

/**
 * Extracts the civil Gregorian Y/M/D in a target IANA timeZone (falling back to local Date fields).
 */
export function extractCivilPartsInTimeZone(instant: Date, timeZone?: string): CivilDateParts {
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(instant);
      const gYear = Number(parts.find((p) => p.type === 'year')?.value);
      const gMonth = Number(parts.find((p) => p.type === 'month')?.value);
      const gDay = Number(parts.find((p) => p.type === 'day')?.value);
      if (gYear && gMonth && gDay) {
        return { gYear, gMonth, gDay };
      }
    } catch {
      // Fallback below
    }
  }
  return {
    gYear: instant.getFullYear(),
    gMonth: instant.getMonth() + 1,
    gDay: instant.getDate(),
  };
}

export function civilToLocalNoonDate(civil: CivilDateParts): Date {
  return new Date(civil.gYear, civil.gMonth - 1, civil.gDay, 12, 0, 0);
}

/**
 * Deterministic Umm al-Qura Hijri conversion from a Gregorian civil date (timezone-independent).
 */
export function civilToHijriParts(civil: CivilDateParts): HijriDateParts {
  const utcNoon = new Date(Date.UTC(civil.gYear, civil.gMonth - 1, civil.gDay, 12, 0, 0));
  const parts = ummAlQuraUtcFormatter.formatToParts(utcNoon);
  const rawYear = toWesternDigits(parts.find((p) => p.type === 'year')?.value ?? '1448').replace(
    /[^\d]/g,
    ''
  );
  const rawMonth = toWesternDigits(parts.find((p) => p.type === 'month')?.value ?? '1').replace(
    /[^\d]/g,
    ''
  );
  const rawDay = toWesternDigits(parts.find((p) => p.type === 'day')?.value ?? '1').replace(
    /[^\d]/g,
    ''
  );

  return {
    hYear: Number(rawYear) || 1448,
    hMonth: Math.min(12, Math.max(1, Number(rawMonth) || 1)),
    hDay: Math.min(30, Math.max(1, Number(rawDay) || 1)),
  };
}

function stepCivilByDays(civil: CivilDateParts, deltaDays: number): CivilDateParts {
  const utc = new Date(Date.UTC(civil.gYear, civil.gMonth - 1, civil.gDay + deltaDays, 12, 0, 0));
  return {
    gYear: utc.getUTCFullYear(),
    gMonth: utc.getUTCMonth() + 1,
    gDay: utc.getUTCDate(),
  };
}

function compareHijri(a: HijriDateParts, b: HijriDateParts): number {
  if (a.hYear !== b.hYear) return a.hYear - b.hYear;
  if (a.hMonth !== b.hMonth) return a.hMonth - b.hMonth;
  return a.hDay - b.hDay;
}

/**
 * Inverse Umm al-Qura lookup: resolves a Hijri `(hYear, hMonth, hDay)` to its exact Gregorian CivilDateParts.
 * Uses astronomical epoch approximation + exact Umm al-Qura refinement (converges in <= 4 steps).
 */
export function hijriToCivilParts(target: HijriDateParts): CivilDateParts {
  // 1 Muharram 1 AH = July 19, 622 Julian (~July 16, 622 proleptic Gregorian = UTC ms -42521587200000)
  const approxDaysSinceEpoch =
    (target.hYear - 1) * 354.36707 + (target.hMonth - 1) * 29.53059 + (target.hDay - 1);
  const approxMs = Date.UTC(622, 6, 19, 12, 0, 0) + Math.round(approxDaysSinceEpoch * 86_400_000);
  const approxUtc = new Date(approxMs);

  let cursor: CivilDateParts = {
    gYear: approxUtc.getUTCFullYear(),
    gMonth: approxUtc.getUTCMonth() + 1,
    gDay: approxUtc.getUTCDate(),
  };

  // Coarse jump + exact day-by-day convergence
  for (let iter = 0; iter < 16; iter++) {
    const curH = civilToHijriParts(cursor);
    const cmp = compareHijri(curH, target);
    if (cmp === 0) return cursor;

    const estDayDiff =
      (target.hYear - curH.hYear) * 354 +
      (target.hMonth - curH.hMonth) * 29 +
      (target.hDay - curH.hDay);
    const step = estDayDiff === 0 ? (cmp < 0 ? 1 : -1) : estDayDiff;
    cursor = stepCivilByDays(cursor, step);
  }

  return cursor;
}

export function getHijriMonthName(hMonth: number, locale: LocaleCode): string {
  const idx = Math.min(11, Math.max(0, hMonth - 1));
  return locale === 'ar' ? HIJRI_MONTHS_AR[idx] : HIJRI_MONTHS_EN[idx];
}

export function getGregorianMonthName(gMonth: number, locale: LocaleCode): string {
  const idx = Math.min(11, Math.max(0, gMonth - 1));
  return locale === 'ar' ? GREGORIAN_MONTHS_AR[idx] : GREGORIAN_MONTHS_EN[idx];
}

export function getHolidaysOnHijriDay(hMonth: number, hDay: number): IslamicHolidayDef[] {
  return ISLAMIC_HOLIDAY_DEFS.filter((def) => {
    if (def.hMonth !== hMonth) return false;
    const span = def.durationDays ?? 1;
    return hDay >= def.hDay && hDay < def.hDay + span;
  });
}

function buildDayCell(civil: CivilDateParts, mode: PrayerCalendarMode): CalendarDayCell {
  const localNoon = civilToLocalNoonDate(civil);
  const hijri = civilToHijriParts(civil);
  const holidays = getHolidaysOnHijriDay(hijri.hMonth, hijri.hDay);
  // White days (الأيام البيض): 13, 14, 15 of every Hijri month (except 13 Dhu al-Hijjah which is Tashriq)
  const isWhiteDay =
    (hijri.hDay === 13 && hijri.hMonth !== 12) || hijri.hDay === 14 || hijri.hDay === 15;

  return {
    date: localNoon,
    dateKey: formatLocalDateKey(localNoon),
    weekdayIndex: localNoon.getDay(),
    gYear: civil.gYear,
    gMonth: civil.gMonth,
    gDay: civil.gDay,
    hYear: hijri.hYear,
    hMonth: hijri.hMonth,
    hDay: hijri.hDay,
    primaryDay: mode === 'hijri' ? hijri.hDay : civil.gDay,
    secondaryDay: mode === 'hijri' ? civil.gDay : hijri.hDay,
    holidays,
    isWhiteDay,
  };
}

/**
 * Steps a `(year, month)` pair cleanly by `deltaMonths` (e.g. -1 or +1).
 */
export function stepYearMonth(
  year: number,
  month: number,
  deltaMonths: number
): { year: number; month: number } {
  const zeroBased = year * 12 + (month - 1) + deltaMonths;
  const nextYear = Math.floor(zeroBased / 12);
  const nextMonth = ((zeroBased % 12) + 12) % 12 + 1;
  return { year: nextYear, month: nextMonth };
}

/**
 * Builds a complete dual-calendar month grid in either Hijri-primary or Gregorian-primary mode.
 */
export function buildCalendarMonthSheet(
  mode: PrayerCalendarMode,
  anchorYear: number,
  anchorMonth: number,
  locale: LocaleCode = 'ar'
): CalendarMonthSheet {
  const days: CalendarDayCell[] = [];

  if (mode === 'hijri') {
    let cursor = hijriToCivilParts({ hYear: anchorYear, hMonth: anchorMonth, hDay: 1 });
    for (let i = 0; i < 31; i++) {
      const h = civilToHijriParts(cursor);
      if (i > 0 && (h.hMonth !== anchorMonth || h.hYear !== anchorYear)) {
        break;
      }
      days.push(buildDayCell(cursor, 'hijri'));
      cursor = stepCivilByDays(cursor, 1);
    }

    const first = days[0];
    const last = days[days.length - 1];
    const primaryTitle = `${getHijriMonthName(anchorMonth, locale)}, ${anchorYear}`;

    let secondarySubtitle = '';
    if (first && last) {
      const m1 = getGregorianMonthName(first.gMonth, locale);
      const m2 = getGregorianMonthName(last.gMonth, locale);
      if (first.gMonth === last.gMonth && first.gYear === last.gYear) {
        secondarySubtitle = `${m1}, ${first.gYear}`;
      } else if (first.gYear === last.gYear) {
        secondarySubtitle =
          locale === 'ar' ? `${m1}, ${first.gYear}-${m2}` : `${m1} - ${m2}, ${first.gYear}`;
      } else {
        secondarySubtitle = `${m1} ${first.gYear} - ${m2} ${last.gYear}`;
      }
    }

    return {
      mode: 'hijri',
      anchorYear,
      anchorMonth,
      primaryTitle,
      secondarySubtitle,
      leadingEmptyCells: first ? first.weekdayIndex : 0,
      days,
    };
  }

  // Gregorian primary mode
  const daysInMonth = new Date(Date.UTC(anchorYear, anchorMonth, 0)).getUTCDate();
  for (let d = 1; d <= daysInMonth; d++) {
    days.push(buildDayCell({ gYear: anchorYear, gMonth: anchorMonth, gDay: d }, 'gregorian'));
  }

  const first = days[0];
  const last = days[days.length - 1];
  const primaryTitle = `${getGregorianMonthName(anchorMonth, locale)}, ${anchorYear}`;

  let secondarySubtitle = '';
  if (first && last) {
    const hm1 = getHijriMonthName(first.hMonth, locale);
    const hm2 = getHijriMonthName(last.hMonth, locale);
    if (first.hMonth === last.hMonth && first.hYear === last.hYear) {
      secondarySubtitle = `${hm1} ${first.hYear}`;
    } else if (first.hYear === last.hYear) {
      secondarySubtitle = `${hm1} - ${hm2} ${first.hYear}`;
    } else {
      secondarySubtitle = `${hm1} ${first.hYear} - ${hm2} ${last.hYear}`;
    }
  }

  return {
    mode: 'gregorian',
    anchorYear,
    anchorMonth,
    primaryTitle,
    secondarySubtitle,
    leadingEmptyCells: first ? first.weekdayIndex : 0,
    days,
  };
}

/**
 * Generates quick-jump month options centered around the current anchor month (-6 .. +12 months).
 */
export function buildQuickMonthOptions(
  mode: PrayerCalendarMode,
  centerYear: number,
  centerMonth: number,
  locale: LocaleCode = 'ar'
): QuickMonthOption[] {
  const options: QuickMonthOption[] = [];
  for (let delta = -6; delta <= 12; delta++) {
    const { year, month } = stepYearMonth(centerYear, centerMonth, delta);
    const label =
      mode === 'hijri'
        ? `${getHijriMonthName(month, locale)}, ${year}`
        : `${getGregorianMonthName(month, locale)}, ${year}`;
    const firstCivil =
      mode === 'hijri'
        ? hijriToCivilParts({ hYear: year, hMonth: month, hDay: 1 })
        : { gYear: year, gMonth: month, gDay: 1 };
    options.push({
      key: `${mode}-${year}-${month}`,
      year,
      month,
      label,
      firstDayDate: civilToLocalNoonDate(firstCivil),
    });
  }
  return options;
}

/**
 * Computes all major Islamic Holidays across the Hijri year (and upcoming year) with exact Gregorian dates
 * and day countdowns relative to `referenceInstant` in `timeZone`.
 */
export function listIslamicHolidaysAroundDate(
  referenceInstant: Date,
  focusHijriYear: number,
  timeZone?: string
): ResolvedIslamicHoliday[] {
  const todayCivil = extractCivilPartsInTimeZone(referenceInstant, timeZone);
  const todayUtcMs = Date.UTC(todayCivil.gYear, todayCivil.gMonth - 1, todayCivil.gDay);

  const results: ResolvedIslamicHoliday[] = [];
  for (const def of ISLAMIC_HOLIDAY_DEFS) {
    const civil = hijriToCivilParts({
      hYear: focusHijriYear,
      hMonth: def.hMonth,
      hDay: def.hDay,
    });
    const localNoon = civilToLocalNoonDate(civil);
    const eventUtcMs = Date.UTC(civil.gYear, civil.gMonth - 1, civil.gDay);
    const daysFromToday = Math.round((eventUtcMs - todayUtcMs) / 86_400_000);

    results.push({
      id: def.id,
      hYear: focusHijriYear,
      hMonth: def.hMonth,
      hDay: def.hDay,
      durationDays: def.durationDays ?? 1,
      isMajorEid: Boolean(def.isMajorEid),
      date: localNoon,
      dateKey: formatLocalDateKey(localNoon),
      daysFromToday,
    });
  }

  const upcoming = results.filter((h) => h.daysFromToday >= 0);
  const elapsed = results.filter((h) => h.daysFromToday < 0);
  if (upcoming.length > 0 && elapsed.length > 0) {
    return [...upcoming, ...elapsed];
  }
  return results;
}
