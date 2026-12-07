import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { useAppSettings } from '../../hooks/useAppSettings';
import { usePWAInstall } from '../../hooks/usePWAInstall';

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
  const { locale, t, formatNum } = useAppSettings();
  const { canPromptDirectly, isStandalone, isIOS, isInAppBrowser, promptInstall } =
    usePWAInstall();

  const [guideTab, setGuideTab] = useState<'ios' | 'android'>(() =>
    defaultTab ?? (isIOS ? 'ios' : 'android')
  );

  useEffect(() => {
    if (isOpen) {
      if (defaultTab) {
        setGuideTab(defaultTab);
      } else if (isIOS) {
        setGuideTab('ios');
      } else {
        setGuideTab('android');
      }
    }
  }, [isOpen, defaultTab, isIOS]);

  if (!isOpen) return null;

  const m = t.settings.pwaModal;

  const iosSteps = [
    {
      step: 1,
      title: m.step1Title,
      desc: m.step1Desc,
      img: '/guides/ios-step-1.svg',
    },
    {
      step: 2,
      title: m.step2Title,
      desc: m.step2Desc,
      img: '/guides/ios-step-2.svg',
    },
    {
      step: 3,
      title: m.step3Title,
      desc: m.step3Desc,
      img: '/guides/ios-step-3.svg',
    },
  ];

  const androidSteps = [
    {
      step: 1,
      title: m.androidStep1Title,
      desc: m.androidStep1Desc,
      img: '/guides/android-step-1.svg',
    },
    {
      step: 2,
      title: m.androidStep2Title,
      desc: m.androidStep2Desc,
      img: '/guides/android-step-2.svg',
    },
    {
      step: 3,
      title: locale === 'ar' ? 'اضغط «تثبيت» لتأكيد الإضافة' : 'Tap "Install" to confirm',
      desc:
        locale === 'ar'
          ? 'ستظهر أيقونة «رووح» مباشرة على شاشة هاتفك الرئيسية ويعمل التطبيق بلا إنترنت.'
          : 'The Rouh icon will appear on your home screen and work 100% offline.',
      img: '/guides/android-step-3.svg',
    },
  ];

  const activeSteps = guideTab === 'ios' ? iosSteps : androidSteps;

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
            {/* In-App WebView Warning (WhatsApp / Instagram / TikTok / Telegram) with Visual Guide */}
            {isInAppBrowser && (
              <div
                role="alert"
                className="space-y-2.5 rounded-2xl border p-3.5"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--gold-ornament)',
                }}
              >
                <div className="flex items-start gap-2.5">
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
                <img
                  src="/guides/inapp-open.svg"
                  alt={m.inAppWarningTitle}
                  className="w-full rounded-xl border object-contain"
                  style={{ borderColor: 'var(--border-strong)' }}
                  loading="lazy"
                />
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

            {/* Platform Guide Switcher: iPhone/iPad Safari vs Android Chrome */}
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

            {/* Illustrated Visual 3-Step Tutorial Cards */}
            <section
              className="space-y-3.5 rounded-2xl border p-4"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <h3 className="text-sm font-bold">
                {guideTab === 'ios' ? m.iosGuideTitle : m.androidMenuTitle}
              </h3>

              {activeSteps.map((item) => (
                <div
                  key={item.step}
                  className="space-y-2.5 rounded-2xl border p-3"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-start gap-2.5">
                    <span
                      className="tabular-nums flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-text)',
                      }}
                    >
                      {formatNum(item.step)}
                    </span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                        {item.title}
                      </div>
                      <p
                        className="mt-0.5 text-[11px] leading-relaxed"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {item.desc}
                      </p>
                    </div>
                  </div>
                  <img
                    src={item.img}
                    alt={item.title}
                    className="w-full rounded-xl border object-contain"
                    style={{ borderColor: 'var(--border-strong)' }}
                    loading="lazy"
                  />
                </div>
              ))}
            </section>
          </>
        )}

        {/* Honest Explanation about Persistence vs Backup */}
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
