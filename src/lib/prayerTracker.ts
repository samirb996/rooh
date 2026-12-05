import type { PrayerId } from './prayerEngine';

export type ObligatoryPrayerId = Exclude<PrayerId, 'sunrise'>;

export const OBLIGATORY_PRAYER_IDS: readonly ObligatoryPrayerId[] = [
  'fajr',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
] as const;

export type PrayerCompletionMap = Record<string, ObligatoryPrayerId[]>;

const STORAGE_KEY = 'rouh_prayer_completion_v1';

export function isObligatoryPrayer(id: PrayerId): id is ObligatoryPrayerId {
  return id !== 'sunrise';
}

/**
 * Pure date stepping helper without mutating the input Date.
 */
export function stepDateByDays(baseDate: Date, dayOffset: number): Date {
  const copy = new Date(baseDate.getTime());
  copy.setDate(copy.getDate() + dayOffset);
  return copy;
}

/**
 * Pure toggle for whether an obligatory prayer was performed on `dateKey` (YYYY-MM-DD).
 */
export function togglePrayerCompletion(
  map: PrayerCompletionMap,
  dateKey: string,
  prayerId: ObligatoryPrayerId
): PrayerCompletionMap {
  const existing = map[dateKey] ?? [];
  const has = existing.includes(prayerId);
  const nextForDay = has
    ? existing.filter((p) => p !== prayerId)
    : OBLIGATORY_PRAYER_IDS.filter((p) => p === prayerId || existing.includes(p));

  const nextMap: PrayerCompletionMap = { ...map };
  if (nextForDay.length === 0) {
    delete nextMap[dateKey];
  } else {
    nextMap[dateKey] = nextForDay;
  }
  return nextMap;
}

export function isPrayerCompletedOnDate(
  map: PrayerCompletionMap,
  dateKey: string,
  prayerId: ObligatoryPrayerId
): boolean {
  return (map[dateKey] ?? []).includes(prayerId);
}

export function countCompletedPrayersOnDate(map: PrayerCompletionMap, dateKey: string): number {
  const list = map[dateKey] ?? [];
  return OBLIGATORY_PRAYER_IDS.filter((p) => list.includes(p)).length;
}

/**
 * Pure lookup that resolves the Juz number (1..30) for any Mushaf page (1..604).
 */
export function resolveJuzForPage(
  page: number,
  juzStarts: ReadonlyArray<{ juz: number; page: number }>
): number {
  if (juzStarts.length === 0) {
    return Math.min(30, Math.max(1, Math.ceil(page / 20)));
  }
  let resolved = juzStarts[0].juz;
  for (const entry of juzStarts) {
    if (page >= entry.page) {
      resolved = entry.juz;
    } else {
      break;
    }
  }
  return resolved;
}

export function loadPrayerCompletionMap(): PrayerCompletionMap {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const clean: PrayerCompletionMap = {};
    for (const [dateKey, val] of Object.entries(parsed as Record<string, unknown>)) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !Array.isArray(val)) continue;
      const validIds = val.filter(
        (item): item is ObligatoryPrayerId =>
          typeof item === 'string' &&
          (OBLIGATORY_PRAYER_IDS as readonly string[]).includes(item)
      );
      if (validIds.length > 0) {
        clean[dateKey] = validIds;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function savePrayerCompletionMap(map: PrayerCompletionMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}
