import { useEffect } from 'react';
import type { AppSettings } from '../types/domain';
import type { LocaleCode } from '../i18n/types';
import {
  checkAndTriggerPrayerNotification,
  dismissPersistentNextPrayerNotification,
  updatePersistentNextPrayerNotification,
} from '../lib/notificationEngine';

export function usePrayerNotifications(settings: AppSettings, locale: LocaleCode): void {
  useEffect(() => {
    if (!settings.notificationsEnabled) {
      dismissPersistentNextPrayerNotification().catch(() => {});
      return;
    }

    if (!settings.persistentNextPrayerNotification) {
      dismissPersistentNextPrayerNotification().catch(() => {});
    }

    const runTick = () => {
      checkAndTriggerPrayerNotification(settings, locale).catch(() => {});
      if (settings.persistentNextPrayerNotification) {
        updatePersistentNextPrayerNotification(settings, locale).catch(() => {});
      }
    };

    runTick();
    const timerId = window.setInterval(runTick, 30_000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        runTick();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearInterval(timerId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [settings, locale]);
}
