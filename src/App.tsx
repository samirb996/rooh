import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MainTab } from './types/domain';
import { AppSettingsProvider, useAppSettings } from './hooks/useAppSettings';
import { usePrayerNotifications } from './hooks/usePrayerNotifications';
import { usePWAInstall } from './hooks/usePWAInstall';
import { useSeoManager } from './hooks/useSeoManager';
import {
  getNotificationPermissionState,
  requestAppNotificationPermission,
  updatePersistentNextPrayerNotification,
} from './lib/notificationEngine';
import { applyAppUpdateReload, subscribePwaUpdate } from './lib/pwaUpdater';
import {
  BACK_PRIORITY,
  dispatchBackAction,
  ensureHistoryDepth,
  syncHistoryDepthFromBrowser,
  useBackHandler,
} from './lib/backNavigation';
import { resolveLocalizedLocation } from './i18n';
import {
  buildSeoPath,
  parseSeoRoute,
  type SeoDynamicContext,
  type SeoSectionKey,
} from './lib/seoEngine';
import { AppShell } from './components/layout/AppShell';
import { HomeScreen } from './components/home/HomeScreen';
import { QuranScreen, type QuranRouteContext } from './components/quran/QuranScreen';
import { ListenScreen } from './components/listen/ListenScreen';
import { AdhkarScreen } from './components/adhkar/AdhkarScreen';
import { TasbihScreen } from './components/tasbih/TasbihScreen';
import { PrayerScreen } from './components/prayer/PrayerScreen';
import { SettingsScreen } from './components/settings/SettingsScreen';

function readInitialRoute() {
  if (typeof window === 'undefined') {
    return parseSeoRoute('/', '');
  }
  return parseSeoRoute(window.location.pathname, window.location.search);
}

const NOTIF_ONBOARD_KEY = 'rooh_notif_onboard_prompted_v1';

