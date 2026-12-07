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
  const activeTabRef = useRef<MainTab>(activeTab);
  activeTabRef.current = activeTab;
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [exitFallbackHint, setExitFallbackHint] = useState(false);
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

  // 2-Step Native-Style Hardware Back Strategy:
  // Step 1: From ANY inner tab/page (Quran, Adhkar, Tasbih, Prayer, Settings), Back returns directly to Home in 1 tap.
  // Step 2: From Home, Back opens the Exit Confirmation (without re-pushing the guard), so a 2nd Back press exits cleanly.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.history) return;
    try {
      if (!window.history.state?.roohExitGuard) {
        window.history.replaceState({ roohBase: true }, '', window.location.href);
        window.history.pushState({ roohExitGuard: true }, '', window.location.href);
      }
    } catch {
      // Ignore history API restrictions
    }

    const onPopState = () => {
      if (activeTabRef.current !== 'home') {
        // Step 1: Return directly to Home dashboard and re-arm the exit guard
        setIsQuranImmersive(false);
        setActiveTab('home');
        try {
          window.history.pushState({ roohExitGuard: true }, '', window.location.href);
        } catch {
          // Ignore
        }
        return;
      }

      // Step 2: Already on Home -> open Exit Confirmation without re-arming guard
      setExitFallbackHint(false);
      setShowExitConfirm(true);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleCancelExit = useCallback(() => {
    setShowExitConfirm(false);
    setExitFallbackHint(false);
    try {
      if (!window.history.state?.roohExitGuard) {
        window.history.pushState({ roohExitGuard: true }, '', window.location.href);
      }
    } catch {
      // Ignore
    }
  }, []);

  const handleConfirmExit = useCallback(() => {
    try {
      window.open('', '_self');
      window.close();
    } catch {
      // Ignore
    }
    try {
      window.history.back();
    } catch {
      // Ignore
    }
    // Mobile Chrome PWAs block JS window.close() for security; keep guard unpushed so 1 hardware Back press exits immediately
    setExitFallbackHint(true);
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
        window.history.replaceState({ roohExitGuard: true, path: canonicalPath }, '', nextUrl);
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

      {/* Hardware Back Button Exit Confirmation Modal */}
      {showExitConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-app-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={handleCancelExit}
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
              id="exit-app-title"
              className="text-base font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              {locale === 'ar' ? 'هل ترغب بإغلاق التطبيق؟' : 'Exit Rouh?'}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {exitFallbackHint
                ? locale === 'ar'
                  ? 'لأسباب أمان المتصفح، اضغط زر الرجوع في الهاتف الآن وسيتم إغلاق التطبيق فوراً.'
                  : 'Browser security requires pressing your device Back button once more to exit.'
                : locale === 'ar'
                  ? 'اضغط «إغلاق التطبيق» أو اضغط زر الرجوع في الهاتف مرة أخرى للخروج.'
                  : 'Tap Exit App or press your device Back button again to close.'}
            </p>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={handleCancelExit}
                className="smooth-press flex-1 rounded-xl border px-3 py-2.5 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                {locale === 'ar' ? 'البقاء' : 'Stay'}
              </button>
              <button
                type="button"
                onClick={handleConfirmExit}
                className="smooth-press flex-1 rounded-xl px-3 py-2.5 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--danger)',
                  color: '#FFFFFF',
                }}
              >
                {locale === 'ar' ? 'إغلاق التطبيق' : 'Exit App'}
              </button>
            </div>
          </div>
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
