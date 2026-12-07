import type { AppSettings } from '../types/domain';
import type { LocaleCode } from '../i18n/types';
import { formatLocalDateKey } from './dateUtils';
import { resolvePrayerSoundId, startAdhanPlayback } from './adhanAudio';
import {
  computeNextObligatoryPrayer,
  formatPrayerClockTime,
  type PrayerId,
} from './prayerEngine';

export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

const PERSISTENT_TAG = 'rooh-next-prayer';
const NOTIF_STORAGE_KEY = 'rooh_last_fired_prayer_notif';

const PRAYER_NAMES_AR: Record<PrayerId, string> = {
  fajr: 'الفجر',
  sunrise: 'الشروق',
  dhuhr: 'الظهر',
  asr: 'العصر',
  maghrib: 'المغرب',
  isha: 'العشاء',
};

const PRAYER_NAMES_EN: Record<PrayerId, string> = {
  fajr: 'Fajr',
  sunrise: 'Sunrise',
  dhuhr: 'Dhuhr',
  asr: 'Asr',
  maghrib: 'Maghrib',
  isha: 'Isha',
};

export function getNotificationPermissionState(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestAppNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission ?? 'denied';
  }
}

async function getSwRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    return reg ?? null;
  } catch {
    return null;
  }
}

export async function showAppNotification(
  title: string,
  options: NotificationOptions
): Promise<boolean> {
  if (getNotificationPermissionState() !== 'granted') return false;

  const reg = await getSwRegistration();
  if (reg && typeof reg.showNotification === 'function') {
    try {
      await reg.showNotification(title, options);
      return true;
    } catch {
      // Fallback to window Notification below
    }
  }

  try {
    new Notification(title, options);
    return true;
  } catch {
    return false;
  }
}

export function resolvePersistentPrayerMode(
  settings: Pick<AppSettings, 'persistentNextPrayerMode' | 'persistentNextPrayerNotification'>
): 'off' | 'before_1h' | 'always' {
  if (
    settings.persistentNextPrayerMode === 'off' ||
    settings.persistentNextPrayerMode === 'before_1h' ||
    settings.persistentNextPrayerMode === 'always'
  ) {
    return settings.persistentNextPrayerMode;
  }
  return settings.persistentNextPrayerNotification ? 'before_1h' : 'off';
}

export async function updatePersistentNextPrayerNotification(
  settings: AppSettings,
  locale: LocaleCode
): Promise<void> {
  const mode = resolvePersistentPrayerMode(settings);
  if (
    !settings.notificationsEnabled ||
    mode === 'off' ||
    getNotificationPermissionState() !== 'granted'
  ) {
    await dismissPersistentNextPrayerNotification();
    return;
  }

  const now = new Date();
  const labels = locale === 'ar' ? PRAYER_NAMES_AR : PRAYER_NAMES_EN;
  const { today, next } = computeNextObligatoryPrayer(now, settings, labels);

  // In 'before_1h' mode (default), only display when <= 60 minutes remain before the next prayer
  if (mode === 'before_1h' && next.remainingMs > 60 * 60 * 1000) {
    await dismissPersistentNextPrayerNotification();
    return;
  }

  // Because mobile browsers suspend JS timers when the app is closed, showing a single
  // "next prayer" becomes stale hours later. Showing all 5 daily prayer times stays 100% accurate all day!
  const tz = settings.location.timeZone;
  const shortAr: Record<'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha', string> = {
    fajr: 'فجر',
    dhuhr: 'ظهر',
    asr: 'عصر',
    maghrib: 'مغرب',
    isha: 'عشاء',
  };
  const shortEn: Record<'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha', string> = {
    fajr: 'Fajr',
    dhuhr: 'Dhuhr',
    asr: 'Asr',
    maghrib: 'Maghrib',
    isha: 'Isha',
  };
  const shortLabels = locale === 'ar' ? shortAr : shortEn;
  const order: Array<'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'> = [
    'fajr',
    'dhuhr',
    'asr',
    'maghrib',
    'isha',
  ];

  const scheduleLine = order
    .map((id) => {
      const tStr = formatPrayerClockTime(today[id], tz, locale)
        .replace(/\s*(AM|PM|ص|م)$/i, '')
        .trim();
      return `${shortLabels[id]} ${tStr}`;
    })
    .join(' · ');

  const title =
    locale === 'ar'
      ? `مواقيت اليوم · ${settings.location.cityName}`
      : `Today's Prayers · ${settings.location.cityName}`;
  const body = scheduleLine;

  await showAppNotification(title, {
    body,
    tag: PERSISTENT_TAG,
    icon: '/pwa-192x192.png',
    badge: '/notification-badge.png',
    silent: true,
    requireInteraction: false,
    dir: locale === 'ar' ? 'rtl' : 'ltr',
    lang: locale,
  } as NotificationOptions);
}

