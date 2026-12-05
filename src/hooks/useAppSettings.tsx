import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  AppSettings,
  AppTheme,
  LandscapeRotationDir,
  LanguagePreference,
  OrientationMode,
  ThemePreference,
} from '../types/domain';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  requestAndCheckPersistentStorage,
  saveSettings,
} from '../db/database';
import {
  formatLocaleDigits,
  getLocaleBundle,
  isSupportedLocale,
  resolveUrlLocaleOverride,
  SUPPORTED_LOCALES,
  type LocaleCode,
  type LocaleDefinition,
  type TranslationDictionary,
} from '../i18n';
import {
  computeViewportTransform,
  detectIsMobileTouchDevice,
  resolveLocaleFromPreference,
  resolveThemeFromPreference,
  syncScreenOrientationLock,
  type ViewportTransformSpec,
} from '../lib/devicePreferences';

interface AppSettingsContextValue {
  settings: AppSettings;
  locale: LocaleCode;
  languageMode: LanguagePreference;
  localeMeta: LocaleDefinition;
  isRtl: boolean;
  isMobileDevice: boolean;
  resolvedTheme: AppTheme;
  themeMode: ThemePreference;
  orientationMode: OrientationMode;
  effectiveOrientation: 'portrait' | 'landscape';
  viewportTransform: ViewportTransformSpec;
  t: TranslationDictionary;
  supportedLocales: LocaleDefinition[];
  formatNum: (value: number | string) => string;
  isReady: boolean;
  dbRevision: number;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  setTheme: (theme: AppTheme) => Promise<void>;
  setThemeMode: (mode: ThemePreference) => Promise<void>;
  setOrientationMode: (mode: OrientationMode) => Promise<void>;
  flipLandscapeRotationDir: () => Promise<void>;
  setLanguage: (language: LocaleCode) => Promise<void>;
  setLanguageMode: (mode: LanguagePreference) => Promise<void>;
  notifyBackupRestored: () => Promise<void>;
}

const THEME_META_COLORS: Record<AppTheme, string> = {
  cream: '#FAF6EE',
  emerald: '#0B2A21',
  dark: '#121816',
  amoled: '#000000',
};

const LS_LANG_KEY = 'noor_ui_lang';
const LS_LANG_MODE_KEY = 'noor_ui_lang_mode';
const LS_THEME_KEY = 'noor_ui_theme';
const LS_THEME_MODE_KEY = 'noor_ui_theme_mode';
const LS_ORIENT_MODE_KEY = 'noor_ui_orient_mode';

function readSystemPrefersDark(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function readViewportSize(): { width: number; height: number } {
  if (typeof window === 'undefined') return { width: 390, height: 844 };
  return {
    width: window.innerWidth || 390,
    height: window.innerHeight || 844,
  };
}

function readIsMobileTouchDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const coarsePointer = Boolean(window.matchMedia?.('(pointer: coarse)').matches);
  const finePointer = Boolean(window.matchMedia?.('(pointer: fine)').matches);
  const canHover = Boolean(window.matchMedia?.('(hover: hover)').matches);
  const screenMaxDim =
    typeof window.screen !== 'undefined'
      ? Math.max(window.screen.width || 0, window.screen.height || 0)
      : undefined;

  return detectIsMobileTouchDevice({
    userAgent: navigator.userAgent || '',
    maxTouchPoints: navigator.maxTouchPoints || 0,
    coarsePointer,
    finePointer,
    canHover,
    screenMaxDim,
  });
}

function readNavigatorLanguages(): readonly string[] {
  if (typeof navigator === 'undefined') return ['ar'];
  if (Array.isArray(navigator.languages) && navigator.languages.length > 0) {
    return navigator.languages;
  }
  return navigator.language ? [navigator.language] : ['ar'];
}

function isValidAppTheme(val: unknown): val is AppTheme {
  return val === 'cream' || val === 'emerald' || val === 'dark' || val === 'amoled';
}

function isValidThemeMode(val: unknown): val is ThemePreference {
  return val === 'system' || isValidAppTheme(val);
}

function isValidOrientationMode(val: unknown): val is OrientationMode {
  return val === 'auto' || val === 'portrait' || val === 'landscape';
}

