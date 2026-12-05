import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BellOff,
  CalendarDays,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Table2,
  Volume2,
} from 'lucide-react';
import type { PrayerCalendarMode } from '../../types/domain';
import { useAppSettings } from '../../hooks/useAppSettings';
import { resolveLocalizedLocation } from '../../i18n';
import {
  computeDailyPrayerSchedule,
  formatPrayerClockTime,
  type PrayerId,
} from '../../lib/prayerEngine';
import {
  formatGregorianDate,
  formatHijriDate,
  formatLocalDateKey,
} from '../../lib/dateUtils';
import {
  buildCalendarMonthSheet,
  buildQuickMonthOptions,
  civilToHijriParts,
  extractCivilPartsInTimeZone,
  getHijriMonthName,
  listIslamicHolidaysAroundDate,
  stepYearMonth,
  WEEKDAYS_SHORT_AR,
  WEEKDAYS_SHORT_EN,
} from '../../lib/hijriCalendar';
import { resolvePrayerSoundId } from '../../lib/adhanAudio';
import {
  countCompletedPrayersOnDate,
  isObligatoryPrayer,
  isPrayerCompletedOnDate,
  OBLIGATORY_PRAYER_IDS,
  type ObligatoryPrayerId,
  type PrayerCompletionMap,
} from '../../lib/prayerTracker';
import { PrayerTimeIcon } from '../common/PrayerIcons';

const DISPLAY_PRAYERS: readonly PrayerId[] = [
  'fajr',
  'sunrise',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
] as const;

export interface PrayerCalendarModalProps {
  isOpen: boolean;
  now: Date;
  selectedDate: Date;
  upcomingPrayerId: PrayerId;
  isTomorrowFajr: boolean;
  prayerLog: PrayerCompletionMap;
  onSelectDate: (date: Date) => void;
  onTogglePrayerDone: (dateKey: string, prayerId: ObligatoryPrayerId) => void;
  onOpenSoundModal: (prayerId: PrayerId) => void;
  onOpenCityModal: () => void;
  onClose: () => void;
}

