import type {
  AppTheme,
  LandscapeRotationDir,
  LanguagePreference,
  OrientationMode,
  ThemePreference,
} from '../types/domain';
import type { LocaleCode } from '../i18n/types';

export interface ViewportTransformSpec {
  layout: 'portrait' | 'landscape';
  cssRotated: boolean;
  angleDeg: 0 | 90 | -90;
  logicalWidth: number;
  logicalHeight: number;
}

/**
 * Pure resolver: maps ThemePreference ('system' | AppTheme) + OS dark-mode signal
 * to the active concrete AppTheme.
 */
export function resolveThemeFromPreference(
  themeMode: ThemePreference | undefined,
  fallbackTheme: AppTheme,
  systemPrefersDark: boolean
): AppTheme {
  const mode = themeMode ?? 'system';
  if (mode === 'system') {
    return systemPrefersDark ? 'dark' : 'cream';
  }
  if (mode === 'cream' || mode === 'emerald' || mode === 'dark' || mode === 'amoled') {
    return mode;
  }
  return fallbackTheme;
}

/**
 * Pure resolver: maps OrientationMode ('auto' | 'portrait' | 'landscape') + physical viewport aspect
 * to the active layout orientation ('portrait' | 'landscape').
 */
export function resolveLayoutOrientation(
  orientationMode: OrientationMode | undefined,
  deviceIsLandscape: boolean
): 'portrait' | 'landscape' {
  const mode = orientationMode ?? 'auto';
  if (mode === 'portrait') return 'portrait';
  if (mode === 'landscape') return 'landscape';
  return deviceIsLandscape ? 'landscape' : 'portrait';
}

export interface DeviceCapabilitySignals {
  userAgent: string;
  maxTouchPoints: number;
  coarsePointer: boolean;
  finePointer: boolean;
  canHover: boolean;
  screenMaxDim?: number;
}

/**
 * Pure detector: distinguishes handheld mobile phones (which can be physically rotated in hand)
 * from laptops, desktops, 2-in-1 touchscreen laptops, and large tablets (which must never be
 * CSS-rotated 90 degrees, even inside a short preview iframe or narrow browser window).
 */
export function detectIsMobileTouchDevice(signals: DeviceCapabilitySignals): boolean {
  const ua = signals.userAgent || '';
  const isHandheldUA =
    /Android|iPhone|iPod|IEMobile|Opera Mini|Mobile/i.test(ua) && !/iPad/i.test(ua);

  if (isHandheldUA) {
    return true;
  }

  return (
    signals.coarsePointer &&
    !signals.finePointer &&
    !signals.canHover &&
    signals.maxTouchPoints > 0 &&
    (signals.screenMaxDim === undefined || signals.screenMaxDim <= 1024)
  );
}

/**
 * Pure viewport geometry engine:
 * Computes logical width/height and +/-90deg CSS rotation matrix so that:
 * - On laptops, desktops, and tablets (`isMobileDevice === false`), `cssRotated` is ALWAYS `false`
 *   and `angleDeg` is ALWAYS `0` — switching between Portrait and Landscape changes the upright
 *   layout width/navigation cleanly without ever flipping the monitor sideways.
 * - On handheld mobile phones (`isMobileDevice === true`):
 *   - When `orientationMode === 'landscape'` on a portrait phone (vw < vh, e.g. OS Portrait Lock ON),
 *     the app rotates 90deg across the full length of the phone screen.
 *   - When the OS itself rotates the phone (vw >= vh), angleDeg drops to 0 (no double rotation).
 *   - When `orientationMode === 'portrait'` on a physically sideways phone (vw > vh && vh < 520),
 *     it counter-rotates cleanly back upright.
 */
