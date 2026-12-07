import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Download,
  ExternalLink,
  HardDriveDownload,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import { useAppSettings } from '../../hooks/useAppSettings';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import {
  inspectOfflineReadiness,
  loadSavedOfflineState,
  provisionOrSyncOfflineBundle,
  type OfflineBundleState,
} from '../../lib/offlineEngine';
import { PWAInstallModal } from '../settings/PWAInstallModal';
import { OfflineCenterModal } from '../settings/OfflineCenterModal';

export const SmartInstallOrOfflineCard: React.FC = () => {
  const { locale, t, formatNum } = useAppSettings();
  const {
    canPromptDirectly,
    isStandalone,
    isIOS,
    isAndroid,
    isIOSSafari,
    isInAppBrowser,
    isOnline,
    promptInstall,
  } = usePWAInstall();

  const [offlineState, setOfflineState] = useState<OfflineBundleState>(() =>
    loadSavedOfflineState()
  );
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [showOfflineModal, setShowOfflineModal] = useState(false);
  const [autoRunOfflineDownload, setAutoRunOfflineDownload] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [showManualOpenHint, setShowManualOpenHint] = useState(false);

  const silentSyncRanRef = useRef(false);

  const formatSizeMb = useCallback(
    (bytes: number): string => {
      const mb = Math.max(2.1, bytes / (1024 * 1024));
      return formatNum(mb.toFixed(1));
    },
    [formatNum]
  );

  // Inspect local offline cache state and run silent differential sync when online in standalone mode
  useEffect(() => {
    let active = true;
    inspectOfflineReadiness()
      .then((st) => {
        if (!active) return;
        setOfflineState(st);

        // When installed (or already enabled) and online, silently verify & update via 1.1 KB SHA-256 manifest
        if (isStandalone && isOnline && st.isReady && !silentSyncRanRef.current) {
          silentSyncRanRef.current = true;
          provisionOrSyncOfflineBundle()
            .then((res) => {
              if (active && res.ok) {
                setOfflineState(res.state);
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [isStandalone, isOnline]);

  const handleInstallClick = async () => {
    if (canPromptDirectly) {
      const accepted = await promptInstall();
      if (!accepted) {
        // User dismissed native sheet — do nothing intrusive
      }
      return;
    }
    setShowInstallModal(true);
  };

  const handleOfflineClick = () => {
    // If not yet downloaded and online, auto-trigger full offline download immediately when modal opens
    setAutoRunOfflineDownload(!offlineState.isReady && isOnline);
    setShowOfflineModal(true);
  };

  const handleCopyCurrentUrl = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
      return;
    } catch {
      // Fallback for restricted social WebViews where navigator.clipboard is blocked
    }
    try {
      const input = document.createElement('textarea');
      input.value = url;
      input.setAttribute('readonly', '');
      input.style.position = 'fixed';
      input.style.opacity = '0';
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      // Ignore
    }
  };

  const handleOpenInDefaultBrowser = () => {
    const loc = window.location;
    const ua = (navigator.userAgent || '').toLowerCase();
    // TikTok, Instagram, and Snapchat WebViews block intent:// URLs and show an OS "Cannot perform action" error.
    const isStrictWebView = /tiktok|musical_ly|bytedance|instagram|snapchat/.test(ua);

    if (isStrictWebView || isIOS) {
      handleCopyCurrentUrl();
      setShowManualOpenHint(true);
      return;
    }

    if (isAndroid) {
      // Chrome intent with safe browser_fallback_url for non-strict Android WebViews
      const pathAndQuery = `${loc.host}${loc.pathname}${loc.search}${loc.hash}`;
      const fallback = encodeURIComponent(loc.href);
      const intentUrl = `intent://${pathAndQuery}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${fallback};end`;
      handleCopyCurrentUrl();
      setShowManualOpenHint(true);
      window.location.href = intentUrl;
      return;
    }
    window.open(loc.href, '_blank', 'noopener,noreferrer');
  };

  const sa = t.home.smartAction;
  const isIOSNonSafari = isIOS && !isIOSSafari && !isInAppBrowser;

  return (
    <>
      {!isStandalone && isInAppBrowser ? (
        /* STATE A1: Social Media In-App Browser (WhatsApp, Instagram, FB, TikTok, etc.) -> Open in Default Browser first */
        <div
          className="w-full space-y-2.5 rounded-2xl border p-3.5 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--accent)',
          }}
        >
          <div className="flex items-center gap-2.5">
            <img
              src="/pwa-192x192.png"
              alt="Rouh"
              className="h-10 w-10 shrink-0 rounded-xl border object-cover"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                {locale === 'ar'
                  ? 'افتح في المتصفح الأساسي لتثبيت التطبيق'
                  : 'Open in Default Browser to Install'}
              </div>
              <div className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                {isIOS
                  ? locale === 'ar'
                    ? 'متصفح التطبيق لا يدعم التثبيت. اضغط أيقونة Safari أو ⋯ ثم «فتح في Safari».'
                    : 'In-app browsers cannot install apps. Tap the Safari icon or ⋯ → Open in Safari.'
                  : locale === 'ar'
                    ? 'متصفح التطبيق لا يدعم التثبيت المباشر. افتح الرابط في متصفح الهاتف (Chrome) ثم ثبّت.'
                    : 'In-app browsers block installation. Open in your phone browser (Chrome) to install.'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleOpenInDefaultBrowser}
              className="smooth-press flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-text)',
              }}
            >
              <ExternalLink className="h-4 w-4 shrink-0" />
              <span>
                {isIOS
                  ? locale === 'ar'
                    ? 'فتح في Safari'
                    : 'Open in Safari'
                  : locale === 'ar'
                    ? 'فتح في المتصفح الأساسي'
                    : 'Open in Default Browser'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleCopyCurrentUrl}
              aria-label={locale === 'ar' ? 'نسخ الرابط' : 'Copy link'}
              className="smooth-press flex min-h-[42px] shrink-0 items-center justify-center gap-1 rounded-xl border px-3 text-xs font-bold"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-strong)',
                color: copiedUrl ? 'var(--accent)' : 'var(--text-primary)',
              }}
            >
              {copiedUrl ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              <span>
                {copiedUrl
                  ? locale === 'ar'
                    ? 'تم النسخ'
                    : 'Copied'
                  : locale === 'ar'
                    ? 'نسخ'
                    : 'Copy'}
              </span>
            </button>
          </div>

          {showManualOpenHint && (
            <div className="space-y-2">
              <div
                role="status"
                className="rounded-xl border px-3 py-2 text-[11px] font-semibold leading-relaxed"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--accent)',
                  color: 'var(--text-primary)',
                }}
              >
                {isIOS
                  ? locale === 'ar'
                    ? 'تم نسخ الرابط ✓ — اضغط (⋯) أو أيقونة Safari أسفل الشاشة ثم اختر «فتح في Safari»، أو الصقه مباشرة في Safari.'
                    : 'Link copied ✓ — Tap (⋯) or the Safari icon and choose "Open in Safari", or paste directly in Safari.'
                  : locale === 'ar'
                    ? 'تم نسخ الرابط ✓ — اضغط على النقاط الثلاث (⋯) أو (⋮) أعلى الشاشة ثم اختر «فتح في المتصفح»، أو الصقه في Chrome.'
                    : 'Link copied ✓ — Tap the menu (⋯ / ⋮) at the top corner and choose "Open in browser", or paste in Chrome.'}
              </div>
              <img
                src="/guides/inapp-open.svg"
                alt={locale === 'ar' ? 'شرح الفتح في المتصفح الأساسي' : 'Open in default browser guide'}
                className="w-full rounded-xl border object-contain"
                style={{ borderColor: 'var(--border-strong)' }}
                loading="lazy"
              />
            </div>
          )}
        </div>
      ) : !isStandalone && isIOSNonSafari ? (
        /* STATE A2: iPhone / iPad opened in Chrome/Firefox/Edge instead of Safari -> Guide to Safari */
        <div
          className="w-full space-y-2.5 rounded-2xl border p-3.5 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--accent)',
          }}
        >
          <div className="flex items-center gap-2.5">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              <Compass className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                {locale === 'ar'
                  ? 'التثبيت على آيفون يتطلب متصفح Safari'
                  : 'Open in Safari to Install on iPhone'}
              </div>
              <div className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                {locale === 'ar'
                  ? 'انسخ الرابط وافتحه في Safari، ثم اضغط مشاركة ← إضافة إلى الشاشة الرئيسية.'
                  : 'Copy the link, open it in Safari, then tap Share → Add to Home Screen.'}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleCopyCurrentUrl}
            className="smooth-press flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-text)',
            }}
          >
            {copiedUrl ? <Check className="h-4 w-4 shrink-0" /> : <Copy className="h-4 w-4 shrink-0" />}
            <span>
              {copiedUrl
                ? locale === 'ar'
                  ? 'تم نسخ الرابط — الصقه في Safari'
                  : 'Link Copied — Paste in Safari'
                : locale === 'ar'
                  ? 'نسخ الرابط للفتح في Safari'
                  : 'Copy Link to Open in Safari'}
            </span>
          </button>
        </div>
      ) : !isStandalone ? (
        /* STATE A3: Supported Default Browser & App NOT Installed -> Store-Style Install Card */
        <div
          className="w-full space-y-3 rounded-2xl border p-3.5 shadow-sm"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--accent)',
          }}
        >
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                src="/pwa-192x192.png"
                alt="Rouh"
                className="h-11 w-11 shrink-0 rounded-xl border object-cover shadow-xs"
                style={{ borderColor: 'var(--border-subtle)' }}
              />
              <div className="min-w-0">
                <div className="truncate text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  {sa.installTitle}
                </div>
                <div
                  className="mt-0.5 line-clamp-1 text-[11px]"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {canPromptDirectly
                    ? sa.installDirectSub
                    : isIOS
                      ? sa.installIosSub
                      : sa.installManualSub}
                </div>
              </div>
            </div>

            <span
              className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              {locale === 'ar' ? 'تثبيت فوري' : 'Instant App'}
            </span>
          </div>

          {/* Store-Style Action Badge(s) tailored to platform */}
          <div className={`grid gap-2 ${isAndroid || isIOS ? 'grid-cols-1' : 'grid-cols-2'}`}>
            {/* Android / Google Play Style Badge (Shown on Android & Desktop) */}
            {!isIOS && (
              <button
                type="button"
                onClick={handleInstallClick}
                aria-label={locale === 'ar' ? 'تثبيت على أندرويد' : 'Install for Android'}
                className="smooth-press flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-3 py-1.5 text-start shadow-xs transition-opacity hover:opacity-95"
                style={{
                  backgroundColor: '#0B1411',
                  borderColor: 'var(--accent)',
                  color: '#FFFFFF',
                }}
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" aria-hidden="true">
                  <path fill="#34D399" d="M3.6 2.3c-.4.4-.6 1-.6 1.7v16c0 .7.2 1.3.6 1.7l.1.1 9-9v-.2l-9-9-.1-.3z" />
                  <path fill="#FBBF24" d="M15.7 15.1l-3-3v-.2l3-3 .1.1 3.5 2c1 .6 1 1.5 0 2.1l-3.5 2-.1 0z" />
                  <path fill="#F87171" d="M15.8 15l-3.1-3.1-9.1 9.1c.3.4.9.4 1.6 0l10.6-6z" />
                  <path fill="#60A5FA" d="M15.8 9L5.2 3c-.7-.4-1.3-.4-1.6 0l9.1 9.1L15.8 9z" />
                </svg>
                <div className="min-w-0 leading-tight">
                  <div className="truncate text-[9px] font-medium text-white/75">
                    {locale === 'ar' ? 'تثبيت مباشر' : 'GET IT FOR'}
                  </div>
                  <div className="truncate text-xs font-bold text-white">
                    {locale === 'ar' ? 'أندرويد · Android' : 'Android'}
                  </div>
                </div>
              </button>
            )}

            {/* iPhone / Safari App Store Style Badge (Shown on iOS Safari & Desktop) */}
            {!isAndroid && (
              <button
                type="button"
                onClick={handleInstallClick}
                aria-label={locale === 'ar' ? 'تثبيت على آيفون عبر Safari' : 'Install for iPhone via Safari'}
                className="smooth-press flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-3 py-1.5 text-start shadow-xs transition-opacity hover:opacity-95"
                style={{
                  backgroundColor: '#0B1411',
                  borderColor: isIOS ? 'var(--accent)' : 'rgba(255,255,255,0.16)',
                  color: '#FFFFFF',
                }}
              >
                <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 shrink-0 text-white" aria-hidden="true">
                  <path d="M16.37 12.82c-.02-2.22 1.81-3.29 1.89-3.34-1.03-1.51-2.64-1.71-3.2-1.74-1.35-.14-2.66.81-3.35.81-.7 0-1.76-.79-2.9-.77-1.48.02-2.86.87-3.62 2.2-1.55 2.7-.4 6.69 1.11 8.88.74 1.07 1.62 2.27 2.78 2.22 1.12-.04 1.54-.72 2.89-.72 1.35 0 1.73.72 2.91.7 1.2-.02 1.96-1.09 2.69-2.16.86-1.24 1.21-2.45 1.23-2.51-.03-.01-2.41-.93-2.43-3.57zM14.17 6.39c.61-.75 1.03-1.78.92-2.82-.89.04-1.97.59-2.61 1.34-.57.66-1.07 1.71-.94 2.73.99.08 2.01-.5 2.63-1.25z" />
                </svg>
                <div className="min-w-0 leading-tight">
                  <div className="truncate text-[9px] font-medium text-white/75">
                    {locale === 'ar' ? 'تثبيت عبر Safari' : 'Install via Safari'}
                  </div>
                  <div className="truncate text-xs font-bold text-white">
                    {locale === 'ar' ? 'آيفون · iOS' : 'iPhone & iPad'}
                  </div>
                </div>
              </button>
            )}
          </div>
        </div>
      ) : (
        /* STATE B: App IS Installed -> Install Button Disappears & Offline Mode Button Appears in Its Exact Slot */
        <button
          type="button"
          onClick={handleOfflineClick}
          className="smooth-press flex min-h-[62px] w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-start"
          style={{
            backgroundColor: offlineState.isReady ? 'var(--bg-surface)' : 'var(--accent-soft)',
            borderColor: offlineState.isReady ? 'var(--border-strong)' : 'var(--accent)',
          }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: offlineState.isReady ? 'var(--accent-soft)' : 'var(--bg-surface)',
                color: 'var(--accent)',
              }}
            >
              {!isOnline ? (
                <WifiOff className="h-5 w-5" />
              ) : offlineState.isReady ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <HardDriveDownload className="h-5 w-5" />
              )}
            </span>

            <div className="min-w-0">
              <div className="truncate text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                {offlineState.isReady ? sa.offlineReadyTitle : sa.offlineSetupTitle}
              </div>
              <div
                className="mt-0.5 line-clamp-2 text-[11px] leading-snug"
                style={{ color: 'var(--text-secondary)' }}
              >
                {!isOnline
                  ? sa.offlineActiveSub
                  : offlineState.isReady
                    ? sa.offlineSyncedSub(formatSizeMb(offlineState.totalCachedBytes))
                    : sa.offlinePromptSub}
              </div>
            </div>
          </div>

          <span
            className="shrink-0 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold"
            style={{
              backgroundColor: offlineState.isReady ? 'var(--bg-subtle)' : 'var(--accent)',
              color: offlineState.isReady ? 'var(--accent)' : 'var(--accent-text)',
            }}
          >
            {offlineState.isReady ? sa.offlineManageBtn : sa.offlineDownloadBtn}
          </span>
        </button>
      )}

      <PWAInstallModal
        isOpen={showInstallModal}
        onClose={() => setShowInstallModal(false)}
      />

      <OfflineCenterAutoRunnerModal
        isOpen={showOfflineModal}
        autoStart={autoRunOfflineDownload}
        onClose={() => {
          setShowOfflineModal(false);
          setAutoRunOfflineDownload(false);
        }}
        onStateUpdated={setOfflineState}
      />
    </>
  );
};

interface AutoRunnerProps {
  isOpen: boolean;
  autoStart: boolean;
  onClose: () => void;
  onStateUpdated: (st: OfflineBundleState) => void;
}

const OfflineCenterAutoRunnerModal: React.FC<AutoRunnerProps> = ({
  isOpen,
  autoStart,
  onClose,
  onStateUpdated,
}) => {
  return (
    <OfflineCenterModal
      isOpen={isOpen}
      autoStartOnOpen={autoStart}
      onClose={onClose}
      onStateUpdated={onStateUpdated}
    />
  );
};
