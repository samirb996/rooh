import { registerSW } from 'virtual:pwa-register';

const LAST_CHECK_STORAGE_KEY = 'rooh_last_sw_update_check_ms';
const CHECK_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes when online

export interface PwaUpdateState {
  updateAvailable: boolean;
  isChecking: boolean;
  lastCheckedAt: number | null;
}

type UpdateListener = (state: PwaUpdateState) => void;

let activeRegistration: ServiceWorkerRegistration | null = null;
let initialized = false;
let state: PwaUpdateState = {
  updateAvailable: false,
  isChecking: false,
  lastCheckedAt: (() => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem(LAST_CHECK_STORAGE_KEY);
      const parsed = raw ? Number(raw) : NaN;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    } catch {
      return null;
    }
  })(),
};

const listeners = new Set<UpdateListener>();

function emit(patch: Partial<PwaUpdateState>): void {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn(state));
}

export function getPwaUpdateState(): PwaUpdateState {
  return state;
}

export function subscribePwaUpdate(listener: UpdateListener): () => void {
  listeners.add(listener);
  listener(state);
  return () => {
    listeners.delete(listener);
  };
}

function recordCheckTimestamp(): void {
  const now = Date.now();
  try {
    window.localStorage.setItem(LAST_CHECK_STORAGE_KEY, String(now));
  } catch {
    // Ignore storage quota errors
  }
  emit({ lastCheckedAt: now });
}

function shouldRunScheduledCheck(): boolean {
  if (typeof navigator === 'undefined' || !navigator.onLine) return false;
  if (!state.lastCheckedAt) return true;
  return Date.now() - state.lastCheckedAt >= CHECK_INTERVAL_MS;
}

export async function checkForAppUpdateNow(force = true): Promise<'updated' | 'up_to_date' | 'offline' | 'unsupported'> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return 'unsupported';
  }
  if (!navigator.onLine) {
    return 'offline';
  }
  if (!force && !shouldRunScheduledCheck()) {
    return 'up_to_date';
  }

  emit({ isChecking: true });
  try {
    const reg = activeRegistration ?? (await navigator.serviceWorker.getRegistration()) ?? null;
    if (!reg) {
      emit({ isChecking: false });
      return 'unsupported';
    }
    activeRegistration = reg;
    await reg.update();
    recordCheckTimestamp();

    const hasWaitingOrInstalling = Boolean(reg.waiting || reg.installing);
    if (hasWaitingOrInstalling) {
      emit({ updateAvailable: true, isChecking: false });
      return 'updated';
    }
    emit({ isChecking: false });
    return state.updateAvailable ? 'updated' : 'up_to_date';
  } catch {
    emit({ isChecking: false });
    return 'up_to_date';
  }
}

export function applyAppUpdateReload(): void {
  if (typeof window === 'undefined') return;
  if (activeRegistration?.waiting) {
    activeRegistration.waiting.postMessage({ type: 'SKIP_WAITING' });
  }
  window.location.reload();
}

export function initPwaAutoUpdater(): void {
  if (initialized || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  initialized = true;

  let hadControllerOnLoad = Boolean(navigator.serviceWorker.controller);

  // When a newly installed Service Worker claims this client, notify UI so user can refresh cleanly
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadControllerOnLoad) {
      emit({ updateAvailable: true });
    } else {
      hadControllerOnLoad = true;
    }
  });

  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      activeRegistration = registration;

      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;
        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed' && navigator.serviceWorker.controller) {
            emit({ updateAvailable: true });
          }
        });
      });

      // Run initial update check on launch when online so fresh deployments apply promptly
      if (navigator.onLine) {
        checkForAppUpdateNow(true).catch(() => {});
      }

      // Check once per hour if 24 hours have elapsed while online
      window.setInterval(() => {
        if (shouldRunScheduledCheck()) {
          checkForAppUpdateNow(false).catch(() => {});
        }
      }, 60 * 60 * 1000);
    },
  });

  // Also check when returning to app or when internet reconnects (if >= 24h since last check)
  const triggerIfDue = () => {
    if (shouldRunScheduledCheck()) {
      checkForAppUpdateNow(false).catch(() => {});
    }
  };

  window.addEventListener('online', triggerIfDue);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      triggerIfDue();
    }
  });
}
