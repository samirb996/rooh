import {
  CalculationMethod,
  CalculationParameters,
  Coordinates,
  Madhab,
  PrayerTimes,
  Qibla,
} from 'adhan';
import type {
  AppSettings,
  CalculationMethodId,
  MadhabId,
  PrayerMinuteOffsets,
} from '../types/domain';
import { toWesternDigits } from './dateUtils';

export type PrayerId = 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export interface CalculationMethodMeta {
  id: CalculationMethodId;
  label: string;
  description: string;
}

export const CALCULATION_METHODS: CalculationMethodMeta[] = [
  { id: 'UmmAlQura', label: 'أم القرى — مكة المكرمة', description: 'المعتمدة في المملكة العربية السعودية والخليج' },
  { id: 'MuslimWorldLeague', label: 'رابطة العالم الإسلامي', description: 'الفجر 18° والعشاء 17° — واسعة الانتشار عالمياً' },
  { id: 'Dubai', label: 'الهيئة العامة للشؤون الإسلامية — الإمارات', description: 'الفجر 18.2° والعشاء 18.2°' },
  { id: 'Egyptian', label: 'الهيئة المصرية العامة للمساحة', description: 'الفجر 19.5° والعشاء 17.5°' },
  { id: 'Qatar', label: 'دار التقويم القطري — قطر', description: 'الفجر 18° والعشاء 90 دقيقة' },
  { id: 'Kuwait', label: 'دولة الكويت', description: 'الفجر 18° والعشاء 17.5°' },
  { id: 'Karachi', label: 'جامعة العلوم الإسلامية — كراتشي', description: 'الفجر 18° والعشاء 18°' },
  { id: 'NorthAmerica', label: 'الجمعية الإسلامية لأمريكا الشمالية (ISNA)', description: 'الفجر 15° والعشاء 15°' },
];

export const PRAYER_LABELS: Record<PrayerId, string> = {
  fajr: 'الفجر',
  sunrise: 'الشروق',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
};

export function buildCalculationParams(
  methodId: CalculationMethodId,
  madhab: MadhabId,
  offsets: PrayerMinuteOffsets
): CalculationParameters {
  let params: CalculationParameters;
  switch (methodId) {
    case 'UmmAlQura':
      params = CalculationMethod.UmmAlQura();
      break;
    case 'MuslimWorldLeague':
      params = CalculationMethod.MuslimWorldLeague();
      break;
    case 'Dubai':
      params = CalculationMethod.Dubai();
      break;
    case 'Egyptian':
      params = CalculationMethod.Egyptian();
      break;
    case 'Qatar':
      params = CalculationMethod.Qatar();
      break;
    case 'Kuwait':
      params = CalculationMethod.Kuwait();
      break;
    case 'Karachi':
      params = CalculationMethod.Karachi();
      break;
    case 'NorthAmerica':
      params = CalculationMethod.NorthAmerica();
      break;
    default:
      params = CalculationMethod.UmmAlQura();
  }

  params.madhab = madhab === 'Hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  params.adjustments.fajr = offsets.fajr || 0;
  params.adjustments.sunrise = offsets.sunrise || 0;
  params.adjustments.dhuhr = offsets.dhuhr || 0;
  params.adjustments.asr = offsets.asr || 0;
  params.adjustments.maghrib = offsets.maghrib || 0;
  params.adjustments.isha = offsets.isha || 0;

  return params;
}

/**
 * Extracts the civil calendar date (year, month, day) in the target IANA timeZone
 * so `adhan`'s `PrayerTimes` computes for the exact local day at that city even if
 * the user's browser OS is set to a different timezone.
 */
function toCityDateInstance(instant: Date, timeZone?: string): Date {
  if (!timeZone) return instant;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(instant);
    const year = Number(parts.find((p) => p.type === 'year')?.value);
    const month = Number(parts.find((p) => p.type === 'month')?.value);
    const day = Number(parts.find((p) => p.type === 'day')?.value);
    if (year && month && day) {
      return new Date(year, month - 1, day, 12, 0, 0);
    }
  } catch {
    // Fallback if invalid IANA string
  }
  return instant;
}

