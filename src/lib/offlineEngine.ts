import type { DataManifest } from '../types/domain';
import { requestAndCheckPersistentStorage } from '../db/database';

export const ROUH_CORE_CACHE = 'rouh-offline-core-v1';
export const OFFLINE_STATE_STORAGE_KEY = 'rouh_offline_bundle_v1';

export interface OfflineBundleState {
  isReady: boolean;
  quranSha256: string | null;
  adhkarSha256: string | null;
  cachedAssetsCount: number;
  totalCachedBytes: number;
  persistedStorage: boolean;
  lastSyncedAt: string | null;
  lastVerifiedAt: string | null;
}

export type SyncDecision = 'not_downloaded' | 'update_available' | 'up_to_date';

export interface PlatformInstallInfo {
  isStandalone: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  isIOSSafari: boolean;
  isInAppBrowser: boolean;
}

/**
 * Pure, deterministic detector for OS, browser capability, in-app WebViews, and standalone PWA state.
 * Testable in Node without DOM globals.
 */
export function detectPlatformAndStandalone(input: {
  userAgent: string;
  platform?: string;
  maxTouchPoints?: number;
  displayModeStandalone: boolean;
  navigatorStandalone: boolean;
  referrer?: string;
  search?: string;
}): PlatformInstallInfo {
  const ua = input.userAgent.toLowerCase();
  const isIOS =
    /iphone|ipad|ipod/.test(ua) ||
    (input.platform === 'MacIntel' && (input.maxTouchPoints ?? 0) > 1);
  const isAndroid = /android/.test(ua);

  // Detect common social/messaging in-app WebViews where PWA installation is blocked until opened in Safari/Chrome
  const isInAppBrowser =
    /fban|fbav|fb_iab|instagram|whatsapp|telegram|tiktok|musical_ly|bytedance|snapchat|twitter|linkedinapp|messenger|micromessenger|line\/|gsa\/|wv\)/.test(
      ua
    );

  // True iOS Safari (excludes CriOS, FxiOS, EdgiOS, OPiOS, DuckDuckGo, and in-app WebViews)
  const isIOSSafari =
    isIOS &&
    /safari/.test(ua) &&
    !/crios|fxios|edgios|opios|duckduckgo/.test(ua) &&
    !isInAppBrowser;

  const isTwa = Boolean(input.referrer && input.referrer.startsWith('android-app://'));
  const forcedStandaloneParam = Boolean(
    input.search && /(?:^|[?&])standalone=1(?:&|$)/.test(input.search)
  );

  const isStandalone =
    input.displayModeStandalone ||
    input.navigatorStandalone ||
    isTwa ||
    forcedStandaloneParam;

  return {
    isStandalone,
    isIOS,
    isAndroid,
    isIOSSafari,
    isInAppBrowser,
  };
}

/**
 * Pure differential sync evaluator: compares locally stored SHA-256 dataset hashes
 * against the lightweight 1.1 KB remote data-manifest.json so unchanged 1.9 MB Quran files
 * are NEVER re-downloaded unnecessarily.
 */
export function evaluateSyncDecision(
  localState: OfflineBundleState | null,
  remoteManifest: DataManifest | null
): SyncDecision {
  if (!localState || !localState.isReady || !localState.quranSha256 || !localState.adhkarSha256) {
    return 'not_downloaded';
  }
  if (!remoteManifest) {
    return 'up_to_date';
  }
  const remoteQuranHash = remoteManifest.files['quran-uthmani.json']?.sha256 ?? null;
  const remoteAdhkarHash = remoteManifest.files['adhkar.json']?.sha256 ?? null;
  if (
    (remoteQuranHash && remoteQuranHash !== localState.quranSha256) ||
    (remoteAdhkarHash && remoteAdhkarHash !== localState.adhkarSha256)
  ) {
    return 'update_available';
  }
  return 'up_to_date';
}

export function loadSavedOfflineState(): OfflineBundleState {
  const empty: OfflineBundleState = {
    isReady: false,
    quranSha256: null,
    adhkarSha256: null,
    cachedAssetsCount: 0,
    totalCachedBytes: 0,
    persistedStorage: false,
    lastSyncedAt: null,
    lastVerifiedAt: null,
  };
  if (typeof window === 'undefined') return empty;
  try {
    const raw = window.localStorage.getItem(OFFLINE_STATE_STORAGE_KEY);
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<OfflineBundleState>;
    return {
      ...empty,
      ...parsed,
    };
  } catch {
    return empty;
  }
}

