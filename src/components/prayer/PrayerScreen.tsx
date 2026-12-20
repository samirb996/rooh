import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellOff,
  BellRing,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  LocateFixed,
  MapPin,
  Pause,
  Play,
  Settings,
  SlidersHorizontal,
  SunMedium,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AdhanVoiceId,
  CalculationMethodId,
  MadhabId,
  PrayerMinuteOffsets,
} from '../../types/domain';
import { useAppSettings } from '../../hooks/useAppSettings';
import { useWakeLock } from '../../hooks/useWakeLock';
import { resolveLocalizedLocation } from '../../i18n';
import { OFFLINE_CITIES, type OfflineCityEntry } from '../../lib/cities';
import {
  CALCULATION_METHODS,
  computeDailyPrayerSchedule,
  computeNextObligatoryPrayer,
  formatCountdownHMS,
  formatPrayerClockTime,
  type PrayerId,
} from '../../lib/prayerEngine';
import {
  diffDaysBetweenKeys,
  formatGregorianDate,
  formatHijriDate,
  formatLocalDateKey,
  getEffectiveDayKey,
  toWesternDigits,
} from '../../lib/dateUtils';
import { normalizeArabicQuery, normalizeLatinQuery } from '../../lib/arabicSearch';
import { triggerCountFeedback } from '../../lib/feedback';
import {
  ADHAN_VOICES,
  formatAudioTimeMMSS,
  getAdhanPlaybackSnapshot,
  getAdhanVoiceById,
  resolvePrayerSoundId,
  startAdhanPlayback,
  stopAdhanPlayback,
  subscribeAdhanPlayback,
  toggleAdhanPause,
  unlockAdhanAudio,
  type AdhanPlaybackSnapshot,
} from '../../lib/adhanAudio';
import {
  countCompletedPrayersOnDate,
  isObligatoryPrayer,
  isPrayerCompletedOnDate,
  loadPrayerCompletionMap,
  OBLIGATORY_PRAYER_IDS,
  savePrayerCompletionMap,
  stepDateByDays,
  togglePrayerCompletion,
  type ObligatoryPrayerId,
  type PrayerCompletionMap,
} from '../../lib/prayerTracker';
import { MosqueHorizonBackdrop, PrayerTimeIcon } from '../common/PrayerIcons';
import { QiblaCompass } from './QiblaCompass';
import { IcsModal } from './IcsModal';
import { AdhanSoundModal } from './AdhanSoundModal';
import { PrayerCalendarModal } from './PrayerCalendarModal';
import { BACK_PRIORITY, useBackHandler } from '../../lib/backNavigation';

