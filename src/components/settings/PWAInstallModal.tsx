import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  MoreVertical,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { useAppSettings } from '../../hooks/useAppSettings';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { RouhEmblem } from '../common/PrayerIcons';

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: 'ios' | 'android';
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({
  isOpen,
  onClose,
  defaultTab,
}) => {
  const { t, isRtl } = useAppSettings();
  const { canPromptDirectly, isStandalone, isIOS, isInAppBrowser, promptInstall } =
    usePWAInstall();

  const [guideTab, setGuideTab] = useState<'ios' | 'android'>(() =>
    defaultTab ?? (isIOS || !canPromptDirectly ? 'ios' : 'android')
  );

  useEffect(() => {
    if (isOpen) {
      if (defaultTab) {
        setGuideTab(defaultTab);
      } else if (isIOS) {
        setGuideTab('ios');
      } else if (canPromptDirectly) {
        setGuideTab('android');
      } else {
        setGuideTab('ios');
      }
    }
  }, [isOpen, defaultTab, isIOS, canPromptDirectly]);

  if (!isOpen) return null;

  const m = t.settings.pwaModal;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={m.dialogAria}
      className="absolute inset-0 z-50 flex flex-col"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Header */}
      <div
        className="flex h-14 shrink-0 items-center justify-between border-b px-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <h2 className="truncate text-base font-bold">{m.title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={m.closeAria}
          className="smooth-press flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="app-scroll flex-1 space-y-4 p-4">
        {isStandalone ? (
          <div
            className="flex items-start gap-3 rounded-2xl border p-4"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent)',
            }}
          >
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0"
              style={{ color: 'var(--accent)' }}
            />
            <div>
              <h3 className="text-sm font-bold">{m.installedTitle}</h3>
              <p
                className="mt-1 text-xs leading-relaxed"
                style={{ color: 'var(--text-secondary)' }}
              >
                {m.installedDesc}
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* In-App WebView Warning (WhatsApp / Instagram / Telegram on iOS/Android) */}
            {isInAppBrowser && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-2xl border p-3.5"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--gold-ornament)',
                }}
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  style={{ color: 'var(--accent)' }}
                />
                <div>
                  <h3 className="text-xs font-bold">{m.inAppWarningTitle}</h3>
                  <p
                    className="mt-1 text-[11px] leading-relaxed"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {m.inAppWarningDesc}
                  </p>
                </div>
              </div>
            )}

            {/* Direct 1-Tap Android / Chromium Install Card when supported */}
            {canPromptDirectly && (
              <section
                className="space-y-3 rounded-2xl border p-4"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--accent)',
                }}
              >
                <div className="flex items-center gap-2.5">
                  <Smartphone className="h-5 w-5 shrink-0" style={{ color: 'var(--accent)' }} />
                  <h3 className="text-sm font-bold">{m.directInstallTitle}</h3>
                </div>
                <p
                  className="text-xs leading-relaxed"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {m.directInstallDesc}
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await promptInstall();
                    if (ok) onClose();
                  }}
                  className="smooth-press flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl text-sm font-bold"
                  style={{
                    backgroundColor: 'var(--accent)',
                    color: 'var(--accent-text)',
                  }}
                >
                  <Download className="h-4 w-4" />
                  <span>{m.installNowBtn}</span>
                </button>
              </section>
            )}

            {/* Platform Guide Switcher: iPhone/iPad Illustrated Diagrams vs Android/Desktop */}
            <div
              role="tablist"
              className="grid grid-cols-2 gap-1.5 rounded-2xl border p-1"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={guideTab === 'ios'}
                onClick={() => setGuideTab('ios')}
                className="smooth-press min-h-[40px] rounded-xl px-2 text-xs font-bold"
                style={{
                  backgroundColor: guideTab === 'ios' ? 'var(--accent)' : 'transparent',
                  color: guideTab === 'ios' ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
              >
                {m.iosTabLabel}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={guideTab === 'android'}
                onClick={() => setGuideTab('android')}
                className="smooth-press min-h-[40px] rounded-xl px-2 text-xs font-bold"
                style={{
                  backgroundColor: guideTab === 'android' ? 'var(--accent)' : 'transparent',
                  color: guideTab === 'android' ? 'var(--accent-text)' : 'var(--text-secondary)',
                }}
              >
                {m.androidTabLabel}
              </button>
            </div>

            {guideTab === 'ios' ? (
              /* Detailed Illustrated 3-Step iPhone & iPad Safari Guide */
              <section
                className="space-y-4 rounded-2xl border p-4"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <h3 className="text-sm font-bold">{m.iosGuideTitle}</h3>

                {/* STEP 1 + Safari Bottom Bar Vector Illustration */}
                <div
                  className="space-y-3 rounded-2xl border p-3.5"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div>
                    <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      {m.step1Title}
                    </div>
                    <p
                      className="mt-0.5 text-[11px] leading-relaxed"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {m.step1Desc}
                    </p>
                  </div>

                  {/* Detailed iPhone Safari Toolbar Illustration */}
                  <div
                    className="overflow-hidden rounded-xl border p-3"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-strong)',
                    }}
                    aria-hidden="true"
                  >
                    {/* Safari URL Capsule */}
                    <div
                      className="mx-auto mb-2.5 flex h-7 max-w-[210px] items-center justify-center gap-1.5 rounded-lg border px-3 text-[11px] font-medium"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                      dir="ltr"
                    >
                      <span className="inline-block h-2 w-2 rounded-full bg-emerald-600" />
                      <span>{m.diagramSafariUrl}</span>
                    </div>

                    {/* Safari 5-Icon Action Row with Highlighted Share Icon */}
                    <div
                      className="relative flex items-center justify-around px-2 py-1"
                      dir="ltr"
                    >
                      {/* Back chevron */}
                      <svg className="h-4 w-4 opacity-40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M15 18l-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      {/* Forward chevron */}
                      <svg className="h-4 w-4 opacity-40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M9 18l6-6-6-6" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>

                      {/* HIGHLIGHTED SHARE ICON (Square + Upward Arrow) */}
                      <div className="relative flex flex-col items-center">
                        <div
                          className="flex h-11 w-11 items-center justify-center rounded-2xl border-2 shadow-sm"
                          style={{
                            backgroundColor: 'var(--accent-soft)',
                            borderColor: 'var(--accent)',
                            color: 'var(--accent)',
                          }}
                        >
                          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1">
                            <path d="M12 3v12" strokeLinecap="round" />
                            <path d="M8 7l4-4 4 4" strokeLinecap="round" strokeLinejoin="round" />
                            <path d="M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        </div>
                        <span
                          className="mt-1 rounded-md px-2 py-0.5 text-[10px] font-bold"
                          style={{
                            backgroundColor: 'var(--accent)',
                            color: 'var(--accent-text)',
                          }}
                          dir={isRtl ? 'rtl' : 'ltr'}
                        >
                          {m.diagramShareBadge}
                        </span>
                      </div>

                      {/* Bookmarks icon */}
                      <svg className="h-4 w-4 opacity-40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M4 19.5A2.5 2.5 0 016.5 17H20" strokeLinecap="round" />
                        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z" strokeLinejoin="round" />
                      </svg>
                      {/* Tabs icon */}
                      <svg className="h-4 w-4 opacity-40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="8" y="8" width="12" height="12" rx="2" />
                        <path d="M4 16V6a2 2 0 012-2h10" strokeLinecap="round" />
                      </svg>
                    </div>
                  </div>
                </div>

                {/* STEP 2 + iOS Share Sheet "Add to Home Screen" Illustration */}
                <div
                  className="space-y-3 rounded-2xl border p-3.5"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div>
                    <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      {m.step2Title}
                    </div>
                    <p
                      className="mt-0.5 text-[11px] leading-relaxed"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {m.step2Desc}
                    </p>
                  </div>

                  {/* Detailed iOS Share Sheet Menu Illustration */}
                  <div
                    className="space-y-2 rounded-xl border p-3"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-strong)',
                    }}
                    aria-hidden="true"
                  >
                    {/* Top sheet handle + app preview */}
                    <div className="mx-auto h-1 w-9 rounded-full opacity-25" style={{ backgroundColor: 'var(--text-primary)' }} />
                    <div className="flex items-center gap-2.5 pb-1">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F5C47] text-amber-200">
                        <RouhEmblem className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-xs font-bold">{t.meta.appName}</div>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {m.diagramSafariUrl}
                        </div>
                      </div>
                    </div>

                    {/* Dimmed dummy row above */}
                    <div
                      className="flex h-8 items-center justify-between rounded-lg px-2.5 opacity-45"
                      style={{ backgroundColor: 'var(--bg-subtle)' }}
                    >
                      <div className="h-2 w-24 rounded-full" style={{ backgroundColor: 'var(--text-muted)' }} />
                      <div className="h-4 w-4 rounded" style={{ backgroundColor: 'var(--border-strong)' }} />
                    </div>

                    {/* HIGHLIGHTED "Add to Home Screen" Row */}
                    <div
                      className="flex items-center justify-between gap-2 rounded-xl border-2 px-3 py-2.5 shadow-sm"
                      style={{
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'var(--accent)',
                      }}
                    >
                      <span className="text-xs font-bold" style={{ color: 'var(--accent)' }}>
                        {m.diagramAddRow}
                      </span>
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border"
                        style={{
                          borderColor: 'var(--accent)',
                          color: 'var(--accent)',
                        }}
                      >
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                          <rect x="3" y="3" width="18" height="18" rx="4" />
                          <path d="M12 8v8M8 12h8" strokeLinecap="round" />
                        </svg>
                      </span>
                    </div>
                  </div>
                </div>

                {/* STEP 3 + Confirm "Add" & Home Screen Icon Illustration */}
                <div
                  className="space-y-3 rounded-2xl border p-3.5"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div>
                    <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      {m.step3Title}
                    </div>
                    <p
                      className="mt-0.5 text-[11px] leading-relaxed"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {m.step3Desc}
                    </p>
                  </div>

                  {/* Detailed Confirm Dialog -> Home Screen Squircle Illustration */}
                  <div
                    className="rounded-xl border p-3"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-strong)',
                    }}
                    aria-hidden="true"
                  >
                    {/* Top iOS Modal Header Bar */}
                    <div
                      className="flex items-center justify-between border-b pb-2"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {t.common.cancel}
                      </span>
                      <span className="text-[11px] font-bold">{m.diagramAddRow}</span>
                      <span
                        className="rounded-lg px-2.5 py-1 text-xs font-bold"
                        style={{
                          backgroundColor: 'var(--accent)',
                          color: 'var(--accent-text)',
                        }}
                      >
                        {m.diagramConfirmAdd}
                      </span>
                    </div>

                    {/* Resulting Home Screen App Squircle Preview */}
                    <div className="mt-3 flex items-center justify-center gap-4">
                      <div className="flex flex-col items-center">
                        <div className="flex h-14 w-14 items-center justify-center rounded-[15px] bg-[#0F5C47] text-amber-200 shadow-sm">
                          <RouhEmblem className="h-9 w-9" />
                        </div>
                        <span className="mt-1 text-xs font-bold">{t.meta.appName}</span>
                      </div>
                      <div
                        className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[11px] font-semibold"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent)',
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                        <span>{m.diagramHomeReady}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            ) : (
              /* Android & Desktop Browser Menu Guide */
              <section
                className="space-y-3.5 rounded-2xl border p-4"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <h3 className="text-sm font-bold">{m.androidMenuTitle}</h3>

                <div
                  className="flex items-center gap-3 rounded-xl border p-3"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent)',
                    }}
                  >
                    <MoreVertical className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="text-xs font-bold">{m.androidStep1Title}</div>
                    <div
                      className="mt-0.5 text-[11px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {m.androidStep1Desc}
                    </div>
                  </div>
                </div>

                <div
                  className="flex items-center gap-3 rounded-xl border p-3"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <span
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent)',
                    }}
                  >
                    <Download className="h-5 w-5" />
                  </span>
                  <div>
                    <div className="text-xs font-bold">{m.androidStep2Title}</div>
                    <div
                      className="mt-0.5 text-[11px]"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {m.androidStep2Desc}
                    </div>
                  </div>
                </div>
              </section>
            )}
          </>
        )}

        {/* Scientific & Honest Explanation about Persistence vs Backup */}
        <section
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <h3 className="text-xs font-bold">{m.honestyTitle}</h3>
          </div>
          <p
            className="mt-1.5 text-xs leading-relaxed"
            style={{ color: 'var(--text-secondary)' }}
          >
            {m.honestyDesc}
          </p>
        </section>
      </div>
    </div>
  );
};