function AppContent() {
  const { settings, locale, t, updateSettings } = useAppSettings();
  const { isStandalone } = usePWAInstall();
  const initialRoute = useMemo(() => readInitialRoute(), []);

  const [activeTab, setActiveTab] = useState<MainTab>(initialRoute.tab);
  const [hasVisitedListen, setHasVisitedListen] = useState<boolean>(initialRoute.tab === 'listen');
  const [previousTab, setPreviousTab] = useState<MainTab>('home');
  const [quranInitialIntent, setQuranInitialIntent] = useState<
    'hub' | 'reader' | 'favorites' | 'khatmah' | null
  >(initialRoute.quranIntent ?? null);
  const [quranInitialPage, setQuranInitialPage] = useState<number | null>(
    initialRoute.quranPage ?? null
  );
  const [quranInitialSurah, setQuranInitialSurah] = useState<number | null>(
    initialRoute.quranSurah ?? null
  );
  const [quranRouteCtx, setQuranRouteCtx] = useState<QuranRouteContext>({
    mode: initialRoute.quranIntent === 'reader' ? 'reader' : 'hub',
    page: initialRoute.quranPage ?? 1,
    surahNumber: initialRoute.quranSurah,
  });
  const [isQuranImmersive, setIsQuranImmersive] = useState(
    initialRoute.tab === 'quran' && initialRoute.quranIntent === 'reader'
  );
  const [prayerInitialView, setPrayerInitialView] = useState<'schedule' | 'qibla'>(
    initialRoute.prayerView ?? 'schedule'
  );
  const [activePrayerView, setActivePrayerView] = useState<'schedule' | 'qibla'>(
    initialRoute.prayerView ?? 'schedule'
  );
  const [prayerOpenCityModal, setPrayerOpenCityModal] = useState<boolean>(false);

  const isPopStateSyncRef = useRef(false);
  const exitToastTimerRef = useRef<number | null>(null);
  const [showExitToast, setShowExitToast] = useState(false);
  const [updateBannerVisible, setUpdateBannerVisible] = useState(false);
  const [showNotifPrompt, setShowNotifPrompt] = useState(false);

  useEffect(() => {
    return subscribePwaUpdate((st) => {
      if (st.updateAvailable) {
        setUpdateBannerVisible(true);
      }
    });
  }, []);

  // Right after installing & launching as a standalone/fullscreen app, prompt once for Notification permission
  useEffect(() => {
    if (!isStandalone) return;
    if (getNotificationPermissionState() !== 'default') return;
    try {
      if (window.localStorage.getItem(NOTIF_ONBOARD_KEY) === '1') return;
    } catch {
      return;
    }
    const timer = window.setTimeout(() => {
      setShowNotifPrompt(true);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [isStandalone]);

  const handleDismissNotifPrompt = useCallback(() => {
    setShowNotifPrompt(false);
    try {
      window.localStorage.setItem(NOTIF_ONBOARD_KEY, '1');
    } catch {
      // Ignore
    }
  }, []);

  const handleAcceptNotifPrompt = useCallback(async () => {
    setShowNotifPrompt(false);
    try {
      window.localStorage.setItem(NOTIF_ONBOARD_KEY, '1');
    } catch {
      // Ignore
    }
    const perm = await requestAppNotificationPermission();
    if (perm === 'granted') {
      const nextSettings = {
        ...settings,
        notificationsEnabled: true,
        adhanNotificationsEnabled: true,
        persistentNextPrayerNotification: true,
        persistentNextPrayerMode: 'before_1h' as const,
      };
      await updateSettings({
        notificationsEnabled: true,
        adhanNotificationsEnabled: true,
        persistentNextPrayerNotification: true,
        persistentNextPrayerMode: 'before_1h',
      });
      await updatePersistentNextPrayerNotification(nextSettings, locale);
    }
  }, [settings, locale, updateSettings]);

  const navigateTab = useCallback(
    (next: MainTab) => {
      if (next === 'settings' && activeTab !== 'settings') {
        setPreviousTab(activeTab);
      }
      if (next === 'listen') {
        setHasVisitedListen(true);
      }
      if (next !== 'quran') {
        setIsQuranImmersive(false);
      }
      setActiveTab(next);
    },
    [activeTab]
  );

  const clearQuranIntent = useCallback(() => {
    setQuranInitialIntent(null);
    setQuranInitialPage(null);
    setQuranInitialSurah(null);
  }, []);

  const clearPrayerIntent = useCallback(() => {
    setPrayerInitialView('schedule');
    setPrayerOpenCityModal(false);
  }, []);

  // Register Notification onboarding modal in Back stack
  useBackHandler(showNotifPrompt, handleDismissNotifPrompt, BACK_PRIORITY.MODAL);

  // Register Settings sub-navigation (returns to previousTab) & non-Home main tabs (return to Home)
  useBackHandler(
    activeTab === 'settings',
    () => {
      setActiveTab(previousTab !== 'settings' ? previousTab : 'home');
    },
    BACK_PRIORITY.SUBSCREEN
  );

  useBackHandler(
    activeTab !== 'home' && activeTab !== 'settings',
    () => {
      setIsQuranImmersive(false);
      setActiveTab('home');
    },
    BACK_PRIORITY.TAB
  );

  // Best-Practice Hierarchical Hardware Back + Double-Back-to-Exit Toast + Escape Key
  useEffect(() => {
    if (typeof window === 'undefined' || !window.history) return;
    try {
      // Tag the initial entry as depth 0 without synthetic un-activated pushState
      if (typeof window.history.state?.roohDepth !== 'number') {
        window.history.replaceState(
          { ...(window.history.state || {}), roohDepth: 0 },
          '',
          window.location.href
        );
      }
      syncHistoryDepthFromBrowser();
    } catch {
      // Ignore history API restrictions
    }

    // On first user gesture on Home, arm a single exit-guard entry so pressing Back once shows the exit toast
    const armExitGuardOnGesture = () => {
      if (syncHistoryDepthFromBrowser() === 0) {
        ensureHistoryDepth(1);
      }
    };

    const onPopState = () => {
      syncHistoryDepthFromBrowser();

      // 1. Let the highest-priority open Modal / Selection Bar / Sub-screen / Tab handle Back first
      const consumed = dispatchBackAction(0);
      if (consumed) {
        if (exitToastTimerRef.current !== null) {
          window.clearTimeout(exitToastTimerRef.current);
          exitToastTimerRef.current = null;
        }
        setShowExitToast(false);
        return;
      }

      // 2. At Home root with nothing open: Double-Back-to-Exit Toast (2.2s window)
      // Do NOT push a guard during the 2.2s window so a 2nd Back press exits natively!
      setShowExitToast(true);
      if (exitToastTimerRef.current !== null) {
        window.clearTimeout(exitToastTimerRef.current);
      }
      exitToastTimerRef.current = window.setTimeout(() => {
        exitToastTimerRef.current = null;
        setShowExitToast(false);
      }, 2200);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const handled = dispatchBackAction(BACK_PRIORITY.SELECTION);
        if (handled) {
          e.preventDefault();
        }
      }
    };

    window.addEventListener('pointerdown', armExitGuardOnGesture, { once: true, passive: true });
    window.addEventListener('popstate', onPopState);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', armExitGuardOnGesture);
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('keydown', onKeyDown);
      if (exitToastTimerRef.current !== null) {
        window.clearTimeout(exitToastTimerRef.current);
      }
    };
  }, []);

  // Derive active clean path + SEO section for History & <head> tags
  const canonicalPath = useMemo(
    () =>
      buildSeoPath({
        tab: activeTab,
        prayerView: activePrayerView,
        quranMode: quranRouteCtx.mode,
        quranPage: quranRouteCtx.page,
        quranSurah: quranRouteCtx.surahNumber,
      }),
    [activeTab, activePrayerView, quranRouteCtx]
  );

  // Sync clean URL path with replaceState (never pushes extra Back-button stack entries)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.history) return;
    if (isPopStateSyncRef.current) {
      isPopStateSyncRef.current = false;
      return;
    }
    try {
      const currentParams = new URLSearchParams(window.location.search);
      const langParam = currentParams.get('lang');
      const nextUrl = langParam
        ? `${canonicalPath}?lang=${encodeURIComponent(langParam)}`
        : canonicalPath;
      const currentFull = `${window.location.pathname}${window.location.search}`;
      if (currentFull !== nextUrl) {
        const preservedState =
          window.history.state && typeof window.history.state === 'object'
            ? { ...window.history.state, path: canonicalPath }
            : { roohDepth: syncHistoryDepthFromBrowser(), path: canonicalPath };
        window.history.replaceState(preservedState, '', nextUrl);
      }
    } catch {
      // Ignore history API restrictions in sandboxed environments
    }
  }, [canonicalPath]);

  const localizedCityName = useMemo(
    () => resolveLocalizedLocation(settings.location, t).cityName,
    [settings.location, t]
  );

  const seoSection: SeoSectionKey = useMemo(() => {
    if (activeTab === 'home') return 'home';
    if (activeTab === 'listen') return 'listen';
    if (activeTab === 'adhkar') return 'adhkar';
    if (activeTab === 'tasbih') return 'tasbih';
    if (activeTab === 'settings') return 'settings';
    if (activeTab === 'prayer') {
      return activePrayerView === 'qibla' ? 'qibla' : 'prayer';
    }
    if (activeTab === 'quran') {
      return quranRouteCtx.mode === 'reader' ? 'quran_page' : 'quran';
    }
    return 'home';
  }, [activeTab, activePrayerView, quranRouteCtx.mode]);

  const seoContext: SeoDynamicContext = useMemo(
    () => ({
      surahNumber: quranRouteCtx.surahNumber,
      surahNameAr: quranRouteCtx.surahNameAr,
      surahNameEn: quranRouteCtx.surahNameEn,
      mushafPage: quranRouteCtx.page,
      cityName: localizedCityName,
    }),
    [quranRouteCtx, localizedCityName]
  );

  useSeoManager(seoSection, locale, seoContext);
  usePrayerNotifications(settings, locale);

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={navigateTab}
      hideNavigation={activeTab === 'quran' && isQuranImmersive}
    >
      {activeTab === 'home' && (
        <HomeScreen
          onOpenQuran={() => {
            setQuranInitialIntent('hub');
            navigateTab('quran');
          }}
          onContinueQuran={() => {
            setQuranInitialIntent('reader');
            navigateTab('quran');
          }}
          onOpenQuranFavorites={() => {
            setQuranInitialIntent('favorites');
            navigateTab('quran');
          }}
          onOpenQuranKhatmah={() => {
            setQuranInitialIntent('khatmah');
            navigateTab('quran');
          }}
          onOpenListen={() => navigateTab('listen')}
          onOpenAdhkar={() => navigateTab('adhkar')}
          onOpenTasbih={() => navigateTab('tasbih')}
          onOpenPrayerSchedule={() => {
            setPrayerInitialView('schedule');
            setActivePrayerView('schedule');
            navigateTab('prayer');
          }}
          onOpenQibla={() => {
            setPrayerInitialView('qibla');
            setActivePrayerView('qibla');
            navigateTab('prayer');
          }}
          onOpenCityPicker={() => {
            setPrayerInitialView('schedule');
            setActivePrayerView('schedule');
            setPrayerOpenCityModal(true);
            navigateTab('prayer');
          }}
          onOpenSettings={() => navigateTab('settings')}
        />
      )}
      {activeTab === 'quran' && (
        <QuranScreen
          initialIntent={quranInitialIntent}
          initialPage={quranInitialPage}
          initialSurah={quranInitialSurah}
          onConsumeInitialIntent={clearQuranIntent}
          onImmersiveChange={setIsQuranImmersive}
          onRouteContextChange={setQuranRouteCtx}
          onOpenSettings={() => navigateTab('settings')}
        />
      )}
      {hasVisitedListen && (
        <div
          className={
            activeTab === 'listen'
              ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
              : 'hidden'
          }
        >
          <ListenScreen isActive={activeTab === 'listen'} />
        </div>
      )}
      {activeTab === 'adhkar' && <AdhkarScreen />}
      {activeTab === 'tasbih' && <TasbihScreen />}
      {activeTab === 'prayer' && (
        <PrayerScreen
          initialView={prayerInitialView}
          initialOpenCityModal={prayerOpenCityModal}
          onConsumeInitialIntent={clearPrayerIntent}
          onViewTabChange={setActivePrayerView}
          onOpenSettings={() => navigateTab('settings')}
        />
      )}
      {activeTab === 'settings' && (
        <SettingsScreen
          onBack={() => setActiveTab(previousTab === 'settings' ? 'home' : previousTab)}
        />
      )}

      {/* Live App Update Banner (Triggered when 24h auto-check detects a new Cloudflare build) */}
      {updateBannerVisible && (
        <div
          role="status"
          className="fixed inset-x-3 top-3 z-50 mx-auto flex max-w-md items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 shadow-xl backdrop-blur-md"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-surface) 96%, transparent)',
            borderColor: 'var(--accent)',
          }}
        >
          <div className="min-w-0">
            <p className="truncate text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
              {locale === 'ar' ? 'يتوفر تحديث جديد لتطبيق «رووح»' : 'New update available for Rouh'}
            </p>
            <p className="truncate text-[10.5px]" style={{ color: 'var(--text-secondary)' }}>
              {locale === 'ar'
                ? 'اضغط تحديث لتفعيل أحدث الميزات والتحسينات فوراً.'
                : 'Tap update to load the latest features & fixes.'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={applyAppUpdateReload}
              className="smooth-press rounded-xl px-3 py-1.5 text-xs font-bold"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-text)',
              }}
            >
              {locale === 'ar' ? 'تحديث الآن' : 'Update'}
            </button>
            <button
              type="button"
              onClick={() => setUpdateBannerVisible(false)}
              aria-label={locale === 'ar' ? 'إغلاق' : 'Dismiss'}
              className="smooth-press flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold"
              style={{ color: 'var(--text-muted)' }}
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* Post-Install Notification Permission Prompt (1-Tap, Works on Android & iOS Safari PWA) */}
      {showNotifPrompt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="notif-onboard-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={handleDismissNotifPrompt}
        >
          <div
            className="w-full max-w-xs rounded-2xl border p-5 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2
              id="notif-onboard-title"
              className="text-base font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              {locale === 'ar' ? 'تفعيل تنبيهات الصلاة والأذان' : 'Enable Prayer Notifications'}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {locale === 'ar'
                ? 'اسمح بالإشعارات لتصلك تنبيهات مواقيت الصلاة وإشعار الصلاة القادمة قبل ساعة تلقائياً.'
                : 'Allow notifications to receive prayer alerts and the automatic 1-hour upcoming prayer notice.'}
            </p>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={handleDismissNotifPrompt}
                className="smooth-press flex-1 rounded-xl border px-3 py-2.5 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                {locale === 'ar' ? 'لاحقاً' : 'Later'}
              </button>
              <button
                type="button"
                onClick={handleAcceptNotifPrompt}
                className="smooth-press flex-1 rounded-xl px-3 py-2.5 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-text)',
                }}
              >
                {locale === 'ar' ? 'السماح الآن' : 'Allow Now'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Non-Blocking Double-Back-to-Exit Toast (Standard Android / PWA Best Practice) */}
      {showExitToast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed bottom-20 left-1/2 z-50 -translate-x-1/2 whitespace-nowrap rounded-full border px-4 py-2 text-xs font-bold shadow-xl backdrop-blur-md"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-surface) 95%, transparent)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          {locale === 'ar'
            ? 'اضغط زر الرجوع مرة أخرى للخروج من التطبيق'
            : 'Press Back again to exit'}
        </div>
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <AppSettingsProvider>
      <AppContent />
    </AppSettingsProvider>
  );
}
