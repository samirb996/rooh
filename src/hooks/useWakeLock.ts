import { useCallback, useEffect, useRef, useState } from 'react';
import type { LocaleCode } from '../i18n/types';

interface WakeLockSentinelLike {
  released: boolean;
  release: () => Promise<void>;
  addEventListener: (type: string, listener: () => void) => void;
}

export function useWakeLock(locale: LocaleCode = 'ar') {
  const isSupported =
    typeof navigator !== 'undefined' &&
    'wakeLock' in navigator &&
    typeof (navigator as unknown as { wakeLock?: { request?: unknown } }).wakeLock?.request ===
      'function';

  const [isActive, setIsActive] = useState(false);
  const [errorCode, setErrorCode] = useState<'unsupported' | 'blocked' | null>(null);
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);
  const wantedRef = useRef(false);

  const acquire = useCallback(async () => {
    if (!isSupported) {
      setErrorCode('unsupported');
      return false;
    }
    try {
      const wl = (
        navigator as unknown as {
          wakeLock: { request: (type: 'screen') => Promise<WakeLockSentinelLike> };
        }
      ).wakeLock;
      const sentinel = await wl.request('screen');
      sentinelRef.current = sentinel;
      wantedRef.current = true;
      setIsActive(true);
      setErrorCode(null);

      sentinel.addEventListener('release', () => {
        if (!wantedRef.current) {
          setIsActive(false);
        }
      });
      return true;
    } catch {
      setIsActive(false);
      setErrorCode('blocked');
      return false;
    }
  }, [isSupported]);

  const release = useCallback(async () => {
    wantedRef.current = false;
    setErrorCode(null);
    if (sentinelRef.current) {
      try {
        await sentinelRef.current.release();
      } catch {
        // Ignore already released
      }
      sentinelRef.current = null;
    }
    setIsActive(false);
  }, []);

  // Re-acquire wake lock automatically when tab returns to foreground
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && wantedRef.current) {
        acquire().catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (sentinelRef.current) {
        sentinelRef.current.release().catch(() => {});
      }
    };
  }, [acquire]);

  const error =
    errorCode === 'unsupported'
      ? locale === 'ar'
        ? 'متصفح الجهاز الحالي لا يدعم ميزة إبقاء الشاشة نشطة (Wake Lock API).'
        : 'Screen Wake Lock API is not supported in this browser.'
      : errorCode === 'blocked'
        ? locale === 'ar'
          ? 'تعذر تفعيل إبقاء الشاشة نشطة (قد يمنع المتصفح ذلك في وضع توفير البطارية أو داخل إطار معاينة).'
          : 'Could not activate Screen Wake Lock (may be restricted in Low Power Mode or preview frames).'
        : null;

  return {
    isSupported,
    isActive,
    error,
    acquire,
    release,
  };
}
