import React, { useState } from 'react';
import { BookCheck, RotateCcw, X } from 'lucide-react';
import type { KhatmahPlan } from '../../types/domain';
import { useAppSettings } from '../../hooks/useAppSettings';
import {
  computeKhatmahMetrics,
  recordKhatmahWirdProgress,
  startNewKhatmahPlan,
  TOTAL_MUSHAF_PAGES,
} from '../../lib/khatmahLogic';
import { toWesternDigits } from '../../lib/dateUtils';

interface KhatmahModalProps {
  isOpen: boolean;
  plan: KhatmahPlan;
  todayKey: string;
  currentPage: number;
  onClose: () => void;
  onUpdatePlan: (next: KhatmahPlan) => void;
  onNavigateToPage: (page: number) => void;
}

export const KhatmahModal: React.FC<KhatmahModalProps> = ({
  isOpen,
  plan,
  todayKey,
  currentPage,
  onClose,
  onUpdatePlan,
  onNavigateToPage,
}) => {
  const { t, formatNum } = useAppSettings();
  const [customDays, setCustomDays] = useState(String(plan.targetDays || 30));

  if (!isOpen) return null;

  const metrics = computeKhatmahMetrics(plan, todayKey);

  const handleCompleteDailyWird = () => {
    const pagesToAdd = Math.max(1, metrics.dailyWirdPages);
    const updated = recordKhatmahWirdProgress(plan, pagesToAdd, todayKey);
    onUpdatePlan(updated);
  };

  const handleSyncToCurrentPage = () => {
    const completed = Math.max(0, Math.min(TOTAL_MUSHAF_PAGES, currentPage));
    const added = Math.max(0, completed - plan.completedPagesCount);
    const prevToday = plan.dailyLog[todayKey] ?? 0;
    onUpdatePlan({
      ...plan,
      completedPagesCount: completed,
      currentPage: Math.min(TOTAL_MUSHAF_PAGES, completed + 1),
      dailyLog: added > 0 ? { ...plan.dailyLog, [todayKey]: prevToday + added } : plan.dailyLog,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleStartNew = (days: number) => {
    const safe = Math.max(1, Math.min(365, days));
    setCustomDays(String(safe));
    onUpdatePlan(startNewKhatmahPlan(plan, safe, todayKey));
  };

  const statusText =
    plan.completedPagesCount >= TOTAL_MUSHAF_PAGES
      ? t.quran.khatmahModal.statusCompleted
      : metrics.deltaPages > 0
        ? t.quran.khatmahModal.statusAhead(formatNum(metrics.deltaPages))
        : metrics.deltaPages === 0
          ? t.quran.khatmahModal.statusOnTrack
          : t.quran.khatmahModal.statusBehind(formatNum(Math.abs(metrics.deltaPages)));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.quran.khatmahModal.dialogAria}
      className="absolute inset-0 z-40 flex flex-col"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Header */}
      <div
        className="flex h-14 shrink-0 items-center justify-between border-b px-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <h2 className="text-base font-bold">{t.quran.khatmahModal.title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.quran.khatmahModal.closeAria}
          className="smooth-press flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
          style={{ color: 'var(--text-secondary)' }}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="app-scroll flex-1 space-y-4 p-4">
        {/* Progress Summary Card */}
        <section
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-baseline justify-between gap-2">
            <div>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {t.quran.khatmahModal.progressLabel(formatNum(plan.targetDays))}
              </p>
              <p
                className="tabular-nums mt-1 text-2xl font-bold"
                style={{ color: 'var(--accent)' }}
                dir="ltr"
              >
                {formatNum(metrics.progressPercent)}%
              </p>
            </div>
            <div className="tabular-nums text-end text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {t.quran.khatmahModal.pagesCompletedOf(
                formatNum(plan.completedPagesCount),
                formatNum(TOTAL_MUSHAF_PAGES)
              )}
            </div>
          </div>

          {/* Progress Bar */}
          <div
            className="mt-3 h-2.5 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            <div
              className="h-full rounded-full transition-transform duration-200"
              style={{
                width: `${metrics.progressPercent}%`,
                backgroundColor: 'var(--accent)',
              }}
            />
          </div>

          <p className="mt-2.5 text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            {statusText}
            {plan.completedKhatmahs > 0
              ? t.quran.khatmahModal.previousKhatmahs(formatNum(plan.completedKhatmahs))
              : ''}
          </p>
        </section>

        {/* Today's Wird Action Card */}
        <section
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <h3 className="text-sm font-bold">{t.quran.khatmahModal.dailyWirdTitle}</h3>
          <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {t.quran.khatmahModal.dailyWirdDesc(
              formatNum(metrics.dailyWirdPages),
              formatNum(metrics.nextFromPage),
              formatNum(metrics.nextToPage),
              formatNum(metrics.todayReadPages)
            )}
          </p>

          <div className="mt-3.5 space-y-2">
            <button
              type="button"
              onClick={() => {
                onNavigateToPage(metrics.nextFromPage);
                onClose();
              }}
              className="smooth-press flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-text)',
              }}
            >
              <BookCheck className="h-4 w-4 shrink-0" />
              <span className="truncate">
                {t.quran.khatmahModal.jumpToWirdBtn(formatNum(metrics.nextFromPage))}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCompleteDailyWird}
                disabled={plan.completedPagesCount >= TOTAL_MUSHAF_PAGES}
                className="smooth-press min-h-[44px] truncate rounded-xl border px-2 text-xs font-semibold disabled:opacity-40"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                {t.quran.khatmahModal.markWirdDoneBtn(formatNum(metrics.dailyWirdPages))}
              </button>

              <button
                type="button"
                onClick={handleSyncToCurrentPage}
                className="smooth-press min-h-[44px] truncate rounded-xl border px-2 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                {t.quran.khatmahModal.syncCurrentPageBtn(formatNum(currentPage))}
              </button>
            </div>
          </div>
        </section>

        {/* Configure / Start New Khatmah */}
        <section
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold">{t.quran.khatmahModal.configureTitle}</h3>
            <RotateCcw className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
          </div>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
            {t.quran.khatmahModal.configureDesc}
          </p>

          <div className="mt-3 grid grid-cols-4 gap-2">
            {[10, 15, 30, 60].map((d) => {
              const active = plan.targetDays === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => handleStartNew(d)}
                  className="smooth-press min-h-[44px] whitespace-nowrap rounded-xl border px-1 text-xs font-semibold"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    color: active ? 'var(--accent)' : 'var(--text-primary)',
                  }}
                >
                  {t.quran.khatmahModal.daysUnit(formatNum(d))}
                </button>
              );
            })}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = Number(toWesternDigits(customDays).trim());
              if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 365) {
                handleStartNew(parsed);
              }
            }}
            className="mt-3 flex gap-2"
          >
            <label htmlFor="khatmah-custom-days" className="sr-only">
              {t.quran.khatmahModal.customDaysSr}
            </label>
            <input
              id="khatmah-custom-days"
              type="number"
              min={1}
              max={365}
              inputMode="numeric"
              value={customDays}
              onChange={(e) => setCustomDays(e.target.value)}
              placeholder={t.quran.khatmahModal.customDaysPlaceholder}
              className="tabular-nums flex-1 rounded-xl border px-3 py-2 text-base"
              style={{
                backgroundColor: 'var(--bg-canvas)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            />
            <button
              type="submit"
              className="smooth-press min-h-[44px] whitespace-nowrap rounded-xl border px-4 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              {t.quran.khatmahModal.startNewPlanBtn}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
};