export function saveOfflineState(state: OfflineBundleState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OFFLINE_STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors on localStorage
  }
}

/**
 * Collects all critical same-origin URLs required for 100% zero-internet startup and usage:
 * HTML shell, PWA manifest, icons, currently loaded JS/CSS bundles, @fontsource .woff2 fonts, and Quran/Adhkar JSON.
 */
export function collectCriticalSameOriginUrls(): string[] {
  const coreUrls = new Set<string>([
    '/',
    '/index.html',
    '/icon.svg',
    '/apple-touch-icon.png',
    '/pwa-192x192.png',
    '/pwa-512x512.png',
    '/pwa-maskable-512x512.png',
    '/data/data-manifest.json',
    '/data/adhkar.json',
    '/data/quran-uthmani.json',
  ]);

  if (typeof document !== 'undefined' && typeof window !== 'undefined') {
    const origin = window.location.origin;

    // Manifest link if injected
    document.querySelectorAll('link[rel="manifest"], link[rel="stylesheet"], link[rel="preload"]').forEach((el) => {
      const href = el.getAttribute('href');
      if (href) {
        try {
          const u = new URL(href, origin);
          if (u.origin === origin) coreUrls.add(u.pathname + u.search);
        } catch {
          // Ignore malformed URL
        }
      }
    });

    // Loaded module scripts
    document.querySelectorAll('script[src]').forEach((el) => {
      const src = el.getAttribute('src');
      if (src && !src.includes('/@vite/client')) {
        try {
          const u = new URL(src, origin);
          if (u.origin === origin) coreUrls.add(u.pathname + u.search);
        } catch {
          // Ignore malformed URL
        }
      }
    });

    // Extract same-origin .woff2 font URLs from active CSS stylesheets (@fontsource/amiri-quran & ibm-plex-sans-arabic)
    try {
      for (const sheet of Array.from(document.styleSheets)) {
        let rules: CSSRuleList | undefined;
        try {
          rules = sheet.cssRules;
        } catch {
          continue;
        }
        if (!rules) continue;
        for (const rule of Array.from(rules)) {
          if (rule.cssText && rule.cssText.includes('.woff2')) {
            const matches = rule.cssText.matchAll(/url\(["']?([^"')]+?\.woff2[^"')]*)["']?\)/g);
            for (const m of matches) {
              if (m[1]) {
                try {
                  const base = sheet.href ?? origin;
                  const u = new URL(m[1], base);
                  if (u.origin === origin) coreUrls.add(u.pathname + u.search);
                } catch {
                  // Ignore
                }
              }
            }
          }
        }
      }
    } catch {
      // Ignore stylesheet inspection issues
    }

    // Also include already-fetched same-origin static resources from PerformanceResourceTiming
    if (typeof performance !== 'undefined' && typeof performance.getEntriesByType === 'function') {
      const resources = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
      for (const r of resources) {
        try {
          const u = new URL(r.name);
          if (
            u.origin === origin &&
            !u.pathname.startsWith('/@') &&
            !u.pathname.includes('node_modules/.vite') &&
            /\.(js|css|woff2|woff|png|svg|json)$/i.test(u.pathname)
          ) {
            coreUrls.add(u.pathname);
          }
        } catch {
          // Ignore
        }
      }
    }
  }

  return Array.from(coreUrls);
}

/**
 * Offline-resilient static JSON loader:
 * 1. Serves immediately from `ROUH_CORE_CACHE` (or any Workbox precache) when offline or already cached.
 * 2. Falls back to network and stores a copy in `ROUH_CORE_CACHE`.
 */
export async function fetchStaticJsonOfflineFirst<T>(path: string): Promise<T> {
  if (typeof caches !== 'undefined') {
    try {
      const coreCache = await caches.open(ROUH_CORE_CACHE);
      const cached = await coreCache.match(path, { ignoreSearch: true });
      if (cached && cached.ok) {
        return (await cached.json()) as T;
      }
      const anyCached = await caches.match(path, { ignoreSearch: true });
      if (anyCached && anyCached.ok) {
        return (await anyCached.json()) as T;
      }
    } catch {
      // Continue to network fetch
    }
  }

  const res = await fetch(path);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }

  if (typeof caches !== 'undefined') {
    try {
      const coreCache = await caches.open(ROUH_CORE_CACHE);
      await coreCache.put(path, res.clone());
    } catch {
      // Ignore cache write errors
    }
  }

  return (await res.json()) as T;
}