export interface DailyPrayerSchedule {
  fajr: Date;
  sunrise: Date;
  dhuhr: Date;
  asr: Date;
  maghrib: Date;
  isha: Date;
  qiblaDegreesFromNorth: number;
}

export function computeDailyPrayerSchedule(
  date: Date,
  latitude: number,
  longitude: number,
  methodId: CalculationMethodId,
  madhab: MadhabId,
  offsets: PrayerMinuteOffsets,
  timeZone?: string
): DailyPrayerSchedule {
  const coords = new Coordinates(latitude, longitude);
  const params = buildCalculationParams(methodId, madhab, offsets);
  const targetCivilDate = toCityDateInstance(date, timeZone);
  const times = new PrayerTimes(coords, targetCivilDate, params);
  const qiblaRaw = Qibla(coords);
  const normalizedQibla = ((qiblaRaw % 360) + 360) % 360;

  return {
    fajr: times.fajr,
    sunrise: times.sunrise,
    dhuhr: times.dhuhr,
    asr: times.asr,
    maghrib: times.maghrib,
    isha: times.isha,
    qiblaDegreesFromNorth: Math.round(normalizedQibla * 10) / 10,
  };
}

export function getTodayFajrTime(settings: AppSettings, now: Date = new Date()): Date {
  const schedule = computeDailyPrayerSchedule(
    now,
    settings.location.latitude,
    settings.location.longitude,
    settings.calculationMethod,
    settings.madhab,
    settings.prayerOffsets,
    settings.location.timeZone
  );
  return schedule.fajr;
}

export interface NextPrayerInfo {
  id: PrayerId;
  label: string;
  time: Date;
  remainingMs: number;
  isTomorrowFajr: boolean;
}

const OBLIGATORY_ORDER: PrayerId[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

export function computeNextObligatoryPrayer(
  now: Date,
  settings: AppSettings,
  customPrayerLabels?: Record<PrayerId, string>
): { today: DailyPrayerSchedule; next: NextPrayerInfo } {
  const labels = customPrayerLabels ?? PRAYER_LABELS;
  const tz = settings.location.timeZone;
  const today = computeDailyPrayerSchedule(
    now,
    settings.location.latitude,
    settings.location.longitude,
    settings.calculationMethod,
    settings.madhab,
    settings.prayerOffsets,
    tz
  );

  for (const id of OBLIGATORY_ORDER) {
    const t = today[id];
    if (t.getTime() > now.getTime()) {
      return {
        today,
        next: {
          id,
          label: labels[id],
          time: t,
          remainingMs: t.getTime() - now.getTime(),
          isTomorrowFajr: false,
        },
      };
    }
  }

  // Past Isha: next obligatory prayer is tomorrow's Fajr in that city's timezone
  const tomorrowInstant = new Date(now.getTime() + 24 * 3600 * 1000);
  const tomorrow = computeDailyPrayerSchedule(
    tomorrowInstant,
    settings.location.latitude,
    settings.location.longitude,
    settings.calculationMethod,
    settings.madhab,
    settings.prayerOffsets,
    tz
  );

  return {
    today,
    next: {
      id: 'fajr',
      label: labels.fajr,
      time: tomorrow.fajr,
      remainingMs: Math.max(0, tomorrow.fajr.getTime() - now.getTime()),
      isTomorrowFajr: true,
    },
  };
}

export function formatPrayerClockTime(
  date: Date,
  timeZone?: string,
  locale = 'ar'
): string {
  const clockLocale = locale === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US';
  try {
    return toWesternDigits(
      new Intl.DateTimeFormat(clockLocale, {
        timeZone: timeZone || undefined,
        numberingSystem: 'latn',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(date)
    );
  } catch {
    return toWesternDigits(
      new Intl.DateTimeFormat(clockLocale, {
        numberingSystem: 'latn',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(date)
    );
  }
}

export function formatCountdownHMS(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}
