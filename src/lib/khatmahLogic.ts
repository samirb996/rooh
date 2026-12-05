import type { KhatmahPlan } from '../types/domain';
import { diffDaysBetweenKeys } from './dateUtils';

export const TOTAL_MUSHAF_PAGES = 604;

export interface KhatmahMetrics {
  dailyWirdPages: number;
  remainingPages: number;
  remainingDays: number;
  progressPercent: number;
  todayReadPages: number;
  expectedPagesByToday: number;
  deltaPages: number; // positive = ahead, 0 = on track, negative = behind
  nextFromPage: number;
  nextToPage: number;
}

export function computeKhatmahMetrics(plan: KhatmahPlan, todayKey: string): KhatmahMetrics {
  const targetDays = Math.max(1, Math.min(365, Math.round(plan.targetDays || 30)));
  const completed = Math.max(0, Math.min(TOTAL_MUSHAF_PAGES, plan.completedPagesCount || 0));
  const remainingPages = TOTAL_MUSHAF_PAGES - completed;

  const elapsedDays = Math.max(0, diffDaysBetweenKeys(plan.startDate, todayKey));
  const remainingDays = Math.max(1, targetDays - elapsedDays);

  const dailyWirdPages =
    remainingPages === 0 ? 0 : Math.max(1, Math.ceil(TOTAL_MUSHAF_PAGES / targetDays));

  const expectedPagesByToday = Math.min(
    TOTAL_MUSHAF_PAGES,
    Math.round(((elapsedDays + 1) / targetDays) * TOTAL_MUSHAF_PAGES)
  );
  const deltaPages = completed - expectedPagesByToday;
  const progressPercent = Math.min(100, Math.round((completed / TOTAL_MUSHAF_PAGES) * 100));
  const todayReadPages = plan.dailyLog[todayKey] ?? 0;

  const nextFromPage = Math.min(TOTAL_MUSHAF_PAGES, completed + 1);
  const nextToPage = Math.min(TOTAL_MUSHAF_PAGES, nextFromPage + Math.max(1, dailyWirdPages) - 1);

  return {
    dailyWirdPages,
    remainingPages,
    remainingDays,
    progressPercent,
    todayReadPages,
    expectedPagesByToday,
    deltaPages,
    nextFromPage,
    nextToPage,
  };
}

export function recordKhatmahWirdProgress(
  plan: KhatmahPlan,
  pagesToAdd: number,
  todayKey: string
): KhatmahPlan {
  const safeAdd = Math.max(1, Math.round(pagesToAdd));
  const rawTotal = (plan.completedPagesCount || 0) + safeAdd;
  const prevToday = plan.dailyLog[todayKey] ?? 0;

  if (rawTotal >= TOTAL_MUSHAF_PAGES) {
    // Completed full Khatmah! Celebrate and reset cycle cleanly while incrementing completedKhatmahs
    return {
      ...plan,
      completedPagesCount: TOTAL_MUSHAF_PAGES,
      currentPage: TOTAL_MUSHAF_PAGES,
      dailyLog: {
        ...plan.dailyLog,
        [todayKey]: prevToday + (TOTAL_MUSHAF_PAGES - (plan.completedPagesCount || 0)),
      },
      completedKhatmahs: (plan.completedKhatmahs || 0) + 1,
      updatedAt: new Date().toISOString(),
    };
  }

  return {
    ...plan,
    completedPagesCount: rawTotal,
    currentPage: Math.min(TOTAL_MUSHAF_PAGES, rawTotal + 1),
    dailyLog: {
      ...plan.dailyLog,
      [todayKey]: prevToday + safeAdd,
    },
    updatedAt: new Date().toISOString(),
  };
}

export function startNewKhatmahPlan(
  prev: KhatmahPlan,
  targetDays: number,
  todayKey: string
): KhatmahPlan {
  return {
    isActive: true,
    targetDays: Math.max(1, Math.min(365, Math.round(targetDays))),
    startDate: todayKey,
    currentPage: 1,
    completedPagesCount: 0,
    dailyLog: {},
    completedKhatmahs: prev.completedKhatmahs || 0,
    updatedAt: new Date().toISOString(),
  };
}