const DISPLAY_PRAYERS: PrayerId[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

type GpsStatusKey = 'unsupported' | 'reading' | 'failed' | 'invalidCoords';

export interface PrayerScreenProps {
  initialView?: 'schedule' | 'qibla';
  initialOpenCityModal?: boolean;
  onConsumeInitialIntent?: () => void;
  onViewTabChange?: (view: 'schedule' | 'qibla') => void;
  onOpenSettings?: () => void;
}

export const PrayerScreen: React.FC<PrayerScreenProps> = ({
  initialView = 'schedule',
  initialOpenCityModal = false,
  onConsumeInitialIntent,
  onViewTabChange,
  onOpenSettings,
}) => {
  const { settings, locale, isRtl, t, formatNum, updateSettings } = useAppSettings();
  const wakeLock = useWakeLock(locale);

  const [now, setNow] = useState<Date>(() => new Date());
  const [viewTab, setViewTab] = useState<'schedule' | 'qibla'>(initialView);
  const [dayOffset, setDayOffset] = useState<number>(0);
  const [prayerLog, setPrayerLog] = useState<PrayerCompletionMap>(() => loadPrayerCompletionMap());

  const [showCityModal, setShowCityModal] = useState<boolean>(initialOpenCityModal);
  const [showCalcModal, setShowCalcModal] = useState(false);
  const [showIcsModal, setShowIcsModal] = useState(false);
  const [showCalendarModal, setShowCalendarModal] = useState(false);
  const [soundModalPrayerId, setSoundModalPrayerId] = useState<PrayerId | null>(null);
  const [cityQuery, setCityQuery] = useState('');

  // Hierarchical Back Navigation for Prayer Modals & Qibla -> Schedule
  useBackHandler(showCityModal, () => setShowCityModal(false), BACK_PRIORITY.MODAL);
  useBackHandler(showCalcModal, () => setShowCalcModal(false), BACK_PRIORITY.MODAL);
  useBackHandler(showIcsModal, () => setShowIcsModal(false), BACK_PRIORITY.MODAL);
  useBackHandler(showCalendarModal, () => setShowCalendarModal(false), BACK_PRIORITY.MODAL);
  useBackHandler(Boolean(soundModalPrayerId), () => setSoundModalPrayerId(null), BACK_PRIORITY.MODAL);
  useBackHandler(viewTab === 'qibla', () => setViewTab('schedule'), BACK_PRIORITY.SUBSCREEN);
  const [gpsStatusKey, setGpsStatusKey] = useState<GpsStatusKey | null>(null);

  // Manual coordinates fallback inside City modal
  const [manualLat, setManualLat] = useState(String(settings.location.latitude));
  const [manualLng, setManualLng] = useState(String(settings.location.longitude));
  const [manualName, setManualName] = useState(settings.location.cityName);

  // Active Mosque Mode Adhan Alert Overlay & Live Muezzin Audio State
  const [activeAdhanPrayerId, setActiveAdhanPrayerId] = useState<PrayerId | null>(null);
  const [adhanPlayback, setAdhanPlayback] = useState<AdhanPlaybackSnapshot>(() =>
    getAdhanPlaybackSnapshot()
  );
  const lastTriggeredKeyRef = useRef<string | null>(null);

  useEffect(() => {
    setViewTab(initialView);
    if (initialOpenCityModal) {
      setShowCityModal(true);
    }
    if (onConsumeInitialIntent && (initialView !== 'schedule' || initialOpenCityModal)) {
      onConsumeInitialIntent();
    }
  }, [initialView, initialOpenCityModal, onConsumeInitialIntent]);

  useEffect(() => {
    onViewTabChange?.(viewTab);
  }, [viewTab, onViewTabChange]);

  const localizedLocation = useMemo(
    () => resolveLocalizedLocation(settings.location, t),
    [settings.location, t]
  );

  const { today, next } = useMemo(
    () => computeNextObligatoryPrayer(now, settings, t.prayer.prayers),
    [now, settings, t.prayer.prayers]
  );

  const selectedDate = useMemo(() => stepDateByDays(now, dayOffset), [now, dayOffset]);

  const selectedSchedule = useMemo(() => {
    if (dayOffset === 0) return today;
    return computeDailyPrayerSchedule(
      selectedDate,
      settings.location.latitude,
      settings.location.longitude,
      settings.calculationMethod,
      settings.madhab,
      settings.prayerOffsets,
      settings.location.timeZone
    );
  }, [dayOffset, today, selectedDate, settings]);

  const selectedDateKey = useMemo(() => {
    if (dayOffset === 0) {
      const fajr = settings.dayBoundary === 'fajr' ? today.fajr : null;
      return getEffectiveDayKey(now, settings.dayBoundary, fajr);
    }
    return formatLocalDateKey(selectedDate);
  }, [dayOffset, now, selectedDate, settings.dayBoundary, today.fajr]);

  const completedCountOnDate = useMemo(
    () => countCompletedPrayersOnDate(prayerLog, selectedDateKey),
    [prayerLog, selectedDateKey]
  );

  useEffect(() => {
    return subscribeAdhanPlayback(setAdhanPlayback);
  }, []);

  const launchAdhanAlert = useCallback(
    (prayerId: PrayerId, forcePlayEvenIfSilent = false) => {
      setActiveAdhanPrayerId(prayerId);
      const configuredSound = resolvePrayerSoundId(settings, prayerId);
      if (configuredSound === 'silent') {
        if (forcePlayEvenIfSilent) {
          startAdhanPlayback(getAdhanVoiceById(settings.adhanVoiceId).id);
        } else {
          stopAdhanPlayback();
        }
      } else {
        startAdhanPlayback(configuredSound);
      }
    },
    [settings]
  );

  // 1-second tick for live countdown & WakeLock Mosque Mode automatic Adhan trigger
  useEffect(() => {
    const timer = window.setInterval(() => {
      const tick = new Date();
      setNow(tick);

      if (wakeLock.isActive) {
        const obligatory: PrayerId[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
        for (const pid of obligatory) {
          const pTime = today[pid];
          const diffMs = tick.getTime() - pTime.getTime();
          const triggerKey = `${tick.toDateString()}-${pid}`;
          if (diffMs >= 0 && diffMs < 15_000 && lastTriggeredKeyRef.current !== triggerKey) {
            lastTriggeredKeyRef.current = triggerKey;
            launchAdhanAlert(pid, false);
          }
        }
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [wakeLock.isActive, today, launchAdhanAlert]);

  useEffect(() => {
    return () => {
      stopAdhanPlayback();
    };
  }, []);

  const handleTogglePrayerDoneOnDate = (dateKey: string, prayerId: ObligatoryPrayerId) => {
    const nextMap = togglePrayerCompletion(prayerLog, dateKey, prayerId);
    setPrayerLog(nextMap);
    savePrayerCompletionMap(nextMap);
    triggerCountFeedback({
      hapticEnabled: settings.hapticEnabled,
      soundClickEnabled: settings.soundClickEnabled,
      isMilestone: countCompletedPrayersOnDate(nextMap, dateKey) === 5,
    });
  };

  const handleTogglePrayerDone = (prayerId: ObligatoryPrayerId) => {
    handleTogglePrayerDoneOnDate(selectedDateKey, prayerId);
  };

  const handleSelectCalendarDate = (targetDate: Date) => {
    const todayKey = formatLocalDateKey(now);
    const targetKey = formatLocalDateKey(targetDate);
    setDayOffset(diffDaysBetweenKeys(todayKey, targetKey));
  };

  const filteredCities = useMemo(() => {
    const trimmed = cityQuery.trim();
    if (!trimmed) return OFFLINE_CITIES;
    const qAr = normalizeArabicQuery(trimmed);
    const qLat = normalizeLatinQuery(trimmed);

    return OFFLINE_CITIES.filter((c) => {
      if (
        qAr &&
        (normalizeArabicQuery(c.name).includes(qAr) || normalizeArabicQuery(c.country).includes(qAr))
      ) {
        return true;
      }
      if (qLat) {
        const locCity = t.prayer.cities[c.id];
        const latName = normalizeLatinQuery(locCity?.name ?? '');
        const latCountry = normalizeLatinQuery(locCity?.country ?? '');
        const latId = normalizeLatinQuery(c.id);
        if (latName.includes(qLat) || latCountry.includes(qLat) || latId.includes(qLat)) {
          return true;
        }
      }
      return false;
    });
  }, [cityQuery, t.prayer.cities]);

  const handleSelectOfflineCity = (city: OfflineCityEntry) => {
    const locCity = t.prayer.cities[city.id];
    updateSettings({
      location: {
        cityId: city.id,
        cityName: locCity?.name ?? city.name,
        countryName: locCity?.country ?? city.country,
        latitude: city.latitude,
        longitude: city.longitude,
        timeZone: city.timeZone,
        isCustomGps: false,
      },
      calculationMethod: city.recommendedMethod,
    });
    setManualLat(String(city.latitude));
    setManualLng(String(city.longitude));
    setManualName(locCity?.name ?? city.name);
    setGpsStatusKey(null);
    setShowCityModal(false);
  };

  const handleUseGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatusKey('unsupported');
      return;
    }
    setGpsStatusKey('reading');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 10000) / 10000;
        const lng = Math.round(pos.coords.longitude * 10000) / 10000;
        const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        updateSettings({
          location: {
            cityId: 'gps',
            cityName: t.prayer.cityModal.gpsLocationName,
            countryName: `${lat}°, ${lng}°`,
            latitude: lat,
            longitude: lng,
            timeZone: localTz,
            isCustomGps: true,
          },
        });
        setGpsStatusKey(null);
        setShowCityModal(false);
      },
      () => {
        setGpsStatusKey('failed');
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  };

  const handleSaveManualCoords = (e: React.FormEvent) => {
    e.preventDefault();
    const lat = Number(toWesternDigits(manualLat).trim());
    const lng = Number(toWesternDigits(manualLng).trim());
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      setGpsStatusKey('invalidCoords');
      return;
    }
    const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    updateSettings({
      location: {
        cityId: 'custom-coords',
        cityName: manualName.trim() || t.prayer.cityModal.manualDefaultName,
        countryName: `${lat}°, ${lng}°`,
        latitude: lat,
        longitude: lng,
        timeZone: localTz,
        isCustomGps: true,
      },
    });
    setGpsStatusKey(null);
    setShowCityModal(false);
  };

  const handleOffsetChange = (key: keyof PrayerMinuteOffsets, delta: number) => {
    const current = settings.prayerOffsets[key] || 0;
    const clamped = Math.max(-45, Math.min(45, current + delta));
    updateSettings({
      prayerOffsets: {
        ...settings.prayerOffsets,
        [key]: clamped,
      },
    });
  };

  const methodLabel =
    t.prayer.methods[settings.calculationMethod]?.label ?? settings.calculationMethod;

  const gpsStatusMessage =
    gpsStatusKey === 'unsupported'
      ? t.prayer.cityModal.gpsUnsupported
      : gpsStatusKey === 'reading'
        ? t.prayer.cityModal.gpsReading
        : gpsStatusKey === 'failed'
          ? t.prayer.cityModal.gpsFailed
          : gpsStatusKey === 'invalidCoords'
            ? t.prayer.cityModal.invalidCoordsError
            : null;

  const activeAdhanLabel = activeAdhanPrayerId ? t.prayer.prayers[activeAdhanPrayerId] : null;
  const PrevDayIcon = isRtl ? ChevronRight : ChevronLeft;
  const NextDayIcon = isRtl ? ChevronLeft : ChevronRight;

  const isAnyModalOpen = Boolean(
    showCalendarModal ||
      soundModalPrayerId !== null ||
      showCityModal ||
      showCalcModal ||
      showIcsModal ||
      activeAdhanPrayerId !== null
  );

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      <div
        inert={isAnyModalOpen || undefined}
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
      {/* Atmospheric Emerald Mosque Hero Header */}
      <section
        className="relative shrink-0 overflow-hidden px-3.5 pt-2.5 pb-5 text-white"
        style={{
          background: 'linear-gradient(155deg, #094536 0%, #0E664E 55%, #158264 100%)',
        }}
      >
        <h1 className="sr-only">
          {viewTab === 'qibla'
            ? `${t.prayer.qiblaTab} — ${localizedLocation.cityName}`
            : `${t.prayer.scheduleTab} — ${localizedLocation.cityName}`}
        </h1>
        <div className="text-black/15">
          <MosqueHorizonBackdrop className="pointer-events-none absolute inset-x-0 bottom-0 h-16 w-full" />
        </div>

        {/* Top Utility Controls Row */}
        <div className="relative z-10 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setShowCityModal(true)}
            aria-label={t.prayer.changeCityAria}
            className="smooth-press flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/20 bg-black/15 px-3 text-white"
          >
            <MapPin className="h-3.5 w-3.5 shrink-0 text-amber-200" />
            <span className="max-w-[140px] truncate whitespace-nowrap text-xs font-bold">
              {localizedLocation.cityName}
            </span>
          </button>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowCalendarModal(true)}
              aria-label={t.prayer.openCalendarAria}
              className="smooth-press flex min-h-[40px] items-center gap-1 whitespace-nowrap rounded-full border border-white/15 bg-black/15 px-2.5 text-xs font-semibold text-emerald-50"
            >
              <CalendarDays className="h-3.5 w-3.5 shrink-0 text-amber-200" />
              <span>{t.prayer.openCalendarBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => setSoundModalPrayerId(next.id)}
              aria-label={t.prayer.openSoundSettingsAria}
              className="smooth-press flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full border border-white/15 bg-black/15 text-emerald-50"
            >
              <Volume2 className="h-4 w-4 text-amber-200" />
            </button>

            <button
              type="button"
              onClick={() => setShowCalcModal(true)}
              aria-label={t.prayer.calcSettingsAria}
              className="smooth-press flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full border border-white/15 bg-black/15 text-emerald-50"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>

            {onOpenSettings && (
              <button
                type="button"
                onClick={onOpenSettings}
                aria-label={t.home.openSettingsAria}
                className="smooth-press flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full border border-white/15 bg-black/15 text-emerald-50"
              >
                <Settings className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Center Upcoming Prayer Focal Display */}
        <div className="relative z-10 mt-3 text-center">
          <div className="inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-emerald-100">
            <PrayerTimeIcon prayerId={next.id} className="h-4 w-4 text-amber-200" />
            <span>
              {next.label}
              {next.isTomorrowFajr ? ` (${locale === 'ar' ? 'غداً' : 'Tomorrow'})` : ''}
            </span>
          </div>

          <div className="tabular-nums mt-0.5 text-4xl font-bold tracking-tight text-white">
            {formatPrayerClockTime(next.time, settings.location.timeZone, locale)}
          </div>

          <div className="mt-1 flex items-center justify-center gap-1.5 text-xs text-emerald-100/90">
            <span>{t.prayer.upcomingCountdownLabel}</span>
            <span className="tabular-nums font-bold text-amber-200" dir="ltr">
              {formatCountdownHMS(next.remainingMs)}
            </span>
          </div>
        </div>
      </section>

      {/* Rounded Top Sheet Container overlapping the Hero slightly */}
      <div
        className="-mt-3 relative z-20 flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-3xl border-t"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Segmented Switch: Prayer Times vs Qibla Compass */}
        <div className="shrink-0 px-3.5 pt-3 pb-1">
          <div
            className="grid grid-cols-2 gap-1 rounded-xl p-1"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            <button
              type="button"
              onClick={() => setViewTab('schedule')}
              className="smooth-press min-h-[38px] whitespace-nowrap rounded-lg px-3 text-xs font-bold transition-colors"
              style={{
                backgroundColor: viewTab === 'schedule' ? 'var(--bg-surface)' : 'transparent',
                color: viewTab === 'schedule' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {t.prayer.scheduleTab}
            </button>
            <button
              type="button"
              onClick={() => setViewTab('qibla')}
              className="smooth-press min-h-[38px] whitespace-nowrap rounded-lg px-3 text-xs font-bold transition-colors"
              style={{
                backgroundColor: viewTab === 'qibla' ? 'var(--bg-surface)' : 'transparent',
                color: viewTab === 'qibla' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {t.prayer.qiblaTab}
            </button>
          </div>
        </div>

        {/* Scrollable Inner Content */}
        <div className="app-scroll flex-1 space-y-3.5 p-3.5 pt-2.5">
          {viewTab === 'schedule' ? (
            <>
              {/* Interactive Date Navigator (< Hijri · Gregorian >) */}
              <div
                className="flex items-center justify-between gap-2 rounded-2xl border px-2 py-1.5"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setDayOffset((d) => d - 1)}
                  aria-label={t.prayer.prevDayAria}
                  className="smooth-press flex min-h-[42px] min-w-[42px] shrink-0 items-center justify-center rounded-xl"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <PrevDayIcon className="h-5 w-5" />
                </button>

                <div className="min-w-0 flex-1 text-center">
                  <button
                    type="button"
                    onClick={() => setShowCalendarModal(true)}
                    aria-label={t.prayer.openCalendarAria}
                    className="smooth-press inline-flex max-w-full flex-col items-center justify-center rounded-xl px-2 py-0.5"
                  >
                    <span
                      className="inline-flex max-w-full items-center gap-1.5 truncate text-xs font-bold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <CalendarDays
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: 'var(--accent)' }}
                      />
                      <span className="truncate">
                        {formatHijriDate(selectedDate, settings.location.timeZone, locale)}
                      </span>
                    </span>
                    <span
                      className="mt-0.5 truncate text-[11px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {formatGregorianDate(selectedDate, settings.location.timeZone, locale)}
                    </span>
                  </button>
                  {dayOffset !== 0 && (
                    <div className="mt-0.5">
                      <button
                        type="button"
                        onClick={() => setDayOffset(0)}
                        className="text-[11px] font-bold underline"
                        style={{ color: 'var(--accent)' }}
                      >
                        {t.prayer.returnTodayBtn}
                      </button>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setDayOffset((d) => d + 1)}
                  aria-label={t.prayer.nextDayAria}
                  className="smooth-press flex min-h-[42px] min-w-[42px] shrink-0 items-center justify-center rounded-xl"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <NextDayIcon className="h-5 w-5" />
                </button>
              </div>

              {/* Prayer Schedule & Interactive Completion Checkboxes */}
              <section
                className="divide-y overflow-hidden rounded-2xl border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {DISPLAY_PRAYERS.map((pid) => {
                  const isUpcomingNow = dayOffset === 0 && !next.isTomorrowFajr && next.id === pid;
                  const offsetMin = settings.prayerOffsets[pid] || 0;
                  const prayerLabel = t.prayer.prayers[pid];
                  const obligatory = isObligatoryPrayer(pid);
                  const completed = obligatory
                    ? isPrayerCompletedOnDate(prayerLog, selectedDateKey, pid)
                    : false;

                  return (
                    <div
                      key={pid}
                      className="flex min-h-[56px] items-center justify-between gap-2 px-3.5 py-2"
                      style={{
                        backgroundColor: isUpcomingNow ? 'var(--accent-soft)' : 'transparent',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      {/* Start Side: Time-of-Day Icon + Prayer Name */}
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                          style={{
                            backgroundColor: isUpcomingNow ? 'var(--bg-surface)' : 'var(--bg-subtle)',
                            color: isUpcomingNow ? 'var(--accent)' : 'var(--text-secondary)',
                          }}
                        >
                          <PrayerTimeIcon prayerId={pid} className="h-[19px] w-[19px]" />
                        </span>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`truncate text-sm ${isUpcomingNow ? 'font-bold' : 'font-semibold'}`}
                              style={{
                                color: isUpcomingNow ? 'var(--accent)' : 'var(--text-primary)',
                              }}
                            >
                              {prayerLabel}
                            </span>
                            {offsetMin !== 0 && (
                              <span
                                className="tabular-nums text-[11px]"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                ({offsetMin > 0 ? `+${formatNum(offsetMin)}` : formatNum(offsetMin)}{' '}
                                {t.prayer.minuteUnitShort})
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* End Side: Clock Time + Adhan Sound Button + Obligatory Prayer Completion Checkbox */}
                      <div className="flex shrink-0 items-center gap-1">
                        <span
                          className={`tabular-nums text-sm ${isUpcomingNow ? 'font-bold' : 'font-semibold'}`}
                          style={{
                            color: isUpcomingNow ? 'var(--accent)' : 'var(--text-primary)',
                          }}
                        >
                          {formatPrayerClockTime(
                            selectedSchedule[pid],
                            settings.location.timeZone,
                            locale
                          )}
                        </span>

                        {(() => {
                          const soundId = resolvePrayerSoundId(settings, pid);
                          const soundTitle = t.prayer.adhanVoices[soundId].title;
                          return (
                            <button
                              type="button"
                              onClick={() => setSoundModalPrayerId(pid)}
                              aria-label={t.prayer.prayerSoundBtnAria(prayerLabel, soundTitle)}
                              className="smooth-press flex min-h-[40px] min-w-[38px] items-center justify-center rounded-xl"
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
                          );
                        })()}

                        {obligatory ? (
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={completed}
                            aria-label={t.prayer.markPrayedAria(prayerLabel, completed)}
                            onClick={() => handleTogglePrayerDone(pid)}
                            className="smooth-press flex min-h-[44px] min-w-[42px] items-center justify-center rounded-xl"
                          >
                            <span
                              className="flex h-6 w-6 items-center justify-center rounded-lg border-2 transition-colors"
                              style={{
                                backgroundColor: completed ? 'var(--accent)' : 'transparent',
                                borderColor: completed ? 'var(--accent)' : 'var(--border-strong)',
                                color: completed ? 'var(--accent-text)' : 'transparent',
                              }}
                            >
                              <Check className="h-3.5 w-3.5" strokeWidth={3} />
                            </span>
                          </button>
                        ) : (
                          <div
                            className="flex min-h-[44px] min-w-[42px] items-center justify-center text-[10px]"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            —
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Quiet Footer Bar: Tracker Count & Calculation Method */}
                <div
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[11px]"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span className="font-semibold" style={{ color: 'var(--accent)' }}>
                    {t.prayer.prayerTrackerSummary(
                      formatNum(completedCountOnDate),
                      formatNum(OBLIGATORY_PRAYER_IDS.length)
                    )}
                  </span>
                  <span className="truncate" style={{ color: 'var(--text-muted)' }}>
                    {methodLabel}
                  </span>
                </div>
              </section>

              {/* Mosque Mode (WakeLock) + Local Calendar (.ics) Card */}
              <section
                className="space-y-3 rounded-2xl border p-4"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: wakeLock.isActive ? 'var(--accent)' : 'var(--border-subtle)',
                }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold">{t.prayer.mosqueModeTitle}</h2>
                    <p
                      className="mt-1 text-xs leading-relaxed"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {t.prayer.mosqueModeDesc}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      if (wakeLock.isActive) {
                        wakeLock.release();
                      } else {
                        unlockAdhanAudio(getAdhanVoiceById(settings.adhanVoiceId).id);
                        wakeLock.acquire();
                      }
                    }}
                    className="smooth-press flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-bold"
                    style={{
                      backgroundColor: wakeLock.isActive ? 'var(--accent)' : 'var(--bg-subtle)',
                      color: wakeLock.isActive ? 'var(--accent-text)' : 'var(--text-primary)',
                    }}
                  >
                    <SunMedium className="h-4 w-4 shrink-0" />
                    <span>
                      {wakeLock.isActive ? t.prayer.mosqueActiveBtn : t.prayer.mosqueEnableBtn}
                    </span>
                  </button>
                </div>

                {/* Active Muezzin Quick Selector & Sample Row */}
                {(() => {
                  const defaultVoice = getAdhanVoiceById(settings.adhanVoiceId);
                  const locVoice = t.prayer.adhanVoices[defaultVoice.id];
                  const isSamplePlaying =
                    !activeAdhanPrayerId &&
                    adhanPlayback.voiceId === defaultVoice.id &&
                    adhanPlayback.isPlaying;

                  return (
                    <div
                      className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setSoundModalPrayerId(next.id)}
                        className="min-w-0 flex-1 text-start"
                      >
                        <div className="truncate text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                          {locVoice.title}
                        </div>
                        <div className="truncate text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                          {locVoice.subtitle}
                        </div>
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (isSamplePlaying) {
                              toggleAdhanPause(defaultVoice.id);
                            } else {
                              startAdhanPlayback(defaultVoice.id);
                            }
                          }}
                          aria-label={
                            isSamplePlaying
                              ? t.prayer.soundModal.stopPreviewAria(locVoice.title)
                              : t.prayer.soundModal.playPreviewAria(locVoice.title)
                          }
                          className="smooth-press flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl border"
                          style={{
                            backgroundColor: isSamplePlaying ? 'var(--accent)' : 'var(--bg-surface)',
                            borderColor: isSamplePlaying ? 'var(--accent)' : 'var(--border-strong)',
                            color: isSamplePlaying ? 'var(--accent-text)' : 'var(--accent)',
                          }}
                        >
                          {isSamplePlaying ? (
                            <Pause className="h-4 w-4" fill="currentColor" />
                          ) : (
                            <Play className="h-4 w-4" fill="currentColor" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setSoundModalPrayerId(next.id)}
                          className="smooth-press min-h-[38px] whitespace-nowrap rounded-xl border px-2.5 text-xs font-semibold"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-strong)',
                            color: 'var(--accent)',
                          }}
                        >
                          {t.prayer.openSoundSettingsBtn}
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {wakeLock.error && (
                  <p className="text-xs" style={{ color: 'var(--danger)' }}>
                    {wakeLock.error}
                  </p>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => launchAdhanAlert(next.id, true)}
                    className="smooth-press flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-semibold"
                    style={{
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Volume2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                    <span>{t.prayer.previewAdhanBtn}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowIcsModal(true)}
                    className="smooth-press flex min-h-[40px] items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-semibold"
                    style={{
                      borderColor: 'var(--border-strong)',
                      color: 'var(--accent)',
                    }}
                  >
                    <BellRing className="h-3.5 w-3.5 shrink-0" />
                    <span>{t.prayer.exportIcsBtn}</span>
                  </button>
                </div>
              </section>
            </>
          ) : (
            <QiblaCompass
              qiblaDegreesFromNorth={today.qiblaDegreesFromNorth}
              cityName={localizedLocation.cityName}
              latitude={settings.location.latitude}
              longitude={settings.location.longitude}
              isDefaultMakkahPreset={
                settings.location.cityId === 'makkah' && !settings.location.isCustomGps
              }
              gpsStatusMessage={gpsStatusMessage}
              now={now}
              onDetectGps={handleUseGps}
              onOpenCityModal={() => setShowCityModal(true)}
            />
          )}
        </div>
      </div>
      </div>

      {/* Active Adhan Full-Screen Alert Overlay with Authentic Muezzin Audio Controls */}
      {activeAdhanLabel && activeAdhanPrayerId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.prayer.adhanOverlay.dialogAria(activeAdhanLabel)}
          className="absolute inset-0 z-[60] flex flex-col items-center justify-center p-5 text-center"
          style={{ backgroundColor: 'var(--bg-canvas)' }}
        >
          <div
            className="w-full max-w-md rounded-3xl border p-5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--accent)',
            }}
          >
            <p className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
              {t.prayer.adhanOverlay.badge}
            </p>
            <h2 className="font-quran mt-2 text-3xl" dir="rtl">
              {t.prayer.adhanOverlay.takbir}
            </h2>
            <p className="mt-2 text-base font-bold">
              {t.prayer.adhanOverlay.itIsTimeFor(activeAdhanLabel, localizedLocation.cityName)}
            </p>

            {/* Live Muezzin Player & Voice Switcher */}
            {(() => {
              const configured = resolvePrayerSoundId(settings, activeAdhanPrayerId);
              const activeVoiceMeta = getAdhanVoiceById(
                adhanPlayback.voiceId ?? (configured === 'silent' ? settings.adhanVoiceId : configured)
              );
              const locVoice = t.prayer.adhanVoices[activeVoiceMeta.id];
              const isSilent = configured === 'silent' && !adhanPlayback.voiceId;
              const totalDur = adhanPlayback.durationSec || activeVoiceMeta.durationSec;
              const progressPct = Math.min(
                100,
                Math.max(0, ((adhanPlayback.currentTimeSec || 0) / Math.max(1, totalDur)) * 100)
              );

              return (
                <div
                  className="mt-4 space-y-2.5 rounded-2xl border p-3.5 text-start"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {isSilent ? (
                    <p className="text-center text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      {t.prayer.adhanOverlay.silentModeNotice}
                    </p>
                  ) : (
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-xs font-bold" style={{ color: 'var(--accent)' }}>
                          {t.prayer.adhanOverlay.playingByMuezzin(locVoice.title)}
                        </div>
                        <div className="truncate text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                          {locVoice.subtitle}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleAdhanPause(activeVoiceMeta.id)}
                        aria-label={
                          adhanPlayback.isPlaying
                            ? t.prayer.adhanOverlay.pauseAudioBtn
                            : t.prayer.adhanOverlay.resumeAudioBtn
                        }
                        className="smooth-press flex min-h-[42px] items-center gap-1.5 rounded-xl px-3 text-xs font-bold"
                        style={{
                          backgroundColor: 'var(--accent)',
                          color: 'var(--accent-text)',
                        }}
                      >
                        {adhanPlayback.isPlaying ? (
                          <>
                            <Pause className="h-3.5 w-3.5" fill="currentColor" />
                            <span>{t.prayer.adhanOverlay.pauseAudioBtn}</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5" fill="currentColor" />
                            <span>{t.prayer.adhanOverlay.resumeAudioBtn}</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}

                  {!isSilent && (
                    <div className="space-y-1">
                      <div
                        className="h-1.5 w-full overflow-hidden rounded-full"
                        style={{ backgroundColor: 'var(--border-subtle)' }}
                      >
                        <div
                          className="h-full rounded-full transition-transform duration-150"
                          style={{
                            width: `${progressPct}%`,
                            backgroundColor: 'var(--accent)',
                          }}
                        />
                      </div>
                      <div
                        className="tabular-nums flex items-center justify-between text-[11px] font-semibold"
                        style={{ color: 'var(--text-muted)' }}
                        dir="ltr"
                      >
                        <span>{formatAudioTimeMMSS(adhanPlayback.currentTimeSec)}</span>
                        <span>{formatAudioTimeMMSS(totalDur)}</span>
                      </div>
                    </div>
                  )}

                  {adhanPlayback.error === 'autoplay_blocked' && (
                    <p className="text-center text-[11px] font-semibold" style={{ color: 'var(--accent)' }}>
                      {t.prayer.adhanOverlay.autoplayBlockedHint}
                    </p>
                  )}

                  {/* Quick Muezzin Voice Switcher */}
                  <div className="flex items-center gap-2 pt-0.5">
                    <label
                      htmlFor="overlay-muezzin-select"
                      className="shrink-0 text-[11px] font-semibold"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {t.prayer.adhanOverlay.changeVoiceLabel}
                    </label>
                    <select
                      id="overlay-muezzin-select"
                      value={activeVoiceMeta.id}
                      onChange={(e) => {
                        const nextVoice = e.target.value as AdhanVoiceId;
                        updateSettings({
                          adhanVoiceId: nextVoice,
                          prayerSounds: {
                            ...(settings.prayerSounds ?? {}),
                            [activeAdhanPrayerId]: nextVoice,
                          },
                        });
                        startAdhanPlayback(nextVoice);
                      }}
                      className="min-h-[36px] min-w-0 flex-1 rounded-xl border px-2.5 text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {ADHAN_VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {t.prayer.adhanVoices[v.id].title}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })()}

            <p
              className="font-quran mt-3.5 text-sm leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
              dir="rtl"
            >
              {t.prayer.adhanOverlay.duaText}
            </p>
            <button
              type="button"
              onClick={() => {
                stopAdhanPlayback();
                setActiveAdhanPrayerId(null);
              }}
              className="smooth-press mt-4 min-h-[48px] w-full rounded-xl text-sm font-bold"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-text)',
              }}
            >
              {t.prayer.adhanOverlay.dismissBtn}
            </button>
          </div>
        </div>
      )}

      {/* Interactive Hijri & Gregorian Location-Aware Prayer Calendar Modal */}
      <div
        inert={
          Boolean(soundModalPrayerId !== null || showCityModal || activeAdhanPrayerId !== null) ||
          undefined
        }
      >
        <PrayerCalendarModal
          isOpen={showCalendarModal}
          now={now}
          selectedDate={selectedDate}
          upcomingPrayerId={next.id}
          isTomorrowFajr={next.isTomorrowFajr}
          prayerLog={prayerLog}
          onSelectDate={handleSelectCalendarDate}
          onTogglePrayerDone={handleTogglePrayerDoneOnDate}
          onOpenSoundModal={(pid) => setSoundModalPrayerId(pid)}
          onOpenCityModal={() => setShowCityModal(true)}
          onClose={() => setShowCalendarModal(false)}
        />
      </div>

      {/* Per-Prayer Adhan Sound & Muezzin Voice Settings Modal */}
      <AdhanSoundModal
        isOpen={soundModalPrayerId !== null}
        initialPrayerId={soundModalPrayerId ?? next.id}
        onClose={() => setSoundModalPrayerId(null)}
        onPreviewFullOverlay={(pid) => launchAdhanAlert(pid, true)}
      />

      {/* Offline City & GPS Selection Modal */}
      {showCityModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.prayer.cityModal.dialogAria}
          className="absolute inset-0 z-50 flex flex-col"
          style={{ backgroundColor: 'var(--bg-canvas)' }}
        >
          <div
            className="flex h-14 shrink-0 items-center justify-between border-b px-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <h2 className="text-base font-bold">{t.prayer.cityModal.title}</h2>
            <button
              type="button"
              onClick={() => setShowCityModal(false)}
              aria-label={t.prayer.cityModal.closeAria}
              className="smooth-press flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="app-scroll flex-1 space-y-3.5 p-3.5">
            <button
              type="button"
              onClick={handleUseGps}
              className="smooth-press flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-text)',
              }}
            >
              <LocateFixed className="h-4 w-4 shrink-0" />
              <span className="truncate">{t.prayer.cityModal.useGpsBtn}</span>
            </button>

            {gpsStatusMessage && (
              <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                {gpsStatusMessage}
              </p>
            )}

            <div>
              <label htmlFor="offline-city-search" className="sr-only">
                {t.prayer.cityModal.searchSr}
              </label>
              <input
                id="offline-city-search"
                type="search"
                value={cityQuery}
                onChange={(e) => setCityQuery(e.target.value)}
                placeholder={t.prayer.cityModal.searchPlaceholder}
                className="w-full rounded-xl border px-3.5 py-2.5 text-base"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            <div
              className="divide-y rounded-2xl border"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {filteredCities.map((city) => {
                const selected = settings.location.cityId === city.id;
                const locCity = t.prayer.cities[city.id];
                const dispName = locCity?.name ?? city.name;
                const dispCountry = locCity?.country ?? city.country;
                return (
                  <button
                    key={city.id}
                    type="button"
                    onClick={() => handleSelectOfflineCity(city)}
                    className="flex min-h-[54px] w-full items-center justify-between px-4 py-2 text-start"
                    style={{
                      backgroundColor: selected ? 'var(--accent-soft)' : 'transparent',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div>
                      <div className="text-sm font-bold">{dispName}</div>
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {dispCountry}
                      </div>
                    </div>
                    <span
                      className="tabular-nums text-xs"
                      style={{ color: 'var(--text-secondary)' }}
                      dir="ltr"
                    >
                      {city.latitude.toFixed(2)}°, {city.longitude.toFixed(2)}°
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Manual Coordinates Form */}
            <form
              onSubmit={handleSaveManualCoords}
              className="space-y-2.5 rounded-2xl border p-3.5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <h3 className="text-xs font-bold">{t.prayer.cityModal.manualTitle}</h3>
              <input
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder={t.prayer.cityModal.manualNamePlaceholder}
                aria-label={t.prayer.cityModal.manualNameAria}
                className="w-full rounded-xl border px-3 py-2 text-base"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="any"
                  value={manualLat}
                  onChange={(e) => setManualLat(e.target.value)}
                  placeholder={t.prayer.cityModal.latPlaceholder}
                  aria-label={t.prayer.cityModal.latAria}
                  className="tabular-nums rounded-xl border px-3 py-2 text-base"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                />
                <input
                  type="number"
                  step="any"
                  value={manualLng}
                  onChange={(e) => setManualLng(e.target.value)}
                  placeholder={t.prayer.cityModal.lngPlaceholder}
                  aria-label={t.prayer.cityModal.lngAria}
                  className="tabular-nums rounded-xl border px-3 py-2 text-base"
                  style={{
                    backgroundColor: 'var(--bg-canvas)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
              <button
                type="submit"
                className="smooth-press min-h-[42px] w-full rounded-xl border text-xs font-bold"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                {t.prayer.cityModal.saveManualBtn}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Jurisprudential Calculation Method, Madhab & Minute Offsets Modal */}
      {showCalcModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.prayer.calcModal.dialogAria}
          className="absolute inset-0 z-40 flex flex-col"
          style={{ backgroundColor: 'var(--bg-canvas)' }}
        >
          <div
            className="flex h-14 shrink-0 items-center justify-between border-b px-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <h2 className="text-base font-bold">{t.prayer.calcModal.title}</h2>
            <button
              type="button"
              onClick={() => setShowCalcModal(false)}
              aria-label={t.prayer.calcModal.closeAria}
              className="smooth-press flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="app-scroll flex-1 space-y-4 p-4">
            {/* Calculation Methods */}
            <div
              className="rounded-2xl border p-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <label htmlFor="calc-method-select" className="block text-sm font-bold">
                {t.prayer.calcModal.methodLabel}
              </label>
              <select
                id="calc-method-select"
                value={settings.calculationMethod}
                onChange={(e) =>
                  updateSettings({ calculationMethod: e.target.value as CalculationMethodId })
                }
                className="mt-2 w-full rounded-xl border px-3 py-2.5 text-base"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                {CALCULATION_METHODS.map((m) => {
                  const locMethod = t.prayer.methods[m.id];
                  return (
                    <option key={m.id} value={m.id}>
                      {locMethod?.label ?? m.label}
                    </option>
                  );
                })}
              </select>
            </div>

            {/* Asr Madhab */}
            <div
              className="rounded-2xl border p-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <span className="block text-sm font-bold">{t.prayer.calcModal.asrMadhabTitle}</span>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                {(['Shafi', 'Hanafi'] as MadhabId[]).map((mId) => {
                  const active = settings.madhab === mId;
                  return (
                    <button
                      key={mId}
                      type="button"
                      onClick={() => updateSettings({ madhab: mId })}
                      className="smooth-press min-h-[44px] rounded-xl border px-2 text-xs font-semibold"
                      style={{
                        backgroundColor: active ? 'var(--accent)' : 'var(--bg-subtle)',
                        borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                        color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                      }}
                    >
                      {t.prayer.madhabShort[mId]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Manual Minute Offsets (+/- per prayer) */}
            <div
              className="rounded-2xl border p-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold">{t.prayer.calcModal.offsetsTitle}</h3>
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({
                      prayerOffsets: {
                        fajr: 0,
                        sunrise: 0,
                        dhuhr: 0,
                        asr: 0,
                        maghrib: 0,
                        isha: 0,
                      },
                    })
                  }
                  className="text-xs font-semibold"
                  style={{ color: 'var(--accent)' }}
                >
                  {t.prayer.calcModal.resetAllBtn}
                </button>
              </div>
              <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                {t.prayer.calcModal.offsetsDesc}
              </p>

              <div className="mt-3 space-y-2">
                {DISPLAY_PRAYERS.map((pid) => {
                  const val = settings.prayerOffsets[pid] || 0;
                  const pLabel = t.prayer.prayers[pid];
                  return (
                    <div
                      key={pid}
                      className="flex items-center justify-between rounded-xl border px-3 py-2"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <span className="text-xs font-semibold">{pLabel}</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleOffsetChange(pid, -1)}
                          aria-label={t.prayer.calcModal.decreaseMinAria(pLabel)}
                          className="smooth-press flex h-9 w-9 items-center justify-center rounded-lg border text-sm font-bold"
                          style={{ borderColor: 'var(--border-strong)' }}
                        >
                          −
                        </button>
                        <span className="tabular-nums min-w-[52px] text-center text-xs font-bold">
                          {val > 0 ? `+${formatNum(val)}` : formatNum(val)} {t.prayer.minuteUnitShort}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOffsetChange(pid, 1)}
                          aria-label={t.prayer.calcModal.increaseMinAria(pLabel)}
                          className="smooth-press flex h-9 w-9 items-center justify-center rounded-lg border text-sm font-bold"
                          style={{ borderColor: 'var(--border-strong)' }}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Local .ics Calendar Alarm Modal */}
      <IcsModal
        isOpen={showIcsModal}
        settings={settings}
        onClose={() => setShowIcsModal(false)}
      />
    </div>
  );
};
