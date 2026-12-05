import { useCallback, useEffect, useState } from 'react';
import { detectPlatformAndStandalone, type PlatformInstallInfo } from '../lib/offlineEngine';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

// Module-level store so `beforeinstallprompt` (which fires once on page load in Android/Chromium)
// is never missed when switching tabs or opening modals.
let sharedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let sharedInstalledFlag = false;
const listeners = new Set<() => void>();

function notifyListeners(): void {
  listeners.forEach((fn) => fn());
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    sharedDeferredPrompt = e as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener('appinstalled', () => {
    sharedInstalledFlag = true;
    sharedDeferredPrompt = null;
    notifyListeners();
  });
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
  const displayModeStandalone = window.matchMedia('(display-mode: standalone)').matches;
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

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const onDisplayModeChange = () => syncAll();
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', onDisplayModeChange);
    }

    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      listeners.delete(syncAll);
      if (typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', onDisplayModeChange);
      }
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
