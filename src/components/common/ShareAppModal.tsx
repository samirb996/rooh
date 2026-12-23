import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  Heart,
  QrCode,
  Share2,
  X,
} from 'lucide-react';
import { FacebookIcon, TelegramIcon, WhatsAppIcon, XIcon } from './SocialIcons';
import { useAppSettings } from '../../hooks/useAppSettings';
import { BACK_PRIORITY, useBackHandler } from '../../lib/backNavigation';
import { resolveDynamicAppBrand } from '../../lib/appBrand';

interface ShareAppModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ShareAppModal: React.FC<ShareAppModalProps> = ({ isOpen, onClose }) => {
  const { locale, t } = useAppSettings();
  const brand = resolveDynamicAppBrand();
  const appShareUrl = brand.url;
  const appDomain = brand.domain;
  const appName = t.meta.appName;
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useBackHandler(isOpen, onClose, BACK_PRIORITY.MODAL);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    QRCode.toDataURL(appShareUrl, {
      width: 480,
      margin: 2,
      color: {
        dark: '#0B2A21',
        light: '#FFFFFF',
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [isOpen, appShareUrl]);

  if (!isOpen) return null;

  const shareTextAr = `تطبيق «${appName}» — صدقة جارية، القرآن الكريم بالرسم العثماني، التفسير الميسر، الأذكار، المسبحة، مواقيت الصلاة والقبلة مجاناً وبلا إعلانات أو إنترنت:\n${appShareUrl}\n\nقال ﷺ: «مَنْ دَلَّ عَلَى خَيْرٍ فَلَهُ مِثْلُ أَجْرِ فَاعِلِهِ»`;
  const shareTextEn = `${appName} — Free, Ad-Free Offline Quran, Tafsir, Adhkar, Tasbih, Prayer Times & Qibla PWA:\n${appShareUrl}\n\nProphet Muhammad ﷺ said: "Whoever guides someone to goodness will have a reward like one who did it." (Muslim)`;
  const shareText = locale === 'ar' ? shareTextAr : shareTextEn;

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: locale === 'ar' ? `${appName} — القرآن الكريم والأذكار` : `${appName} — Quran & Adhkar`,
          text: shareText,
          url: appShareUrl,
        });
        return;
      } catch {
        // Fallback to WhatsApp share URL
      }
    }
    const waUrl = `https://wa.me/?text=${encodeURIComponent(shareText)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(appShareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handleSaveQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `${appDomain.replace(/[^a-z0-9.-]/gi, '-')}-qr.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={locale === 'ar' ? 'شارك التطبيق واكسب الأجر' : 'Share Rouh & Earn Reward'}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:rounded-3xl"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderColor: 'var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex shrink-0 items-center justify-between border-b px-4 py-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2">
            <Heart className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              {locale === 'ar' ? 'شارك التطبيق واكسب الأجر' : 'Share & Earn Ongoing Reward'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={locale === 'ar' ? 'إغلاق' : 'Close'}
            className="smooth-press flex h-8 w-8 items-center justify-center rounded-xl"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="app-scroll flex-1 space-y-3.5 p-4">
          {/* Authentic Sahih Hadith Card */}
          <div
            className="space-y-2 rounded-2xl border p-4 text-center"
            style={{
              backgroundColor: 'var(--gold-soft)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <p className="text-xs font-semibold" style={{ color: 'var(--accent)' }}>
              {locale === 'ar' ? 'قال رسول الله ﷺ:' : 'Prophet Muhammad ﷺ said:'}
            </p>
            <p
              dir="rtl"
              className="font-quran text-lg leading-loose"
              style={{ color: 'var(--text-primary)' }}
            >
              «مَنْ دَلَّ عَلَى خَيْرٍ فَلَهُ مِثْلُ أَجْرِ فَاعِلِهِ»
            </p>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {locale === 'ar'
                ? 'رواه مسلم (1893) · شارك التطبيق ولك مثل أجر كل من يقرأ آية أو يذكر الله بسببه'
                : 'Sahih Muslim (1893) · Share Rouh as Sadaqah Jariyah with family & friends'}
            </p>
          </div>

          {/* Scannable QR Code Card */}
          <div
            className="flex flex-col items-center gap-2.5 rounded-2xl border p-4 text-center"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
              <QrCode className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              <span>
                {locale === 'ar' ? 'امسح الرمز بكاميرا الهاتف' : 'Scan with Phone Camera'}
              </span>
            </div>

            {qrDataUrl ? (
              <div className="rounded-2xl border bg-white p-2.5 shadow-xs" style={{ borderColor: 'var(--border-subtle)' }}>
                <img
                  src={qrDataUrl}
                  alt={`QR Code — ${appDomain}`}
                  className="h-40 w-40 object-contain"
                />
              </div>
            ) : (
              <div className="flex h-40 w-40 items-center justify-center rounded-2xl bg-white/50 text-xs">
                ...
              </div>
            )}

            <span className="text-xs font-bold tracking-wide" style={{ color: 'var(--accent)' }} dir="ltr">
              {appDomain}
            </span>
          </div>

          {/* Direct Social Media Shortcuts */}
          <div className="space-y-2 pb-safe">
            <p className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
              {locale === 'ar' ? 'اختصارات المشاركة السريعة:' : 'Quick Share Shortcuts:'}
            </p>

            <div className="grid grid-cols-2 gap-2">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="smooth-press flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border text-xs font-bold"
                style={{
                  backgroundColor: '#25D366',
                  borderColor: '#1FB858',
                  color: '#FFFFFF',
                }}
              >
                <WhatsAppIcon className="h-4 w-4 shrink-0" />
                <span>{locale === 'ar' ? 'واتساب' : 'WhatsApp'}</span>
              </a>

              <a
                href={`https://t.me/share/url?url=${encodeURIComponent(appShareUrl)}&text=${encodeURIComponent(shareText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="smooth-press flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border text-xs font-bold"
                style={{
                  backgroundColor: '#229ED9',
                  borderColor: '#1B8CC2',
                  color: '#FFFFFF',
                }}
              >
                <TelegramIcon className="h-4 w-4 shrink-0" />
                <span>{locale === 'ar' ? 'تيليجرام' : 'Telegram'}</span>
              </a>

              <a
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="smooth-press flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border text-xs font-bold"
                style={{
                  backgroundColor: '#111111',
                  borderColor: '#2A2A2A',
                  color: '#FFFFFF',
                }}
              >
                <XIcon className="h-3.5 w-3.5 shrink-0" />
                <span>{locale === 'ar' ? 'منصة X' : 'X'}</span>
              </a>

              <a
                href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(appShareUrl)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="smooth-press flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border text-xs font-bold"
                style={{
                  backgroundColor: '#1877F2',
                  borderColor: '#1466D1',
                  color: '#FFFFFF',
                }}
              >
                <FacebookIcon className="h-4 w-4 shrink-0" />
                <span>{locale === 'ar' ? 'فيسبوك' : 'Facebook'}</span>
              </a>
            </div>

            <button
              type="button"
              onClick={handleNativeShare}
              className="smooth-press flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl text-sm font-bold"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-text)',
              }}
            >
              <Share2 className="h-4 w-4" />
              <span>
                {locale === 'ar' ? 'مشاركة عبر تطبيقات الجهاز' : 'Share via Device Apps'}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCopyLink}
                className="smooth-press flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border text-xs font-bold"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  color: copied ? 'var(--accent)' : 'var(--text-primary)',
                }}
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>
                  {copied
                    ? locale === 'ar'
                      ? 'تم النسخ ✓'
                      : 'Copied ✓'
                    : locale === 'ar'
                      ? 'نسخ الرابط'
                      : 'Copy Link'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleSaveQr}
                className="smooth-press flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border text-xs font-bold"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <Download className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                <span>{locale === 'ar' ? 'حفظ صورة QR' : 'Save QR Image'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