export interface OfflineProvisionProgress {
  stepIndex: number;
  totalSteps: number;
  percent: number;
  stepKey: 'shell' | 'fonts' | 'datasets' | 'persistence';
}

export interface OfflineProvisionResult {
  ok: boolean;
  updatedFromNetwork: boolean;
  state: OfflineBundleState;
  error?: string;
}

/**
 * Inspects real Cache Storage (both `ROUH_CORE_CACHE` and Workbox precache) to verify
 * whether Quran + Adhkar datasets and app shell are genuinely present on the user's device.
 */
export async function inspectOfflineReadiness(): Promise<OfflineBundleState> {
  const saved = loadSavedOfflineState();
  if (typeof caches === 'undefined') {
    return saved;
  }

  try {
    const quranMatch = await caches.match('/data/quran-uthmani.json', { ignoreSearch: true });
    const adhkarMatch = await caches.match('/data/adhkar.json', { ignoreSearch: true });
    const manifestMatch = await caches.match('/data/data-manifest.json', { ignoreSearch: true });

    let manifestData: DataManifest | null = null;
    if (manifestMatch && manifestMatch.ok) {
      try {
        manifestData = (await manifestMatch.clone().json()) as DataManifest;
      } catch {
        manifestData = null;
      }
    }

    let cachedAssetsCount = saved.cachedAssetsCount;
    try {
      const hasCore = await caches.has(ROUH_CORE_CACHE);
      if (hasCore) {
        const coreCache = await caches.open(ROUH_CORE_CACHE);
        const keys = await coreCache.keys();
        cachedAssetsCount = Math.max(cachedAssetsCount, keys.length);
      }
    } catch {
      // Ignore
    }

    const storageStatus = await requestAndCheckPersistentStorage();
    const bothDatasetsPresent = Boolean(quranMatch?.ok && adhkarMatch?.ok);

    const nextState: OfflineBundleState = {
      isReady: bothDatasetsPresent,
      quranSha256:
        saved.quranSha256 ?? manifestData?.files['quran-uthmani.json']?.sha256 ?? (bothDatasetsPresent ? 'precache-verified' : null),
      adhkarSha256:
        saved.adhkarSha256 ?? manifestData?.files['adhkar.json']?.sha256 ?? (bothDatasetsPresent ? 'precache-verified' : null),
      cachedAssetsCount,
      totalCachedBytes:
        storageStatus.usageBytes ??
        saved.totalCachedBytes ??
        ((manifestData?.files['quran-uthmani.json']?.bytes ?? 1909365) +
          (manifestData?.files['adhkar.json']?.bytes ?? 43598)),
      persistedStorage: storageStatus.persisted,
      lastSyncedAt: saved.lastSyncedAt,
      lastVerifiedAt: new Date().toISOString(),
    };

    if (bothDatasetsPresent) {
      saveOfflineState(nextState);
    }
    return nextState;
  } catch {
    return saved;
  }
}

/**
 * Executes full offline provisioning or smart differential update:
 * - Zero backend / zero Cloudflare Worker usage: fetches pure static assets only when missing or updated.
 * - Works offline too: if `!navigator.onLine`, verifies local Cache Storage without failing.
 */