export const PrayerCalendarModal: React.FC<PrayerCalendarModalProps> = ({
  isOpen,
  now,
  selectedDate,
  upcomingPrayerId,
  isTomorrowFajr,
  prayerLog,
  onSelectDate,
  onTogglePrayerDone,
  onOpenSoundModal,
  onOpenCityModal,
  onClose,
}) => {
  const { settings, locale, isRtl, t, formatNum, updateSettings } = useAppSettings();

  const calendarMode: PrayerCalendarMode = settings.prayerCalendarMode ?? 'hijri';
  const [bottomTab, setBottomTab] = useState<'times' | 'holidays'>('times');
  const [scheduleView, setScheduleView] = useState<'day' | 'monthTable'>('day');
  const [showTrackerChecks, setShowTrackerChecks] = useState<boolean>(false);

  const selectedCivil = useMemo(
    () => extractCivilPartsInTimeZone(selectedDate, settings.location.timeZone),
    [selectedDate, settings.location.timeZone]
  );
  const selectedHijri = useMemo(() => civilToHijriParts(selectedCivil), [selectedCivil]);

  const [anchorYear, setAnchorYear] = useState<number>(() =>
    calendarMode === 'hijri' ? selectedHijri.hYear : selectedCivil.gYear
  );
  const [anchorMonth, setAnchorMonth] = useState<number>(() =>
    calendarMode === 'hijri' ? selectedHijri.hMonth : selectedCivil.gMonth
  );
  const [holidayYear, setHolidayYear] = useState<number>(() => selectedHijri.hYear);

  // Sync displayed month when modal opens or calendarMode toggles
  useEffect(() => {
    if (!isOpen) return;
    if (calendarMode === 'hijri') {
      setAnchorYear(selectedHijri.hYear);
      setAnchorMonth(selectedHijri.hMonth);
    } else {
      setAnchorYear(selectedCivil.gYear);
      setAnchorMonth(selectedCivil.gMonth);
    }
    setHolidayYear(selectedHijri.hYear);
  }, [isOpen, calendarMode, selectedHijri.hYear, selectedHijri.hMonth, selectedCivil.gYear, selectedCivil.gMonth]);

  const localizedLocation = useMemo(
    () => resolveLocalizedLocation(settings.location, t),
    [settings.location, t]
  );

  const todayCivil = useMemo(
    () => extractCivilPartsInTimeZone(now, settings.location.timeZone),
    [now, settings.location.timeZone]
  );
  const todayLocalNoon = useMemo(
    () => new Date(todayCivil.gYear, todayCivil.gMonth - 1, todayCivil.gDay, 12, 0, 0),
    [todayCivil]
  );
  const todayDateKey = useMemo(() => formatLocalDateKey(todayLocalNoon), [todayLocalNoon]);
  const selectedDateKey = useMemo(
    () =>
      formatLocalDateKey(
        new Date(selectedCivil.gYear, selectedCivil.gMonth - 1, selectedCivil.gDay, 12, 0, 0)
      ),
    [selectedCivil]
  );

  const monthSheet = useMemo(
    () => buildCalendarMonthSheet(calendarMode, anchorYear, anchorMonth, locale),
    [calendarMode, anchorYear, anchorMonth, locale]
  );

  const quickMonths = useMemo(
    () => buildQuickMonthOptions(calendarMode, anchorYear, anchorMonth, locale),
    [calendarMode, anchorYear, anchorMonth, locale]
  );

  const selectedDaySchedule = useMemo(
    () =>
      computeDailyPrayerSchedule(
        selectedDate,
        settings.location.latitude,
        settings.location.longitude,
        settings.calculationMethod,
        settings.madhab,
        settings.prayerOffsets,
        settings.location.timeZone
      ),
    [selectedDate, settings]
  );

  const monthlySchedules = useMemo(() => {
    if (!isOpen || scheduleView !== 'monthTable') return [];
    return monthSheet.days.map((cell) => ({
      cell,
      schedule: computeDailyPrayerSchedule(
        cell.date,
        settings.location.latitude,
        settings.location.longitude,
        settings.calculationMethod,
        settings.madhab,
        settings.prayerOffsets,
        settings.location.timeZone
      ),
    }));
  }, [isOpen, scheduleView, monthSheet.days, settings]);

  const holidaysList = useMemo(
    () => listIslamicHolidaysAroundDate(now, holidayYear, settings.location.timeZone),
    [now, holidayYear, settings.location.timeZone]
  );

  const selectedCellMeta = useMemo(
    () => monthSheet.days.find((d) => d.dateKey === selectedDateKey) ?? null,
    [monthSheet.days, selectedDateKey]
  );

  const completedOnSelected = useMemo(
    () => countCompletedPrayersOnDate(prayerLog, selectedDateKey),
    [prayerLog, selectedDateKey]
  );

  if (!isOpen) return null;

  const weekdays = locale === 'ar' ? WEEKDAYS_SHORT_AR : WEEKDAYS_SHORT_EN;
  const BackIcon = isRtl ? ChevronRight : ChevronLeft;
  const PrevMonthIcon = isRtl ? ChevronRight : ChevronLeft;
  const NextMonthIcon = isRtl ? ChevronLeft : ChevronRight;
  const isViewingToday = selectedDateKey === todayDateKey;

  const handleToggleCalendarMode = () => {
    const nextMode: PrayerCalendarMode = calendarMode === 'hijri' ? 'gregorian' : 'hijri';
    updateSettings({ prayerCalendarMode: nextMode });
  };

  const handleStepMonth = (delta: number) => {
    const stepped = stepYearMonth(anchorYear, anchorMonth, delta);
    setAnchorYear(stepped.year);
    setAnchorMonth(stepped.month);
  };

  const handleJumpToday = () => {
    onSelectDate(todayLocalNoon);
    const hToday = civilToHijriParts(todayCivil);
    if (calendarMode === 'hijri') {
      setAnchorYear(hToday.hYear);
      setAnchorMonth(hToday.hMonth);
    } else {
      setAnchorYear(todayCivil.gYear);
      setAnchorMonth(todayCivil.gMonth);
    }
    setHolidayYear(hToday.hYear);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.prayer.calendarModal.dialogAria}
      className="absolute inset-0 z-40 flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Top Deep-Emerald Dual Calendar Sanctuary */}
      <section
        className="shrink-0 px-3 pt-2 pb-3.5 text-white"
        style={{
          background: 'linear-gradient(165deg, #06392C 0%, #0B5541 58%, #0F6A52 100%)',
        }}
      >
        {/* Top Row: Back + Month Picker (< جمادى الثاني, 1448 ▾ >) --- [⇅ الميلادي] */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex min-w-0 items-center gap-1">
            <button
              type="button"
              onClick={onClose}
              aria-label={t.prayer.calendarModal.closeAria}
              className="smooth-press flex min-h-[42px] min-w-[38px] shrink-0 items-center justify-center rounded-xl text-white"
            >
              <BackIcon className="h-5 w-5" />
            </button>

            {/* Month & Year Quick Selector */}
            <div className="min-w-0">
              <div className="relative flex items-center gap-1">
                <select
                  aria-label={t.prayer.calendarModal.monthPickerAria}
                  value={`${calendarMode}-${anchorYear}-${anchorMonth}`}
                  onChange={(e) => {
                    const parts = e.target.value.split('-');
                    const y = Number(parts[1]);
                    const m = Number(parts[2]);
                    if (y && m) {
                      setAnchorYear(y);
                      setAnchorMonth(m);
                    }
                  }}
                  className="tabular-nums cursor-pointer appearance-none bg-transparent pe-5 text-base font-bold text-white focus:outline-none"
                >
                  {quickMonths.map((opt) => (
                    <option
                      key={opt.key}
                      value={opt.key}
                      style={{ backgroundColor: '#083D30', color: '#FFFFFF' }}
                    >
                      {opt.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute end-0 h-4 w-4 text-emerald-200" />
              </div>
              <div className="tabular-nums truncate text-[11px] text-emerald-100/80">
                {monthSheet.secondarySubtitle}
              </div>
            </div>
          </div>

          {/* End Actions: Month Stepper + Hijri/Gregorian Flip */}
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => handleStepMonth(-1)}
              aria-label={t.prayer.calendarModal.prevMonthAria}
              className="smooth-press flex min-h-[38px] min-w-[34px] items-center justify-center rounded-lg bg-black/15 text-emerald-100"
            >
              <PrevMonthIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => handleStepMonth(1)}
              aria-label={t.prayer.calendarModal.nextMonthAria}
              className="smooth-press flex min-h-[38px] min-w-[34px] items-center justify-center rounded-lg bg-black/15 text-emerald-100"
            >
              <NextMonthIcon className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleToggleCalendarMode}
              className="smooth-press flex min-h-[38px] items-center gap-1 whitespace-nowrap rounded-xl border border-white/15 bg-black/20 px-2.5 text-xs font-bold text-white"
            >
              <ArrowUpDown className="h-3.5 w-3.5 shrink-0 text-amber-200" />
              <span>
                {calendarMode === 'hijri'
                  ? t.prayer.calendarModal.switchToGregorianBtn
                  : t.prayer.calendarModal.switchToHijriBtn}
              </span>
            </button>
          </div>
        </div>

        {/* Location & Quick "Today" Strip */}
        <div className="mt-1.5 flex items-center justify-between gap-2 px-1">
          <button
            type="button"
            onClick={onOpenCityModal}
            aria-label={t.prayer.changeCityAria}
            className="smooth-press flex min-h-[32px] items-center gap-1.5 rounded-lg bg-black/15 px-2.5 text-xs font-semibold text-emerald-50"
          >
            <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-200" />
            <span className="max-w-[170px] truncate">{localizedLocation.cityName}</span>
          </button>

          {!isViewingToday && (
            <button
              type="button"
              onClick={handleJumpToday}
              className="smooth-press min-h-[32px] rounded-lg bg-amber-300/20 px-2.5 text-xs font-bold text-amber-200"
            >
              {t.prayer.calendarModal.jumpTodayBtn}
            </button>
          )}
        </div>

        {/* 7-Column Weekday Header Bar */}
        <div className="mt-2 grid grid-cols-7 rounded-xl bg-black/20 py-1 text-center text-[11px] font-semibold text-emerald-100/90">
          {weekdays.map((wd) => (
            <span key={wd} className="truncate px-0.5">
              {wd}
            </span>
          ))}
        </div>

        {/* Dual-Number Hijri & Gregorian Month Grid */}
        <div className="mt-1 grid grid-cols-7 gap-y-0.5 text-center">
          {Array.from({ length: monthSheet.leadingEmptyCells }).map((_, idx) => (
            <div key={`empty-${idx}`} className="h-[38px]" aria-hidden="true" />
          ))}

          {monthSheet.days.map((cell) => {
            const isSelected = cell.dateKey === selectedDateKey;
            const isTodayCell = cell.dateKey === todayDateKey;
            const hasHoliday = cell.holidays.length > 0;
            const completedCount = countCompletedPrayersOnDate(prayerLog, cell.dateKey);

            return (
              <button
                key={cell.dateKey}
                type="button"
                onClick={() => {
                  onSelectDate(cell.date);
                  setBottomTab('times');
                }}
                aria-current={isTodayCell ? 'date' : undefined}
                aria-pressed={isSelected}
                aria-label={`${cell.primaryDay} (${cell.secondaryDay})`}
                className="smooth-press relative mx-auto flex h-[38px] w-[38px] flex-col items-center justify-center rounded-full transition-colors"
                style={{
                  backgroundColor: isSelected
                    ? '#16A34A'
                    : isTodayCell
                      ? 'rgba(255, 255, 255, 0.14)'
                      : 'transparent',
                  border:
                    isTodayCell && !isSelected ? '1px solid rgba(255, 255, 255, 0.38)' : 'none',
                }}
              >
                {/* Gold Islamic Holiday Indicator Dot */}
                {hasHoliday && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1 end-1.5 h-1.5 w-1.5 rounded-full bg-amber-400"
                  />
                )}

                <span className="tabular-nums text-[13px] leading-tight font-bold text-white">
                  {cell.primaryDay}
                </span>
                <span
                  className={`tabular-nums text-[10px] leading-tight ${
                    isSelected ? 'font-semibold text-emerald-50' : 'text-emerald-200/70'
                  }`}
                >
                  {cell.secondaryDay}
                </span>

                {/* Subtle completion tick dot if all 5 prayers completed on this day */}
                {completedCount === 5 && !isSelected && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0.5 h-1 w-1 rounded-full bg-emerald-300"
                  />
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Bottom Sheet: Prayer Times & Islamic Holidays */}
      <div
        className="-mt-2.5 relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-3xl border-t"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Sheet Handle Bar */}
        <div
          aria-hidden="true"
          className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full"
          style={{ backgroundColor: 'var(--border-strong)' }}
        />

        {/* Underline Tabs Row: [مواقيت الصلاة] [الأعياد الإسلامية]  ---  [جدول الشهر] */}
        <div
          className="flex shrink-0 items-center justify-between gap-2 border-b px-4 pt-1"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-5" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={bottomTab === 'times'}
              onClick={() => setBottomTab('times')}
              className="relative min-h-[42px] whitespace-nowrap text-sm font-bold transition-colors"
              style={{
                color: bottomTab === 'times' ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              <span>{t.prayer.calendarModal.prayerTimesTab}</span>
              {bottomTab === 'times' && (
                <span
                  className="absolute inset-x-0 bottom-0 mx-auto h-[2.5px] w-8 rounded-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={bottomTab === 'holidays'}
              onClick={() => setBottomTab('holidays')}
              className="relative min-h-[42px] whitespace-nowrap text-sm font-bold transition-colors"
              style={{
                color: bottomTab === 'holidays' ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              <span>{t.prayer.calendarModal.holidaysTab}</span>
              {bottomTab === 'holidays' && (
                <span
                  className="absolute inset-x-0 bottom-0 mx-auto h-[2.5px] w-8 rounded-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              )}
            </button>
          </div>

          {bottomTab === 'times' && (
            <button
              type="button"
              onClick={() =>
                setScheduleView((v) => (v === 'day' ? 'monthTable' : 'day'))
              }
              className="smooth-press flex min-h-[36px] items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--accent)',
              }}
            >
              {scheduleView === 'day' ? (
                <>
                  <Table2 className="h-3.5 w-3.5 shrink-0" />
                  <span>{t.prayer.calendarModal.monthlyTableBtn}</span>
                </>
              ) : (
                <>
                  <CalendarDays className="h-3.5 w-3.5 shrink-0" />
                  <span>{t.prayer.calendarModal.dailyViewBtn}</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* Scrollable Sheet Content */}
        <div className="app-scroll relative flex-1 px-3.5 pt-2 pb-3">
          {bottomTab === 'times' ? (
            scheduleView === 'day' ? (
              <div className="space-y-1">
                {/* Selected Date Contextual Subtitle + Inline Tracker Toggle */}
                <div
                  className="flex items-center justify-between gap-2 px-1 pb-0.5 text-xs"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {formatHijriDate(selectedDate, settings.location.timeZone, locale)}
                    </div>
                    <div className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {formatGregorianDate(selectedDate, settings.location.timeZone, locale)}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowTrackerChecks((v) => !v)}
                    className="smooth-press flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-bold text-white"
                    style={{ backgroundColor: '#16A34A' }}
                  >
                    <CheckSquare className="h-3.5 w-3.5 shrink-0" />
                    <span className="tabular-nums">
                      {showTrackerChecks || completedOnSelected > 0
                        ? t.prayer.calendarModal.trackerActiveBtn(
                            formatNum(completedOnSelected),
                            formatNum(OBLIGATORY_PRAYER_IDS.length)
                          )
                        : t.prayer.calendarModal.trackerBtn}
                    </span>
                  </button>
                </div>

                {selectedCellMeta && selectedCellMeta.holidays.length > 0 && (
                  <div
                    className="rounded-xl border px-3 py-1.5 text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      borderColor: 'var(--accent)',
                      color: 'var(--accent)',
                    }}
                  >
                    {selectedCellMeta.holidays
                      .map((h) => t.prayer.calendarModal.holidays[h.id]?.title ?? h.id)
                      .join(' · ')}
                  </div>
                )}

                {selectedCellMeta &&
                  selectedCellMeta.isWhiteDay &&
                  selectedCellMeta.holidays.length === 0 && (
                    <p className="px-1 text-[11px]" style={{ color: 'var(--accent)' }}>
                      {t.prayer.calendarModal.whiteDayNotice}
                    </p>
                  )}

                {/* 6 Daily Prayer Times Rows (Matching Reference Screenshot 1) */}
                <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {DISPLAY_PRAYERS.map((pid) => {
                    const isHighlighted =
                      isViewingToday && !isTomorrowFajr && upcomingPrayerId === pid;
                    const prayerLabel = t.prayer.prayers[pid];
                    const soundId = resolvePrayerSoundId(settings, pid);
                    const soundTitle = t.prayer.adhanVoices[soundId].title;
                    const obligatory = isObligatoryPrayer(pid);
                    const isDone = obligatory
                      ? isPrayerCompletedOnDate(prayerLog, selectedDateKey, pid)
                      : false;

                    return (
                      <div
                        key={pid}
                        className={`flex min-h-[45px] items-center justify-between gap-2 px-3 py-1 transition-colors ${
                          isHighlighted ? 'rounded-2xl border' : ''
                        }`}
                        style={{
                          backgroundColor: isHighlighted ? 'var(--accent-soft)' : 'transparent',
                          borderColor: isHighlighted ? 'var(--accent)' : 'var(--border-subtle)',
                        }}
                      >
                        {/* Start Side: Prayer Icon + Prayer Name */}
                        <div className="flex min-w-0 items-center gap-3">
                          <span style={{ color: '#16A34A' }}>
                            <PrayerTimeIcon prayerId={pid} className="h-5 w-5 shrink-0" />
                          </span>
                          <span
                            className={`truncate text-base ${
                              isHighlighted ? 'font-bold' : 'font-semibold'
                            }`}
                            style={{
                              color: isHighlighted ? 'var(--accent)' : 'var(--text-primary)',
                            }}
                          >
                            {prayerLabel}
                          </span>
                        </div>

                        {/* End Side: Clock Time + Sound Button + Optional Tracker Check */}
                        <div className="flex shrink-0 items-center gap-1.5">
                          <span
                            className={`tabular-nums text-base ${
                              isHighlighted ? 'font-bold' : 'font-semibold'
                            }`}
                            style={{
                              color: isHighlighted ? 'var(--accent)' : 'var(--text-primary)',
                            }}
                          >
                            {formatPrayerClockTime(
                              selectedDaySchedule[pid],
                              settings.location.timeZone,
                              locale
                            )}
                          </span>

                          <button
                            type="button"
                            onClick={() => onOpenSoundModal(pid)}
                            aria-label={t.prayer.prayerSoundBtnAria(prayerLabel, soundTitle)}
                            className="smooth-press flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl"
                            style={{
                              color: soundId === 'silent' ? 'var(--text-muted)' : 'var(--accent)',
                            }}
                          >
                            {soundId === 'silent' ? (
                              <BellOff className="h-4 w-4" />
                            ) : (
                              <Volume2 className="h-4 w-4" />
                            )}
                          </button>

                          {showTrackerChecks &&
                            (obligatory ? (
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={isDone}
                                aria-label={t.prayer.markPrayedAria(prayerLabel, isDone)}
                                onClick={() => onTogglePrayerDone(selectedDateKey, pid)}
                                className="smooth-press flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl"
                              >
                                <span
                                  className="flex h-6 w-6 items-center justify-center rounded-lg border-2"
                                  style={{
                                    backgroundColor: isDone ? '#16A34A' : 'transparent',
                                    borderColor: isDone ? '#16A34A' : 'var(--border-strong)',
                                    color: isDone ? '#FFFFFF' : 'transparent',
                                  }}
                                >
                                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                                </span>
                              </button>
                            ) : (
                              <div className="min-h-[40px] min-w-[40px]" aria-hidden="true" />
                            ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* Full Monthly Timetable View (30-day schedule by location) */
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr
                      className="border-b text-[11px] font-bold"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <th className="py-2 pe-2 text-start">
                        {t.prayer.calendarModal.tableDayCol}
                      </th>
                      {DISPLAY_PRAYERS.map((pid) => (
                        <th key={pid} className="px-1 py-2 text-center whitespace-nowrap">
                          {t.prayer.prayers[pid]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {monthlySchedules.map(({ cell, schedule }) => {
                      const isRowSelected = cell.dateKey === selectedDateKey;
                      return (
                        <tr
                          key={cell.dateKey}
                          onClick={() => {
                            onSelectDate(cell.date);
                            setScheduleView('day');
                          }}
                          className="cursor-pointer transition-colors"
                          style={{
                            backgroundColor: isRowSelected ? 'var(--accent-soft)' : 'transparent',
                          }}
                        >
                          <td className="tabular-nums py-2.5 pe-2 font-bold whitespace-nowrap">
                            <span>{cell.primaryDay}</span>
                            <span
                              className="ms-1 text-[10px] font-normal"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              /{cell.secondaryDay}
                            </span>
                          </td>
                          {DISPLAY_PRAYERS.map((pid) => (
                            <td
                              key={pid}
                              className="tabular-nums px-1 py-2.5 text-center whitespace-nowrap"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {formatPrayerClockTime(
                                schedule[pid],
                                settings.location.timeZone,
                                locale
                              ).replace(/\s*(ص|م|AM|PM)$/i, '')}
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )
          ) : (
            /* Tab 2: Islamic Holidays & Occasions across the Hijri Year */
            <div className="space-y-2.5">
              {/* Hijri Year Stepper */}
              <div
                className="flex items-center justify-between rounded-xl border px-3 py-1.5"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setHolidayYear((y) => y - 1)}
                  aria-label={t.prayer.calendarModal.prevYearAria}
                  className="smooth-press flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg"
                >
                  <PrevMonthIcon className="h-4 w-4" />
                </button>
                <span className="tabular-nums text-xs font-bold">
                  {t.prayer.calendarModal.hijriYearTitle(formatNum(holidayYear))}
                </span>
                <button
                  type="button"
                  onClick={() => setHolidayYear((y) => y + 1)}
                  aria-label={t.prayer.calendarModal.nextYearAria}
                  className="smooth-press flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg"
                >
                  <NextMonthIcon className="h-4 w-4" />
                </button>
              </div>

              <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {holidaysList.map((holiday) => {
                  const locHoliday = t.prayer.calendarModal.holidays[holiday.id];
                  const hijriLabel = `${holiday.hDay} ${getHijriMonthName(holiday.hMonth, locale)} ${holiday.hYear}`;
                  const gregLabel = formatGregorianDate(
                    holiday.date,
                    settings.location.timeZone,
                    locale
                  );
                  const diffText =
                    holiday.daysFromToday === 0
                      ? t.prayer.calendarModal.holidayTodayBadge
                      : holiday.daysFromToday === 1
                        ? t.prayer.calendarModal.holidayTomorrowBadge
                        : holiday.daysFromToday > 1
                          ? t.prayer.calendarModal.holidayInDays(formatNum(holiday.daysFromToday))
                          : t.prayer.calendarModal.holidayDaysAgo(
                              formatNum(Math.abs(holiday.daysFromToday))
                            );

                  return (
                    <button
                      key={`${holiday.hYear}-${holiday.id}`}
                      type="button"
                      onClick={() => {
                        onSelectDate(holiday.date);
                        if (calendarMode === 'hijri') {
                          setAnchorYear(holiday.hYear);
                          setAnchorMonth(holiday.hMonth);
                        } else {
                          const c = extractCivilPartsInTimeZone(
                            holiday.date,
                            settings.location.timeZone
                          );
                          setAnchorYear(c.gYear);
                          setAnchorMonth(c.gMonth);
                        }
                        setBottomTab('times');
                        setScheduleView('day');
                      }}
                      className="flex min-h-[64px] w-full items-center justify-between gap-3 py-2.5 text-start"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-bold">
                          {locHoliday?.title ?? holiday.id}
                        </div>
                        <div
                          className="mt-0.5 truncate text-xs"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {locHoliday?.subtitle}
                        </div>
                        <div
                          className="tabular-nums mt-1 text-[11px]"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <span>{hijriLabel}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{gregLabel}</span>
                        </div>
                      </div>

                      <span
                        className="tabular-nums shrink-0 text-xs font-bold"
                        style={{
                          color:
                            holiday.daysFromToday >= 0 ? 'var(--accent)' : 'var(--text-muted)',
                        }}
                      >
                        {diffText}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
