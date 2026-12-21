import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Compass,
  Disc,
  Headphones,
  Heart,
  HeartHandshake,
  MapPin,
  Moon,
  QrCode,
  Settings,
  Share2,
  Sun,
} from 'lucide-react';
import type { AppTheme, KhatmahPlan, ReadingPosition } from '../../types/domain';
import { useAppSettings } from '../../hooks/useAppSettings';
import { useQuranData } from '../../hooks/useQuranData';
import { formatSurahName, resolveLocalizedLocation } from '../../i18n';
import {
  createDefaultKhatmah,
  DEFAULT_READING_POSITION,
  loadAdhkarDaily,
  loadKhatmah,
  loadReadingPosition,
  loadTasbihDaily,
} from '../../db/database';
import {
  computeNextObligatoryPrayer,
  formatCountdownHMS,
  formatPrayerClockTime,
  getTodayFajrTime,
} from '../../lib/prayerEngine';
import {
  formatGregorianDate,
  formatHijriDate,
  getEffectiveDayKey,
} from '../../lib/dateUtils';
import { computeKhatmahMetrics } from '../../lib/khatmahLogic';
import {
  countCompletedPrayersOnDate,
  loadPrayerCompletionMap,
  OBLIGATORY_PRAYER_IDS,
} from '../../lib/prayerTracker';
import {
  MosqueHorizonBackdrop,
  PrayerTimeIcon,
  RouhEmblem,
} from '../common/PrayerIcons';
import { SmartInstallOrOfflineCard } from '../common/SmartInstallOrOfflineCard';
import { ShareAppModal } from '../common/ShareAppModal';

export interface HomeNavigationActions {
  onOpenQuran: () => void;
  onContinueQuran: () => void;
  onOpenQuranFavorites: () => void;
  onOpenQuranKhatmah: () => void;
  onOpenListen: () => void;
  onOpenAdhkar: () => void;
  onOpenTasbih: () => void;
  onOpenPrayerSchedule: () => void;
  onOpenQibla: () => void;
  onOpenCityPicker: () => void;
  onOpenSettings: () => void;
}

const THEME_ORDER: AppTheme[] = ['cream', 'emerald', 'dark', 'amoled'];