function readInitialSyncState(): {
  language: LocaleCode;
  languageMode: LanguagePreference;
  theme: AppTheme;
  themeMode: ThemePreference;
  orientationMode: OrientationMode;
} {
  const urlLang = resolveUrlLocaleOverride();
  let languageMode: LanguagePreference = DEFAULT_SETTINGS.languageMode ?? 'system';
  let explicitLang: LocaleCode = DEFAULT_SETTINGS.language;
  let themeMode: ThemePreference = DEFAULT_SETTINGS.themeMode ?? 'system';
  let fallbackTheme: AppTheme = DEFAULT_SETTINGS.theme;
  let orientationMode: OrientationMode = DEFAULT_SETTINGS.orientationMode ?? 'auto';

  if (typeof window !== 'undefined') {
    try {
      const cachedLangMode = window.localStorage.getItem(LS_LANG_MODE_KEY);
      if (cachedLangMode === 'system' || isSupportedLocale(cachedLangMode)) {
        languageMode = cachedLangMode;
      }
      const cachedLang = window.localStorage.getItem(LS_LANG_KEY);
      if (isSupportedLocale(cachedLang)) {
        explicitLang = cachedLang;
      }
      const cachedThemeMode = window.localStorage.getItem(LS_THEME_MODE_KEY);
      if (isValidThemeMode(cachedThemeMode)) {
        themeMode = cachedThemeMode;
      }
      const cachedTheme = window.localStorage.getItem(LS_THEME_KEY);
      if (isValidAppTheme(cachedTheme)) {
        fallbackTheme = cachedTheme;
      }
      const cachedOrient = window.localStorage.getItem(LS_ORIENT_MODE_KEY);
      if (isValidOrientationMode(cachedOrient)) {
        orientationMode = cachedOrient;
      }
    } catch {
      // Ignore storage access errors in strict privacy modes
    }
  }

  if (urlLang) {
    languageMode = urlLang;
    explicitLang = urlLang;
  }

  const supportedCodes = SUPPORTED_LOCALES.map((l) => l.code);
  const resolvedLang = urlLang
    ? urlLang
    : resolveLocaleFromPreference(languageMode, explicitLang, readNavigatorLanguages(), supportedCodes);
  const resolvedTheme = resolveThemeFromPreference(themeMode, fallbackTheme, readSystemPrefersDark());

  return {
    language: resolvedLang,
    languageMode,
    theme: resolvedTheme,
    themeMode,
    orientationMode,
  };
}

function applyThemeAndLocaleToDOM(
  resolvedTheme: AppTheme,
  themeMode: ThemePreference,
  language: LocaleCode,
  languageMode: LanguagePreference,
  orientationMode: OrientationMode
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const bundle = getLocaleBundle(language);

  // Apply resolved theme & dark class
  root.setAttribute('data-theme', resolvedTheme);
  if (resolvedTheme === 'dark' || resolvedTheme === 'amoled' || resolvedTheme === 'emerald') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  const metaTheme = document.getElementById('meta-theme-color');
  if (metaTheme) {
    metaTheme.setAttribute('content', THEME_META_COLORS[resolvedTheme]);
  }

  // Apply language & document direction (RTL / LTR)
  root.setAttribute('lang', bundle.meta.code);
  root.setAttribute('dir', bundle.meta.dir);

  try {
    window.localStorage.setItem(LS_LANG_KEY, bundle.meta.code);
    window.localStorage.setItem(LS_LANG_MODE_KEY, languageMode);
    window.localStorage.setItem(LS_THEME_KEY, resolvedTheme);
    window.localStorage.setItem(LS_THEME_MODE_KEY, themeMode);
    window.localStorage.setItem(LS_ORIENT_MODE_KEY, orientationMode);
  } catch {
    // Ignore storage quota / privacy errors
  }
}

const AppSettingsContext = createContext<AppSettingsContextValue | null>(null);