export async function dismissPersistentNextPrayerNotification(): Promise<void> {
  const reg = await getSwRegistration();
  if (!reg || typeof reg.getNotifications !== 'function') return;
  try {
    const list = await reg.getNotifications({ tag: PERSISTENT_TAG });
    for (const item of list) {
      item.close();
    }
  } catch {
    // Ignore
  }
}

function wasAlreadyFired(dedupeKey: string): boolean {
  try {
    return window.localStorage.getItem(NOTIF_STORAGE_KEY) === dedupeKey;
  } catch {
    return false;
  }
}

function markFired(dedupeKey: string): void {
  try {
    window.localStorage.setItem(NOTIF_STORAGE_KEY, dedupeKey);
  } catch {
    // Ignore
  }
}

export async function checkAndTriggerPrayerNotification(
  settings: AppSettings,
  locale: LocaleCode
): Promise<void> {
  if (
    !settings.notificationsEnabled ||
    !settings.adhanNotificationsEnabled ||
    getNotificationPermissionState() !== 'granted'
  ) {
    return;
  }

  const now = new Date();
  const labels = locale === 'ar' ? PRAYER_NAMES_AR : PRAYER_NAMES_EN;
  const { today } = computeNextObligatoryPrayer(now, settings, labels);
  const dateKey = formatLocalDateKey(now);
  const preMins = settings.prePrayerReminderMinutes ?? 0;

  const prayersToCheck: PrayerId[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  for (const id of prayersToCheck) {
    const prayerTime = today[id];
    const targetMs = prayerTime.getTime() - preMins * 60_000;
    const diffMs = now.getTime() - targetMs;

    // Fire within a 90-second window around the target minute
    if (diffMs >= 0 && diffMs < 90_000) {
      const dedupeKey = `${dateKey}:${id}:${preMins}`;
      if (wasAlreadyFired(dedupeKey)) continue;
      markFired(dedupeKey);

      const clockTime = formatPrayerClockTime(prayerTime, settings.location.timeZone, locale);
      const prayerName = labels[id];
      const title =
        preMins > 0
          ? locale === 'ar'
            ? `اقترب وقت صلاة ${prayerName} (${preMins} د)`
            : `${prayerName} prayer in ${preMins} min`
          : locale === 'ar'
            ? `حان الآن موعد صلاة ${prayerName}`
            : `It is time for ${prayerName} prayer`;

      const body =
        locale === 'ar'
          ? `${clockTime} · ${settings.location.cityName}`
          : `${clockTime} · ${settings.location.cityName}`;

      await showAppNotification(title, {
        body,
        tag: `rooh-prayer-${id}-${dateKey}`,
        icon: '/pwa-192x192.png',
        badge: '/notification-badge.png',
        requireInteraction: true,
        dir: locale === 'ar' ? 'rtl' : 'ltr',
        lang: locale,
      });

      // Play configured Adhan audio when exact prayer time arrives
      if (preMins === 0) {
        const soundId = resolvePrayerSoundId(settings, id);
        if (soundId !== 'silent') {
          try {
            startAdhanPlayback(soundId);
          } catch {
            // Ignore autoplay restriction if user hasn't interacted yet
          }
        }
      }
      break;
    }
  }
}

export async function sendTestPrayerNotification(
  settings: AppSettings,
  locale: LocaleCode
): Promise<boolean> {
  const labels = locale === 'ar' ? PRAYER_NAMES_AR : PRAYER_NAMES_EN;
  const { next } = computeNextObligatoryPrayer(new Date(), settings, labels);
  const clockTime = formatPrayerClockTime(next.time, settings.location.timeZone, locale);

  const title =
    locale === 'ar'
      ? `رووح — إشعار تجريبي (${next.label} · ${clockTime})`
      : `Rouh — Test Notification (${next.label} · ${clockTime})`;
  const body =
    locale === 'ar'
      ? `إشعارات الصلاة والأذان مفعّلة بنجاح لمدينة ${settings.location.cityName}.`
      : `Prayer & Adhan notifications are active for ${settings.location.cityName}.`;

  return showAppNotification(title, {
    body,
    tag: 'rooh-test-notification',
    icon: '/pwa-192x192.png',
    badge: '/notification-badge.png',
    dir: locale === 'ar' ? 'rtl' : 'ltr',
    lang: locale,
  });
}
