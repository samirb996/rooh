import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MainTab } from './types/domain';
import { AppSettingsProvider, useAppSettings } from './hooks/useAppSettings';
import { usePrayerNotifications } from './hooks/usePrayerNotifications';
import { useSeoManager } from './hooks/useSeoManager';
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

function AppContent() {
  const { settings, locale, t } = useAppSettings();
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
  const allowExitRef = useRef(false);
  const [showExitConfirm, setShowExitConfirm] = useState(false);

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

  // Single-step Android/hardware Back button guard: show Exit Confirmation instead of stepping back through every tab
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
      if (allowExitRef.current) return;
      // Re-arm guard immediately and show exit confirmation modal
      try {
        window.history.pushState({ roohExitGuard: true }, '', window.location.href);
      } catch {
        // Ignore
      }
      setShowExitConfirm(true);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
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

      {/* Hardware Back Button Exit Confirmation Modal */}
      {showExitConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="exit-app-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() => setShowExitConfirm(false)}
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
              {locale === 'ar'
                ? 'أنت على وشك الخروج من التطبيق. يمكنك العودة في أي وقت.'
                : 'You are about to close the app. You can return anytime.'}
            </p>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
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
                onClick={() => {
                  allowExitRef.current = true;
                  setShowExitConfirm(false);
                  try {
                    window.history.go(-2);
                  } catch {
                    // Fallback
                  }
                  window.setTimeout(() => {
                    try {
                      window.close();
                    } catch {
                      // Ignore
                    }
                  }, 150);
                }}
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