export async function provisionOrSyncOfflineBundle(
  onProgress?: (p: OfflineProvisionProgress) => void
): Promise<OfflineProvisionResult> {
  const currentSaved = loadSavedOfflineState();
  const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

  if (typeof caches === 'undefined') {
    return {
      ok: false,
      updatedFromNetwork: false,
      state: currentSaved,
      error: 'CACHE_API_UNSUPPORTED',
    };
  }

  try {
    // Step 1: Service Worker & App Shell
    onProgress?.({ stepIndex: 1, totalSteps: 4, percent: 15, stepKey: 'shell' });
    if (isOnline && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.update();
        }
      } catch {
        // Non-fatal in dev or restricted frames
      }
    }

    const coreCache = await caches.open(ROUH_CORE_CACHE);
    const urls = collectCriticalSameOriginUrls();
    const shellAndFontUrls = urls.filter((u) => !u.startsWith('/data/'));

    // Step 2: Warm Shell + Fonts (.woff2)
    onProgress?.({ stepIndex: 2, totalSteps: 4, percent: 45, stepKey: 'fonts' });
    if (isOnline) {
      await Promise.all(
        shellAndFontUrls.map(async (url) => {
          try {
            const existing = await coreCache.match(url, { ignoreSearch: false });
            if (existing && existing.ok && !url.endsWith('.html') && url !== '/') {
              return;
            }
            const res = await fetch(url, { cache: 'no-cache' });
            if (res.ok) {
              await coreCache.put(url, res.clone());
            }
          } catch {
            // Skip non-critical optional asset if unavailable in dev
          }
        })
      );
    }

    // Step 3: Smart Differential Dataset Sync (data-manifest.json -> 1.1 KB SHA-256 check)
    onProgress?.({ stepIndex: 3, totalSteps: 4, percent: 75, stepKey: 'datasets' });
    let remoteManifest: DataManifest | null = null;
    let updatedFromNetwork = false;

    if (isOnline) {
      try {
        const manifestRes = await fetch('/data/data-manifest.json', { cache: 'no-cache' });
        if (manifestRes.ok) {
          await coreCache.put('/data/data-manifest.json', manifestRes.clone());
          remoteManifest = (await manifestRes.json()) as DataManifest;
        }
      } catch {
        remoteManifest = null;
      }
    }

    const decision = evaluateSyncDecision(currentSaved, remoteManifest);
    const existingQuran = await caches.match('/data/quran-uthmani.json', { ignoreSearch: true });
    const existingAdhkar = await caches.match('/data/adhkar.json', { ignoreSearch: true });

    if (isOnline && (decision !== 'up_to_date' || !existingQuran?.ok || !existingAdhkar?.ok)) {
      const [adhkarRes, quranRes] = await Promise.all([
        fetch('/data/adhkar.json', { cache: decision === 'update_available' ? 'reload' : 'default' }),
        fetch('/data/quran-uthmani.json', { cache: decision === 'update_available' ? 'reload' : 'default' }),
      ]);

      if (!adhkarRes.ok || !quranRes.ok) {
        throw new Error('DATASET_FETCH_FAILED');
      }

      // Validate JSON parse integrity before committing to offline cache
      await Promise.all([adhkarRes.clone().json(), quranRes.clone().json()]);
      await Promise.all([
        coreCache.put('/data/adhkar.json', adhkarRes),
        coreCache.put('/data/quran-uthmani.json', quranRes),
      ]);
      updatedFromNetwork = true;
    } else if (!isOnline && (!existingQuran?.ok || !existingAdhkar?.ok)) {
      return {
        ok: false,
        updatedFromNetwork: false,
        state: currentSaved,
        error: 'OFFLINE_NOT_YET_CACHED',
      };
    }

    // Ensure document fonts are ready in memory
    if (typeof document !== 'undefined' && document.fonts) {
      try {
        await document.fonts.ready;
      } catch {
        // Ignore
      }
    }

    // Step 4: Persistent Storage Lock & Final Verification
    onProgress?.({ stepIndex: 4, totalSteps: 4, percent: 100, stepKey: 'persistence' });
    const storageStatus = await requestAndCheckPersistentStorage();
    const keys = await coreCache.keys();

    const finalManifest =
      remoteManifest ??
      (await (async () => {
        const m = await caches.match('/data/data-manifest.json', { ignoreSearch: true });
        return m && m.ok ? ((await m.json()) as DataManifest) : null;
      })());

    const nowIso = new Date().toISOString();
    const nextState: OfflineBundleState = {
      isReady: true,
      quranSha256:
        finalManifest?.files['quran-uthmani.json']?.sha256 ?? currentSaved.quranSha256 ?? 'verified',
      adhkarSha256:
        finalManifest?.files['adhkar.json']?.sha256 ?? currentSaved.adhkarSha256 ?? 'verified',
      cachedAssetsCount: keys.length,
      totalCachedBytes:
        storageStatus.usageBytes ??
        ((finalManifest?.files['quran-uthmani.json']?.bytes ?? 1909365) +
          (finalManifest?.files['adhkar.json']?.bytes ?? 43598)),
      persistedStorage: storageStatus.persisted,
      lastSyncedAt: isOnline ? nowIso : currentSaved.lastSyncedAt ?? nowIso,
      lastVerifiedAt: nowIso,
    };

    saveOfflineState(nextState);
    return {
      ok: true,
      updatedFromNetwork,
      state: nextState,
    };
  } catch (err) {
    return {
      ok: false,
      updatedFromNetwork: false,
      state: currentSaved,
      error: err instanceof Error ? err.message : 'SYNC_ERROR',
    };
  }
}
