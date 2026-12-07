import { useEffect } from 'react';
import type { AppSettings } from '../types/domain';
import type { LocaleCode } from '../i18n/types';
import {
  checkAndTriggerPrayerNotification,
  dismissPersistentNextPrayerNotification,
  resolvePersistentPrayerMode,
  updatePersistentNextPrayerNotification,
} from '../lib/notificationEngine';

export function usePrayerNotifications(settings: AppSettings, locale: LocaleCode): void {
  useEffect(() => {
    if (!settings.notificationsEnabled) {
      dismissPersistentNextPrayerNotification().catch(() => {});
      return;
    }

    const persistentMode = resolvePersistentPrayerMode(settings);
    if (persistentMode === 'off') {
      dismissPersistentNextPrayerNotification().catch(() => {});
    }

    const runTick = () => {
      checkAndTriggerPrayerNotification(settings, locale).catch(() => {});
      if (persistentMode !== 'off') {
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
