import { useCallback, useEffect, useState } from 'react';
import { detectPlatformAndStandalone, type PlatformInstallInfo } from '../lib/offlineEngine';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const INSTALLED_STORAGE_KEY = 'rooh_pwa_installed_v1';

// Module-level store so `beforeinstallprompt` (which fires once on page load in Android/Chromium)
// is never missed when switching tabs or opening modals.
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let sharedInstalledFlag =
  typeof window !== 'undefined' &&
  (() => {
    try {
      return window.localStorage.getItem(INSTALLED_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  })();
const listeners = new Set<() => void>();

function notifyListeners(): void {
  listeners.forEach((fn) => fn());
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    // If browser offers install prompt again (e.g. user uninstalled), clear stale installed flag
    sharedInstalledFlag = false;
    try {
      window.localStorage.removeItem(INSTALLED_STORAGE_KEY);
    } catch {
      // Ignore
    }
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    sharedInstalledFlag = true;
    sharedDeferredPrompt = null;
    try {
      window.localStorage.setItem(INSTALLED_STORAGE_KEY, '1');
    } catch {
      // Ignore
    }
    notifyListeners();
  });
}

function isDisplayModeInstalled(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches
  );
}

function readCurrentPlatformInfo(): PlatformInstallInfo {
  if (typeof window === 'undefined') {
    return {
      isStandalone: false,
      isIOS: false,
      isAndroid: false,
      isIOSSafari: false,
      isInAppBrowser: false,
    };
  }
  const displayModeStandalone = isDisplayModeInstalled();
  const navigatorStandalone =
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  const info = detectPlatformAndStandalone({
    userAgent: window.navigator.userAgent ?? '',
    platform: window.navigator.platform,
    maxTouchPoints: window.navigator.maxTouchPoints,
    displayModeStandalone: displayModeStandalone || sharedInstalledFlag,
    navigatorStandalone,
    referrer: typeof document !== 'undefined' ? document.referrer : '',
    search: window.location.search,
  });

  return info;
}

export function usePWAInstall() {
  const [platformInfo, setPlatformInfo] = useState<PlatformInstallInfo>(() =>
    readCurrentPlatformInfo()
  );
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => sharedDeferredPrompt
  );
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const syncAll = () => {
      setDeferredPrompt(sharedDeferredPrompt);
      setPlatformInfo(readCurrentPlatformInfo());
    };

    syncAll();
    listeners.add(syncAll);

    const mediaQueries = [
      window.matchMedia('(display-mode: standalone)'),
      window.matchMedia('(display-mode: fullscreen)'),
    ];
    const onDisplayModeChange = () => syncAll();
    mediaQueries.forEach((mq) => {
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onDisplayModeChange);
      }
    });

    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      listeners.delete(syncAll);
      mediaQueries.forEach((mq) => {
        if (typeof mq.removeEventListener === 'function') {
          mq.removeEventListener('change', onDisplayModeChange);
        }
      });
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const promptInstall = useCallback(async (): Promise<boolean> => {
    const promptEvent = sharedDeferredPrompt ?? deferredPrompt;
    if (!promptEvent) return false;
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === 'accepted') {
      sharedInstalledFlag = true;
      sharedDeferredPrompt = null;
      notifyListeners();
      return true;
    }
    return false;
  }, [deferredPrompt]);

  return {
    canPromptDirectly: Boolean(deferredPrompt),
    isStandalone: platformInfo.isStandalone,
    isIOS: platformInfo.isIOS,
    isAndroid: platformInfo.isAndroid,
    isIOSSafari: platformInfo.isIOSSafari,
    isInAppBrowser: platformInfo.isInAppBrowser,
    isOnline,
    promptInstall,
  };
}