export function computeViewportTransform(
  orientationMode: OrientationMode | undefined,
  viewportWidth: number,
  viewportHeight: number,
  rotationDir: LandscapeRotationDir = 'cw',
  isMobileDevice = false
): ViewportTransformSpec {
  const vw = Math.max(240, Math.round(viewportWidth || 390));
  const vh = Math.max(240, Math.round(viewportHeight || 844));
  const physicalIsLandscape = vw > vh;
  const mode = orientationMode ?? 'auto';

  if (mode === 'landscape') {
    if (isMobileDevice && !physicalIsLandscape) {
      return {
        layout: 'landscape',
        cssRotated: true,
        angleDeg: rotationDir === 'ccw' ? -90 : 90,
        logicalWidth: vh,
        logicalHeight: vw,
      };
    }
    return {
      layout: 'landscape',
      cssRotated: false,
      angleDeg: 0,
      logicalWidth: vw,
      logicalHeight: vh,
    };
  }

  if (mode === 'portrait') {
    if (isMobileDevice && physicalIsLandscape && vh < 520) {
      return {
        layout: 'portrait',
        cssRotated: true,
        angleDeg: rotationDir === 'ccw' ? 90 : -90,
        logicalWidth: vh,
        logicalHeight: vw,
      };
    }
    return {
      layout: 'portrait',
      cssRotated: false,
      angleDeg: 0,
      logicalWidth: vw,
      logicalHeight: vh,
    };
  }

  // 'auto' — follows physical device orientation naturally
  return {
    layout: physicalIsLandscape ? 'landscape' : 'portrait',
    cssRotated: false,
    angleDeg: 0,
    logicalWidth: vw,
    logicalHeight: vh,
  };
}

/**
 * Pure resolver: maps LanguagePreference ('system' | LocaleCode) + navigator languages list
 * to a registered LocaleCode ('ar' | 'en'), defaulting cleanly to 'ar' if unmatched.
 */
export function resolveLocaleFromPreference(
  languageMode: LanguagePreference | undefined,
  explicitLanguage: LocaleCode | undefined,
  navigatorLanguages: readonly string[],
  supportedCodes: readonly LocaleCode[] = ['ar', 'en']
): LocaleCode {
  const mode = languageMode ?? 'system';
  if (mode !== 'system' && supportedCodes.includes(mode)) {
    return mode;
  }

  for (const rawTag of navigatorLanguages) {
    if (!rawTag) continue;
    const primary = rawTag.toLowerCase().split('-')[0] as LocaleCode;
    if (supportedCodes.includes(primary)) {
      return primary;
    }
  }

  if (explicitLanguage && supportedCodes.includes(explicitLanguage)) {
    return explicitLanguage;
  }
  return 'ar';
}

/**
 * Attempts to apply or unlock OS Screen Orientation Lock API when running as an installed fullscreen/standalone PWA.
 * Silently no-ops on browsers (such as iOS Safari) that rely solely on physical device rotation.
 */
export async function syncScreenOrientationLock(mode: OrientationMode): Promise<void> {
  if (typeof screen === 'undefined' || !screen.orientation) return;
  const orient = screen.orientation as ScreenOrientation & {
    lock?: (orientation: 'portrait' | 'landscape' | 'any') => Promise<void>;
    unlock?: () => void;
  };

  try {
    if (mode === 'auto') {
      orient.unlock?.();
    } else if (mode === 'portrait') {
      await orient.lock?.('portrait');
    } else if (mode === 'landscape') {
      await orient.lock?.('landscape');
    }
  } catch {
    // Expected in desktop browsers or iOS where CSS/layout orientation handles display gracefully
  }
}

export const LAST_AUDIO_STORAGE_KEY = 'rouh_last_audio_ayah_v1';

export interface SavedLastAudioSession {
  globalAyahNumber: number;
  surahNumber: number;
  surahName: string;
  surahEnglishName?: string;
  ayahNumber: number;
  page: number;
  updatedAt: string;
}

export function loadLastAudioSession(): SavedLastAudioSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LAST_AUDIO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedLastAudioSession>;
    if (
      typeof parsed.globalAyahNumber === 'number' &&
      typeof parsed.surahNumber === 'number' &&
      typeof parsed.ayahNumber === 'number' &&
      typeof parsed.page === 'number' &&
      typeof parsed.surahName === 'string'
    ) {
      return parsed as SavedLastAudioSession;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLastAudioSession(session: SavedLastAudioSession): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAST_AUDIO_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota errors
  }
}