export const HomeScreen: React.FC<HomeNavigationActions> = ({
  onOpenQuran,
  onContinueQuran,
  onOpenQuranFavorites,
  onOpenQuranKhatmah,
  onOpenListen,
  onOpenAdhkar,
  onOpenTasbih,
  onOpenPrayerSchedule,
  onOpenQibla,
  onOpenCityPicker,
  onOpenSettings,
}) => {
  const { settings, resolvedTheme, locale, isRtl, t, formatNum, setTheme, dbRevision } =
    useAppSettings();
  const { surahs } = useQuranData();

  const [now, setNow] = useState<Date>(() => new Date());
  const [readingPos, setReadingPos] = useState<ReadingPosition>(DEFAULT_READING_POSITION);
  const [khatmah, setKhatmah] = useState<KhatmahPlan>(() => createDefaultKhatmah());
  const [adhkarCompletedCats, setAdhkarCompletedCats] = useState<number>(0);
  const [tasbihTodayCount, setTasbihTodayCount] = useState<number>(0);
  const [prayersDoneCount, setPrayersDoneCount] = useState<number>(0);
  const [showShareModal, setShowShareModal] = useState<boolean>(false);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const todayKey = useMemo(() => {
    const fajr = settings.dayBoundary === 'fajr' ? getTodayFajrTime(settings, now) : null;
    return getEffectiveDayKey(now, settings.dayBoundary, fajr);
  }, [settings, now]);

  useEffect(() => {
    let active = true;
    const prayerMap = loadPrayerCompletionMap();
    setPrayersDoneCount(countCompletedPrayersOnDate(prayerMap, todayKey));

    Promise.all([
      loadReadingPosition(),
      loadKhatmah(),
      loadAdhkarDaily(todayKey),
      loadTasbihDaily(todayKey),
    ])
      .then(([pos, kh, adhkarRec, tasbihRec]) => {
        if (!active) return;
        setReadingPos(pos);
        setKhatmah(kh);
        setAdhkarCompletedCats(adhkarRec.completedCategories.length);
        setTasbihTodayCount(tasbihRec.count);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [todayKey, dbRevision]);

  const localizedLocation = useMemo(
    () => resolveLocalizedLocation(settings.location, t),
    [settings.location, t]
  );

  const { next } = useMemo(
    () => computeNextObligatoryPrayer(now, settings, t.prayer.prayers),
    [now, settings, t.prayer.prayers]
  );

  const khatmahMetrics = useMemo(
    () => computeKhatmahMetrics(khatmah, todayKey),
    [khatmah, todayKey]
  );

  const lastReadSurahName = useMemo(() => {
    const found = surahs.find((s) => s.number === readingPos.surahNumber);
    if (!found) {
      return locale === 'ar' ? 'سُورَةُ ٱلْفَاتِحَةِ' : 'Surah Al-Fatihah';
    }
    return formatSurahName(found.name, found.englishName, locale);
  }, [surahs, readingPos.surahNumber, locale]);

  const handleCycleTheme = () => {
    const idx = THEME_ORDER.indexOf(resolvedTheme);
    const nextTheme = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    setTheme(nextTheme);
  };

  const ForwardArrow = isRtl ? ArrowLeft : ArrowRight;

  const quickItems = [
    {
      id: 'quran',
      label: t.home.quickLinks.quran,
      Icon: BookOpen,
      onClick: onOpenQuran,
    },
    {
      id: 'adhkar',
      label: t.home.quickLinks.adhkar,
      Icon: HeartHandshake,
      onClick: onOpenAdhkar,
    },
    {
      id: 'qibla',
      label: t.home.quickLinks.qibla,
      Icon: Compass,
      onClick: onOpenQibla,
    },
    {
      id: 'tasbih',
      label: t.home.quickLinks.tasbih,
      Icon: Disc,
      onClick: onOpenTasbih,
    },
    {
      id: 'favorites',
      label: t.home.quickLinks.favorites,
      Icon: Bookmark,
      onClick: onOpenQuranFavorites,
    },
    {
      id: 'share',
      label: locale === 'ar' ? 'شارك التطبيق' : 'Share App',
      Icon: Share2,
      onClick: () => setShowShareModal(true),
    },
  ];

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Clean Single-Row Top Bar */}
      <header
        className="flex h-[54px] shrink-0 items-center justify-between gap-3 border-b px-3.5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span style={{ color: 'var(--accent)' }}>
            <RouhEmblem className="h-6 w-6 shrink-0" />
          </span>
          <h1 className="whitespace-nowrap text-lg font-bold tracking-tight">
            {t.meta.appName}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onOpenCityPicker}
            aria-label={t.prayer.changeCityAria}
            className="smooth-press flex min-h-[42px] items-center gap-1.5 rounded-xl px-2.5"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <MapPin className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <span className="max-w-[118px] truncate whitespace-nowrap text-xs font-semibold">
              {localizedLocation.cityName}
            </span>
          </button>

          <button
            type="button"
            onClick={handleCycleTheme}
            aria-label={t.home.cycleThemeAria}
            className="smooth-press flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl"
            style={{ color: 'var(--text-secondary)' }}
          >
            {resolvedTheme === 'cream' ? (
              <Moon className="h-[18px] w-[18px]" />
            ) : (
              <Sun className="h-[18px] w-[18px]" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            aria-label={locale === 'ar' ? 'شارك التطبيق واكسب الأجر' : 'Share App'}
            className="smooth-press flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl"
            style={{ color: 'var(--accent)' }}
          >
            <Share2 className="h-[18px] w-[18px]" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={t.home.openSettingsAria}
            className="smooth-press flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl"
            style={{ color: 'var(--text-secondary)' }}
          >
            <Settings className="h-[18px] w-[18px]" />
          </button>
        </div>
      </header>

      {/* Scrollable Sanctuary Content */}
      <div className="app-scroll flex-1 space-y-4 p-3.5">
        {/* 1. Dominant Visual Anchor: Luminous Emerald Prayer Sanctuary Hero */}
        <section
          className="relative overflow-hidden rounded-3xl text-white shadow-sm"
          style={{
            background: 'linear-gradient(145deg, #0A4A39 0%, #0F6A52 55%, #168366 100%)',
          }}
        >
          <div className="text-black/15">
            <MosqueHorizonBackdrop className="pointer-events-none absolute inset-x-0 bottom-10 h-20 w-full" />
          </div>

          <div className="relative z-10 p-4 pb-3.5">
            {/* Hijri & Gregorian Date Line (Clean unboxed metadata) */}
            <div className="flex items-center justify-between gap-2 text-xs text-emerald-50/90">
              <span className="truncate font-medium">
                {formatHijriDate(now, settings.location.timeZone, locale)}
              </span>
              <span className="shrink-0 text-[11px] text-emerald-100/75">
                {formatGregorianDate(now, settings.location.timeZone, locale)}
              </span>
            </div>

            {/* Center Prayer Time + Rouh Emblem */}
            <div className="mt-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-sm font-semibold text-emerald-100">
                  <PrayerTimeIcon prayerId={next.id} className="h-4 w-4 shrink-0 text-amber-200" />
                  <span>{next.label}</span>
                </div>

                <div className="tabular-nums mt-0.5 text-4xl font-bold tracking-tight text-white">
                  {formatPrayerClockTime(next.time, settings.location.timeZone, locale)}
                </div>

                <div className="mt-1.5 flex items-center gap-1.5 text-xs text-emerald-100/90">
                  <span>{t.prayer.upcomingCountdownLabel}</span>
                  <span
                    className="tabular-nums font-bold text-amber-200"
                    dir="ltr"
                  >
                    {formatCountdownHMS(next.remainingMs)}
                  </span>
                </div>
              </div>

              {/* Signature Rouh Architectural Mark */}
              <div className="flex shrink-0 flex-col items-center justify-center ps-2 text-center">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-amber-200">
                  <RouhEmblem className="h-10 w-10" />
                </div>
                <span className="mt-1.5 text-sm font-bold tracking-wide text-white">
                  {t.meta.appName}
                </span>
              </div>
            </div>
          </div>

          {/* Direct Footer Action inside Hero */}
          <button
            type="button"
            onClick={onOpenPrayerSchedule}
            className="smooth-press relative z-10 flex min-h-[44px] w-full items-center justify-between border-t border-white/15 bg-black/15 px-4 text-xs font-semibold text-emerald-50"
          >
            <span>{t.home.morePrayerTimesBtn}</span>
            <ForwardArrow className="h-4 w-4 shrink-0 text-amber-200" />
          </button>
        </section>

        {/* 2. Six-Icon Quick Access Worship Hub */}
        <section aria-label={t.home.quickAccessTitle}>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {quickItems.map(({ id, label, Icon, onClick }) => (
              <button
                key={id}
                type="button"
                onClick={onClick}
                className="smooth-press flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-2xl border px-1 py-2.5 text-center"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent)',
                  }}
                >
                  <Icon className="h-5 w-5" strokeWidth={2} />
                </span>
                <span
                  className="max-w-full truncate whitespace-nowrap text-[11px] font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {label}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* 2.5 Listen to Quran Continuous Player Entry Banner */}
        <button
          type="button"
          onClick={onOpenListen}
          className="smooth-press flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-start"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              <Headphones className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                {locale === 'ar' ? 'استماع القرآن — مكتبة القراء' : 'Listen to Quran — Audio Library'}
              </div>
              <div className="mt-0.5 truncate text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                {locale === 'ar'
                  ? 'أكثر من 246 قارئاً وتلاوات الحرم المكي مع التنزيل أوفلاين'
                  : '246+ reciters, Haramain archives & offline full surah downloads'}
              </div>
            </div>
          </div>
          <ForwardArrow className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
        </button>

        {/* 2.6 Smart Install App Button (!isStandalone) OR Offline Mode & Sync Button (isStandalone) */}
        <SmartInstallOrOfflineCard />

        {/* 3. Continue Quran Reading & Khatmah Card */}
        <section
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                {t.home.readingCardTitle}
              </h2>
              <p className="mt-1 truncate text-xs" style={{ color: 'var(--text-secondary)' }}>
                {t.home.lastReadMeta(lastReadSurahName, formatNum(readingPos.page || 1))}
              </p>
            </div>
            <span
              className="tabular-nums shrink-0 text-xs font-bold"
              style={{ color: 'var(--accent)' }}
            >
              {formatNum(khatmahMetrics.progressPercent)}%
            </span>
          </div>

          {/* Clean Progress Bar */}
          <div
            className="mt-3 h-2 w-full overflow-hidden rounded-full"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            <div
              className="h-full rounded-full transition-transform duration-200"
              style={{
                width: `${Math.min(100, Math.max(3, khatmahMetrics.progressPercent))}%`,
                backgroundColor: 'var(--accent)',
              }}
            />
          </div>

          <p className="mt-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {t.home.khatmahProgressMeta(
              formatNum(khatmahMetrics.progressPercent),
              formatNum(khatmahMetrics.dailyWirdPages)
            )}
          </p>

          <div className="mt-3.5 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={onContinueQuran}
              className="smooth-press flex min-h-[44px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-bold"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-text)',
              }}
            >
              <BookOpen className="h-4 w-4 shrink-0" />
              <span>{t.home.continueReadingBtn}</span>
            </button>

            <button
              type="button"
              onClick={onOpenQuranKhatmah}
              className="smooth-press flex min-h-[44px] items-center justify-center whitespace-nowrap rounded-xl border px-3 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              {t.home.openKhatmahBtn}
            </button>
          </div>
        </section>

        {/* 4. Today's Devotion Summary (Hairline-divided single surface, zero nested cards) */}
        <section
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <h2 className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
            {t.home.todaySummaryTitle}
          </h2>

          <div
            className="mt-3 grid grid-cols-3 divide-x rtl:divide-x-reverse"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={onOpenPrayerSchedule}
              className="smooth-press flex min-h-[54px] flex-col items-center justify-center px-2 text-center"
            >
              <span
                className="tabular-nums text-lg font-bold"
                style={{ color: 'var(--accent)' }}
              >
                {t.home.prayersDoneValue(
                  formatNum(prayersDoneCount),
                  formatNum(OBLIGATORY_PRAYER_IDS.length)
                )}
              </span>
              <span
                className="mt-0.5 max-w-full truncate text-[11px]"
                style={{ color: 'var(--text-muted)' }}
              >
                {t.home.prayersDoneLabel}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenAdhkar}
              className="smooth-press flex min-h-[54px] flex-col items-center justify-center px-2 text-center"
            >
              <span
                className="tabular-nums text-lg font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                {t.home.adhkarDoneValue(formatNum(adhkarCompletedCats), formatNum(8))}
              </span>
              <span
                className="mt-0.5 max-w-full truncate text-[11px]"
                style={{ color: 'var(--text-muted)' }}
              >
                {t.home.adhkarDoneLabel}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenTasbih}
              className="smooth-press flex min-h-[54px] flex-col items-center justify-center px-2 text-center"
            >
              <span
                className="tabular-nums text-lg font-bold"
                style={{ color: 'var(--text-primary)' }}
              >
                {t.home.tasbihTodayValue(formatNum(tasbihTodayCount))}
              </span>
              <span
                className="mt-0.5 max-w-full truncate text-[11px]"
                style={{ color: 'var(--text-muted)' }}
              >
                {t.home.tasbihTodayLabel}
              </span>
            </button>
          </div>
        </section>

        {/* 4.5 Sadaqah Jariyah: Share App & Earn Reward Card */}
        <button
          type="button"
          onClick={() => setShowShareModal(true)}
          className="smooth-press flex w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-start"
          style={{
            backgroundColor: 'var(--gold-soft)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--accent)',
              }}
            >
              <Heart className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                {locale === 'ar' ? 'شارك التطبيق واكسب الأجر' : 'Share Rouh & Earn Reward'}
              </div>
              <div className="mt-0.5 truncate text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                {locale === 'ar'
                  ? '«مَنْ دَلَّ عَلَى خَيْرٍ فَلَهُ مِثْلُ أَجْرِ فَاعِلِهِ»'
                  : '“Whoever guides to goodness gets the same reward”'}
              </div>
            </div>
          </div>
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-text)',
            }}
          >
            <QrCode className="h-4 w-4" />
          </span>
        </button>

        {/* Quiet Forever-Ad-Free Sanctuary Pledge */}
        <p className="pb-2 text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {t.home.adFreePledge}
        </p>
      </div>

      <ShareAppModal isOpen={showShareModal} onClose={() => setShowShareModal(false)} />
    </div>
  );
};