export const AppSettingsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    readSystemPrefersDark()
  );
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>(() =>
    readViewportSize()
  );
  const [isMobileDevice, setIsMobileDevice] = useState<boolean>(() => readIsMobileTouchDevice());
  const [navLanguages, setNavLanguages] = useState<readonly string[]>(() =>
    readNavigatorLanguages()
  );

  const [settings, setSettings] = useState<AppSettings>(() => {
    const initial = readInitialSyncState();
    applyThemeAndLocaleToDOM(
      initial.theme,
      initial.themeMode,
      initial.language,
      initial.languageMode,
      initial.orientationMode
    );
    return {
      ...DEFAULT_SETTINGS,
      theme: initial.theme,
      themeMode: initial.themeMode,
      language: initial.language,
      languageMode: initial.languageMode,
      orientationMode: initial.orientationMode,
    };
  });
  const [isReady, setIsReady] = useState(false);
  const [dbRevision, setDbRevision] = useState(0);

  // Subscribe live to OS color scheme, device rotation/aspect ratio, visualViewport, and OS language changes
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const onDarkChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);

    const onResizeOrRotate = () => {
      setViewportSize(readViewportSize());
      setIsMobileDevice(readIsMobileTouchDevice());
    };

    const onLanguageChange = () => {
      setNavLanguages(readNavigatorLanguages());
    };

    if (typeof darkQuery.addEventListener === 'function') {
      darkQuery.addEventListener('change', onDarkChange);
    }
    window.addEventListener('resize', onResizeOrRotate);
    window.addEventListener('orientationchange', onResizeOrRotate);
    window.visualViewport?.addEventListener('resize', onResizeOrRotate);
    window.addEventListener('languagechange', onLanguageChange);

    return () => {
      if (typeof darkQuery.removeEventListener === 'function') {
        darkQuery.removeEventListener('change', onDarkChange);
      }
      window.removeEventListener('resize', onResizeOrRotate);
      window.removeEventListener('orientationchange', onResizeOrRotate);
      window.visualViewport?.removeEventListener('resize', onResizeOrRotate);
      window.removeEventListener('languagechange', onLanguageChange);
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    const urlLang = resolveUrlLocaleOverride();
    const supportedCodes = SUPPORTED_LOCALES.map((l) => l.code);

    loadSettings()
      .then((loaded) => {
        if (!mounted) return;
        const loadedLangMode: LanguagePreference = urlLang
          ? urlLang
          : loaded.languageMode ?? 'system';
        const effectiveLang: LocaleCode = urlLang
          ? urlLang
          : resolveLocaleFromPreference(
              loadedLangMode,
              loaded.language,
              readNavigatorLanguages(),
              supportedCodes
            );
        const loadedThemeMode: ThemePreference = loaded.themeMode ?? 'system';
        const loadedOrientMode: OrientationMode = loaded.orientationMode ?? 'auto';
        const activeTheme = resolveThemeFromPreference(
          loadedThemeMode,
          loaded.theme,
          readSystemPrefersDark()
        );

        const merged: AppSettings = {
          ...loaded,
          language: effectiveLang,
          languageMode: loadedLangMode,
          theme: activeTheme,
          themeMode: loadedThemeMode,
          orientationMode: loadedOrientMode,
        };
        setSettings(merged);
        applyThemeAndLocaleToDOM(
          activeTheme,
          loadedThemeMode,
          effectiveLang,
          loadedLangMode,
          loadedOrientMode
        );
        syncScreenOrientationLock(loadedOrientMode).catch(() => {});

        if (urlLang && (urlLang !== loaded.language || loaded.languageMode !== urlLang)) {
          saveSettings(merged).catch(() => {});
        }
        setIsReady(true);
      })
      .catch(() => {
        if (!mounted) return;
        setIsReady(true);
      });

    requestAndCheckPersistentStorage().catch(() => {});

    return () => {
      mounted = false;
    };
  }, []);

  const themeMode: ThemePreference = settings.themeMode ?? 'system';
  const resolvedTheme: AppTheme = useMemo(
    () => resolveThemeFromPreference(themeMode, settings.theme, systemPrefersDark),
    [themeMode, settings.theme, systemPrefersDark]
  );

  const languageMode: LanguagePreference = settings.languageMode ?? 'system';
  const resolvedLocale: LocaleCode = useMemo(() => {
    const supportedCodes = SUPPORTED_LOCALES.map((l) => l.code);
    return resolveLocaleFromPreference(
      languageMode,
      settings.language,
      navLanguages,
      supportedCodes
    );
  }, [languageMode, settings.language, navLanguages]);

  const orientationMode: OrientationMode = settings.orientationMode ?? 'auto';
  const rotationDir: LandscapeRotationDir = settings.landscapeRotationDir ?? 'cw';
  const viewportTransform = useMemo(
    () =>
      computeViewportTransform(
        orientationMode,
        viewportSize.width,
        viewportSize.height,
        rotationDir,
        isMobileDevice
      ),
    [orientationMode, viewportSize.width, viewportSize.height, rotationDir, isMobileDevice]
  );
  const effectiveOrientation = viewportTransform.layout;

  // Keep DOM attributes synchronized whenever OS dark-mode or OS language changes dynamically
  useEffect(() => {
    applyThemeAndLocaleToDOM(
      resolvedTheme,
      themeMode,
      resolvedLocale,
      languageMode,
      orientationMode
    );
  }, [resolvedTheme, themeMode, resolvedLocale, languageMode, orientationMode]);

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const supportedCodes = SUPPORTED_LOCALES.map((l) => l.code);
      const nextThemeMode: ThemePreference = patch.themeMode ?? prev.themeMode ?? 'system';
      const baseTheme: AppTheme = patch.theme ?? prev.theme;
      const computedTheme = resolveThemeFromPreference(
        nextThemeMode,
        baseTheme,
        readSystemPrefersDark()
      );

      const nextLangMode: LanguagePreference =
        patch.languageMode ??
        (patch.language ? patch.language : prev.languageMode ?? 'system');
      const explicitLang: LocaleCode =
        patch.language && isSupportedLocale(patch.language) ? patch.language : prev.language;
      const computedLang = resolveLocaleFromPreference(
        nextLangMode,
        explicitLang,
        readNavigatorLanguages(),
        supportedCodes
      );

      const nextOrientMode: OrientationMode =
        patch.orientationMode ?? prev.orientationMode ?? 'auto';

      const next: AppSettings = {
        ...prev,
        ...patch,
        theme: computedTheme,
        themeMode: nextThemeMode,
        language: computedLang,
        languageMode: nextLangMode,
        orientationMode: nextOrientMode,
        location: patch.location ? { ...prev.location, ...patch.location } : prev.location,
        prayerOffsets: patch.prayerOffsets
          ? { ...prev.prayerOffsets, ...patch.prayerOffsets }
          : prev.prayerOffsets,
      };

      applyThemeAndLocaleToDOM(
        computedTheme,
        nextThemeMode,
        computedLang,
        nextLangMode,
        nextOrientMode
      );
      if (patch.orientationMode) {
        syncScreenOrientationLock(nextOrientMode).catch(() => {});
      }
      saveSettings(next).catch(() => {});
      return next;
    });
  }, []);

  const setTheme = useCallback(
    async (theme: AppTheme) => {
      await updateSettings({ theme, themeMode: theme });
    },
    [updateSettings]
  );

  const setThemeMode = useCallback(
    async (mode: ThemePreference) => {
      await updateSettings({
        themeMode: mode,
        ...(mode !== 'system' ? { theme: mode } : {}),
      });
    },
    [updateSettings]
  );

  const setOrientationMode = useCallback(
    async (mode: OrientationMode) => {
      await updateSettings({ orientationMode: mode });
    },
    [updateSettings]
  );

  const flipLandscapeRotationDir = useCallback(async () => {
    const nextDir: LandscapeRotationDir =
      (settings.landscapeRotationDir ?? 'cw') === 'cw' ? 'ccw' : 'cw';
    await updateSettings({ landscapeRotationDir: nextDir });
  }, [settings.landscapeRotationDir, updateSettings]);

  const setLanguage = useCallback(
    async (language: LocaleCode) => {
      await updateSettings({ language, languageMode: language });
    },
    [updateSettings]
  );

  const setLanguageMode = useCallback(
    async (mode: LanguagePreference) => {
      await updateSettings({
        languageMode: mode,
        ...(mode !== 'system' ? { language: mode } : {}),
      });
    },
    [updateSettings]
  );

  const notifyBackupRestored = useCallback(async () => {
    const fresh = await loadSettings();
    const safeLang: LocaleCode = isSupportedLocale(fresh.language)
      ? fresh.language
      : DEFAULT_SETTINGS.language;
    const normalized: AppSettings = {
      ...fresh,
      language: safeLang,
      languageMode: fresh.languageMode ?? safeLang,
      themeMode: fresh.themeMode ?? fresh.theme,
      orientationMode: fresh.orientationMode ?? 'auto',
    };
    setSettings(normalized);
    setDbRevision((r) => r + 1);
  }, []);

  const localeBundle = useMemo(() => getLocaleBundle(resolvedLocale), [resolvedLocale]);

  const formatNum = useCallback(
    (value: number | string) => formatLocaleDigits(value, localeBundle.meta.code),
    [localeBundle.meta.code]
  );

  return (
    <AppSettingsContext.Provider
      value={{
        settings,
        locale: localeBundle.meta.code,
        languageMode,
        localeMeta: localeBundle.meta,
        isRtl: localeBundle.meta.dir === 'rtl',
        isMobileDevice,
        resolvedTheme,
        themeMode,
        orientationMode,
        effectiveOrientation,
        viewportTransform,
        t: localeBundle.dictionary,
        supportedLocales: SUPPORTED_LOCALES,
        formatNum,
        isReady,
        dbRevision,
        updateSettings,
        setTheme,
        setThemeMode,
        setOrientationMode,
        flipLandscapeRotationDir,
        setLanguage,
        setLanguageMode,
        notifyBackupRestored,
      }}
    >
      {children}
    </AppSettingsContext.Provider>
  );
};

export function useAppSettings(): AppSettingsContextValue {
  const ctx = useContext(AppSettingsContext);
  if (!ctx) {
    throw new Error('useAppSettings must be used inside AppSettingsProvider');
  }
  return ctx;
}
