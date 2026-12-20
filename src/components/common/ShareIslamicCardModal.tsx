import React, { useEffect, useState } from 'react';
import {
  AlignCenter,
  AlignRight,
  Check,
  Copy,
  Download,
  Palette,
  RectangleVertical,
  Share2,
  SlidersHorizontal,
  Square,
  Type,
  X,
} from 'lucide-react';
import { FacebookIcon, TelegramIcon, WhatsAppIcon, XIcon } from './SocialIcons';
import { useAppSettings } from '../../hooks/useAppSettings';
import { BACK_PRIORITY, useBackHandler } from '../../lib/backNavigation';
import {
  renderIslamicCardCanvas,
  type ShareCardFontScale,
  type ShareCardFormat,
  type ShareCardKind,
  type ShareCardPalette,
  type ShareCardTemplate,
  type ShareCardTextAlign,
} from '../../lib/shareImage';

export interface ShareCardInput {
  kind: ShareCardKind;
  title: string;
  bodyText: string;
  sourceText?: string;
  footerLabel?: string;
  fileName: string;
  allowBasmalah?: boolean;
  defaultShowBasmalah?: boolean;
}

interface ShareIslamicCardModalProps {
  card: ShareCardInput | null;
  onClose: () => void;
  /** Optional interactive controls placed cleanly inside the studio (e.g., Multi-Ayah range selector) */
  topAddon?: React.ReactNode;
}

const PALETTE_OPTIONS: Array<{
  id: ShareCardPalette;
  ar: string;
  en: string;
  swatch: string;
}> = [
  { id: 'emerald', ar: 'زمردي مكي', en: 'Makkah', swatch: '#0D4A3A' },
  { id: 'cream', ar: 'أندلسي', en: 'Andalusi', swatch: '#FAF6EE' },
  { id: 'night', ar: 'ليلي مذهب', en: 'Night Gold', swatch: '#111715' },
  { id: 'mihrab', ar: 'عاجي', en: 'Ivory', swatch: '#EAE2D0' },
  { id: 'fajr', ar: 'فجري', en: 'Fajr Blue', swatch: '#1A3E68' },
  { id: 'madinah', ar: 'مدني', en: 'Madinah', swatch: '#244F3B' },
  { id: 'kaaba', ar: 'كسوة', en: 'Kiswah', swatch: '#191714' },
  { id: 'desert', ar: 'رقّ مخطوط', en: 'Parchment', swatch: '#E7D4B3' },
];

const TEMPLATE_OPTIONS: Array<{ id: ShareCardTemplate; ar: string; en: string }> = [
  { id: 'ornate', ar: 'زخرفي مذهب', en: 'Ornate' },
  { id: 'mihrab', ar: 'قوس محراب', en: 'Mihrab' },
  { id: 'geometric', ar: 'هندسي إسلامي', en: 'Geometric' },
  { id: 'minimal', ar: 'مخطوطة هادئة', en: 'Minimal' },
];

const FONT_SCALE_OPTIONS: Array<{ id: ShareCardFontScale; ar: string; en: string }> = [
  { id: 'sm', ar: 'صغير', en: 'S' },
  { id: 'md', ar: 'عادي', en: 'M' },
  { id: 'lg', ar: 'كبير', en: 'L' },
  { id: 'xl', ar: 'كبير جداً', en: 'XL' },
];

type StudioTab = 'format' | 'design' | 'text';

function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length < 2) return null;
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const binary = atob(parts[1]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

export const ShareIslamicCardModal: React.FC<ShareIslamicCardModalProps> = ({
  card,
  onClose,
  topAddon,
}) => {
  const { locale, t } = useAppSettings();
  const [studioTab, setStudioTab] = useState<StudioTab>('format');
  const [palette, setPalette] = useState<ShareCardPalette>('emerald');
  const [format, setFormat] = useState<ShareCardFormat>('story');
  const [template, setTemplate] = useState<ShareCardTemplate>('ornate');
  const [fontScale, setFontScale] = useState<ShareCardFontScale>('md');
  const [textAlign, setTextAlign] = useState<ShareCardTextAlign>('center');
  const [showHeader, setShowHeader] = useState<boolean>(true);
  const [showFooter, setShowFooter] = useState<boolean>(true);
  const [showBasmalah, setShowBasmalah] = useState<boolean>(false);

  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [canvasBlob, setCanvasBlob] = useState<Blob | null>(null);
  const [statusKey, setStatusKey] = useState<'renderError' | 'savedSuccess' | 'copiedText' | null>(
    null
  );

  // Wire into hierarchical Back Navigation
  useBackHandler(Boolean(card), onClose, BACK_PRIORITY.MODAL);

  // Sync default Basmalah toggle when switching cards
  const defaultBasmalah = Boolean(card?.defaultShowBasmalah);
  const cardKey = card ? `${card.kind}:${card.fileName}` : '';
  useEffect(() => {
    setShowBasmalah(defaultBasmalah);
  }, [cardKey, defaultBasmalah]);

  const cardKind = card?.kind;
  const cardTitle = card?.title ?? '';
  const cardBodyText = card?.bodyText ?? '';
  const cardSourceText = card?.sourceText;
  const cardFooterLabel = card?.footerLabel ?? 'رووح · rooh.samirb.com';
  const cardAllowBasmalah = Boolean(card?.allowBasmalah);

  useEffect(() => {
    if (!cardKind || !cardBodyText) return;
    let cancelled = false;

    renderIslamicCardCanvas({
      kind: cardKind,
      title: cardTitle,
      bodyText: cardBodyText,
      sourceText: cardSourceText,
      palette,
      format,
      template,
      fontScale,
      textAlign,
      showHeader,
      showFooter,
      showBasmalah: cardAllowBasmalah && showBasmalah,
      footerLabel: cardFooterLabel,
    })
      .then((canvas) => {
        if (cancelled) return;
        const dataUrl = canvas.toDataURL('image/png');
        setPreviewDataUrl(dataUrl);
        setStatusKey((prev) => (prev === 'renderError' ? null : prev));

        if (typeof canvas.toBlob === 'function') {
          canvas.toBlob((blob) => {
            if (cancelled) return;
            setCanvasBlob(blob ?? dataUrlToBlob(dataUrl));
          }, 'image/png');
        } else {
          setCanvasBlob(dataUrlToBlob(dataUrl));
        }
      })
      .catch(() => {
        if (!cancelled) setStatusKey('renderError');
      });

    return () => {
      cancelled = true;
    };
  }, [
    cardKind,
    cardTitle,
    cardBodyText,
    cardSourceText,
    cardFooterLabel,
    cardAllowBasmalah,
    palette,
    format,
    template,
    fontScale,
    textAlign,
    showHeader,
    showFooter,
    showBasmalah,
  ]);

  if (!card) return null;

  const formattedPlainText = [
    card.title,
    card.allowBasmalah && showBasmalah ? 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ' : null,
    card.bodyText,
    card.sourceText || card.footerLabel || 'رووح · https://rooh.samirb.com',
  ]
    .filter(Boolean)
    .join('\n\n');

  const handleDownload = () => {
    if (!previewDataUrl) return;
    const link = document.createElement('a');
    link.href = previewDataUrl;
    link.download = `${card.fileName}-${format}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setStatusKey('savedSuccess');
    window.setTimeout(() => setStatusKey((prev) => (prev === 'savedSuccess' ? null : prev)), 2400);
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(formattedPlainText);
      setStatusKey('copiedText');
      window.setTimeout(() => setStatusKey((prev) => (prev === 'copiedText' ? null : prev)), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleNativeShare = async () => {
    const blob = canvasBlob ?? (previewDataUrl ? dataUrlToBlob(previewDataUrl) : null);
    if (!blob) {
      handleDownload();
      return;
    }
    const file = new File([blob], `${card.fileName}-${format}.png`, { type: 'image/png' });
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: card.title,
            text: formattedPlainText,
            files: [file],
          });
          return;
        }
        await navigator.share({
          title: card.title,
          text: formattedPlainText,
        });
        return;
      } catch (err) {
        // If user cancelled the share sheet, do not force download
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    handleDownload();
  };

  const statusMsg =
    statusKey === 'renderError'
      ? t.quran.shareModal.renderError
      : statusKey === 'savedSuccess'
        ? t.quran.shareModal.savedSuccess
        : statusKey === 'copiedText'
          ? locale === 'ar'
            ? 'تم نسخ النص بنجاح ✓'
            : 'Text copied ✓'
          : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={locale === 'ar' ? 'استوديو التصميم والمشاركة' : 'Design & Share Studio'}
      className="fixed inset-0 z-50 flex flex-col"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Top Bar */}
      <div
        className="flex h-12 shrink-0 items-center justify-between border-b px-3.5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <Share2 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
          <h2 className="truncate text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            {locale === 'ar' ? 'استوديو التصميم والمشاركة' : 'Design & Share Studio'}
          </h2>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={t.quran.shareModal.closeAria}
          className="smooth-press flex h-9 w-9 items-center justify-center rounded-xl"
          style={{ color: 'var(--text-secondary)' }}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Live Preview Stage */}
      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden p-3">
        {previewDataUrl ? (
          <img
            src={previewDataUrl}
            alt={card.title}
            className="max-h-full max-w-full rounded-2xl border object-contain shadow-lg transition-all duration-150"
            style={{ borderColor: 'var(--border-strong)' }}
          />
        ) : (
          <div className="py-8 text-sm" style={{ color: 'var(--text-muted)' }}>
            {t.quran.shareModal.renderingPreview}
          </div>
        )}

        {statusMsg && (
          <div
            role="status"
            className="absolute bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border px-3.5 py-1 text-xs font-bold shadow-md backdrop-blur-md"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: statusKey === 'renderError' ? 'var(--danger)' : 'var(--accent)',
              color: statusKey === 'renderError' ? 'var(--danger)' : 'var(--accent)',
            }}
          >
            {statusMsg}
          </div>
        )}
      </div>

      {/* Scrollable Compact Customization Studio Dock */}
      <div
        className="pb-safe shrink-0 border-t"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Studio Tabs */}
        <div
          className="grid grid-cols-3 border-b px-2 pt-1.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {(
            [
              {
                id: 'format' as const,
                label: locale === 'ar' ? 'المقاس والآيات' : 'Format & Ayahs',
                Icon: SlidersHorizontal,
              },
              {
                id: 'design' as const,
                label: locale === 'ar' ? 'الألوان والقالب' : 'Colors & Style',
                Icon: Palette,
              },
              {
                id: 'text' as const,
                label: locale === 'ar' ? 'الخط والخيارات' : 'Text & Options',
                Icon: Type,
              },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = studioTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setStudioTab(id)}
                className="smooth-press flex min-h-[38px] items-center justify-center gap-1.5 border-b-2 px-1 text-[11px] font-bold transition-colors"
                style={{
                  borderColor: active ? 'var(--accent)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Tab Controls */}
        <div className="app-scroll max-h-[34dvh] space-y-2.5 px-3 py-2.5">
          {studioTab === 'format' && (
            <>
              {/* Multi-Ayah Selector Addon (when sharing Quran Ayahs) */}
              {topAddon}

              {/* 3 Social Media Aspect Ratios */}
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setFormat('story')}
                  className="smooth-press flex min-h-[42px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1 text-[11px] font-bold"
                  style={{
                    backgroundColor:
                      format === 'story' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    borderColor: format === 'story' ? 'var(--accent)' : 'var(--border-subtle)',
                    color: format === 'story' ? 'var(--accent)' : 'var(--text-primary)',
                  }}
                >
                  <RectangleVertical className="h-3.5 w-3.5" />
                  <span>{locale === 'ar' ? 'ستوري / ريلز' : 'Story / Reels'}</span>
                  <span className="text-[10px] opacity-75" dir="ltr">
                    9:16
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setFormat('square')}
                  className="smooth-press flex min-h-[42px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1 text-[11px] font-bold"
                  style={{
                    backgroundColor:
                      format === 'square' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    borderColor: format === 'square' ? 'var(--accent)' : 'var(--border-subtle)',
                    color: format === 'square' ? 'var(--accent)' : 'var(--text-primary)',
                  }}
                >
                  <Square className="h-3.5 w-3.5" />
                  <span>{locale === 'ar' ? 'بوست مربع' : 'Square Post'}</span>
                  <span className="text-[10px] opacity-75" dir="ltr">
                    1:1
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setFormat('portrait')}
                  className="smooth-press flex min-h-[42px] flex-col items-center justify-center gap-0.5 rounded-xl border px-1 py-1 text-[11px] font-bold"
                  style={{
                    backgroundColor:
                      format === 'portrait' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    borderColor: format === 'portrait' ? 'var(--accent)' : 'var(--border-subtle)',
                    color: format === 'portrait' ? 'var(--accent)' : 'var(--text-primary)',
                  }}
                >
                  <RectangleVertical className="h-3.5 w-3.5" />
                  <span>{locale === 'ar' ? 'بوست طولي' : 'Portrait'}</span>
                  <span className="text-[10px] opacity-75" dir="ltr">
                    4:5
                  </span>
                </button>
              </div>
            </>
          )}

          {studioTab === 'design' && (
            <>
              {/* 4 Islamic Decorative Frame Templates */}
              <div className="grid grid-cols-4 gap-1.5">
                {TEMPLATE_OPTIONS.map((tpl) => {
                  const active = template === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setTemplate(tpl.id)}
                      className="smooth-press flex min-h-[36px] items-center justify-center rounded-xl border px-1 text-[11px] font-bold"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                        borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                        color: active ? 'var(--accent)' : 'var(--text-primary)',
                      }}
                    >
                      <span className="truncate">{locale === 'ar' ? tpl.ar : tpl.en}</span>
                    </button>
                  );
                })}
              </div>

              {/* 8 Religious Color Themes */}
              <div className="grid grid-cols-4 gap-1.5">
                {PALETTE_OPTIONS.map((p) => {
                  const active = palette === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPalette(p.id)}
                      className="smooth-press flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-1.5 text-[11px] font-bold"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                        borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                        color: active ? 'var(--accent)' : 'var(--text-primary)',
                      }}
                    >
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full border"
                        style={{
                          backgroundColor: p.swatch,
                          borderColor: 'var(--border-strong)',
                        }}
                      />
                      <span className="truncate">{locale === 'ar' ? p.ar : p.en}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {studioTab === 'text' && (
            <>
              {/* Font Size & Alignment Row */}
              <div className="flex items-center gap-1.5">
                <div className="grid flex-1 grid-cols-4 gap-1">
                  {FONT_SCALE_OPTIONS.map((fs) => {
                    const active = fontScale === fs.id;
                    return (
                      <button
                        key={fs.id}
                        type="button"
                        onClick={() => setFontScale(fs.id)}
                        className="smooth-press flex min-h-[36px] items-center justify-center rounded-xl border px-1 text-[11px] font-bold"
                        style={{
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                          borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                          color: active ? 'var(--accent)' : 'var(--text-primary)',
                        }}
                      >
                        {locale === 'ar' ? fs.ar : fs.en}
                      </button>
                    );
                  })}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setTextAlign('center')}
                    aria-label={locale === 'ar' ? 'توسيط النص' : 'Center text'}
                    className="smooth-press flex h-[36px] w-[36px] items-center justify-center rounded-xl border"
                    style={{
                      backgroundColor:
                        textAlign === 'center' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                      borderColor:
                        textAlign === 'center' ? 'var(--accent)' : 'var(--border-subtle)',
                      color: textAlign === 'center' ? 'var(--accent)' : 'var(--text-primary)',
                    }}
                  >
                    <AlignCenter className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setTextAlign('right')}
                    aria-label={locale === 'ar' ? 'محاذاة لليمين' : 'Align right'}
                    className="smooth-press flex h-[36px] w-[36px] items-center justify-center rounded-xl border"
                    style={{
                      backgroundColor:
                        textAlign === 'right' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                      borderColor:
                        textAlign === 'right' ? 'var(--accent)' : 'var(--border-subtle)',
                      color: textAlign === 'right' ? 'var(--accent)' : 'var(--text-primary)',
                    }}
                  >
                    <AlignRight className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Visibility Toggles */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowHeader((v) => !v)}
                  className="smooth-press flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold"
                  style={{
                    backgroundColor: showHeader ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    borderColor: showHeader ? 'var(--accent)' : 'var(--border-subtle)',
                    color: showHeader ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {showHeader && <Check className="h-3 w-3" />}
                  <span>{locale === 'ar' ? 'العنوان / السورة' : 'Header / Surah'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowFooter((v) => !v)}
                  className="smooth-press flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold"
                  style={{
                    backgroundColor: showFooter ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    borderColor: showFooter ? 'var(--accent)' : 'var(--border-subtle)',
                    color: showFooter ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {showFooter && <Check className="h-3 w-3" />}
                  <span>{locale === 'ar' ? 'المصدر والرابط' : 'Footer & Source'}</span>
                </button>

                {card.allowBasmalah && (
                  <button
                    type="button"
                    onClick={() => setShowBasmalah((v) => !v)}
                    className="smooth-press flex min-h-[34px] items-center gap-1 rounded-xl border px-2.5 text-[11px] font-bold"
                    style={{
                      backgroundColor: showBasmalah ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                      borderColor: showBasmalah ? 'var(--accent)' : 'var(--border-subtle)',
                      color: showBasmalah ? 'var(--accent)' : 'var(--text-secondary)',
                    }}
                  >
                    {showBasmalah && <Check className="h-3 w-3" />}
                    <span>{locale === 'ar' ? 'إظهار البسملة' : 'Show Basmalah'}</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Publish & Share Action Bar */}
        <div
          className="space-y-1.5 border-t px-3 py-2.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={!previewDataUrl}
              onClick={handleNativeShare}
              className="smooth-press flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold disabled:opacity-45"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-text)',
              }}
            >
              <Share2 className="h-4 w-4 shrink-0" />
              <span>{locale === 'ar' ? 'مشاركة الصورة (ستوري/تطبيقات)' : 'Share Image'}</span>
            </button>

            <button
              type="button"
              disabled={!previewDataUrl}
              onClick={handleDownload}
              className="smooth-press flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border text-xs font-bold disabled:opacity-45"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <Download className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <span>{locale === 'ar' ? 'حفظ PNG بدقة عالية' : 'Save High-Res PNG'}</span>
            </button>
          </div>

          {/* Direct Social Text-Share & Copy Row */}
          <div className="grid grid-cols-5 gap-1.5">
            <button
              type="button"
              onClick={handleCopyText}
              aria-label={locale === 'ar' ? 'نسخ النص' : 'Copy text'}
              className="smooth-press flex min-h-[36px] items-center justify-center gap-1 rounded-xl border text-[11px] font-bold"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
                color: statusKey === 'copiedText' ? 'var(--accent)' : 'var(--text-primary)',
              }}
            >
              {statusKey === 'copiedText' ? (
                <Check className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Copy className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="truncate">{locale === 'ar' ? 'نسخ' : 'Copy'}</span>
            </button>

            <a
              href={`https://wa.me/?text=${encodeURIComponent(formattedPlainText)}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={locale === 'ar' ? 'واتساب' : 'WhatsApp'}
              className="smooth-press flex min-h-[36px] items-center justify-center gap-1 rounded-xl border text-[11px] font-bold"
              style={{
                backgroundColor: '#25D366',
                borderColor: '#1FB858',
                color: '#FFFFFF',
              }}
            >
              <WhatsAppIcon className="h-4 w-4 shrink-0" />
            </a>

            <a
              href={`https://t.me/share/url?url=${encodeURIComponent('https://rooh.samirb.com')}&text=${encodeURIComponent(formattedPlainText)}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={locale === 'ar' ? 'تيليجرام' : 'Telegram'}
              className="smooth-press flex min-h-[36px] items-center justify-center gap-1 rounded-xl border text-[11px] font-bold"
              style={{
                backgroundColor: '#229ED9',
                borderColor: '#1B8CC2',
                color: '#FFFFFF',
              }}
            >
              <TelegramIcon className="h-4 w-4 shrink-0" />
            </a>

            <a
              href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(formattedPlainText)}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={locale === 'ar' ? 'منصة X' : 'X'}
              className="smooth-press flex min-h-[36px] items-center justify-center gap-1 rounded-xl border text-[11px] font-bold"
              style={{
                backgroundColor: '#111111',
                borderColor: '#2A2A2A',
                color: '#FFFFFF',
              }}
            >
              <XIcon className="h-3.5 w-3.5 shrink-0" />
            </a>

            <a
              href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent('https://rooh.samirb.com')}&quote=${encodeURIComponent(formattedPlainText)}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={locale === 'ar' ? 'فيسبوك' : 'Facebook'}
              className="smooth-press flex min-h-[36px] items-center justify-center gap-1 rounded-xl border text-[11px] font-bold"
              style={{
                backgroundColor: '#1877F2',
                borderColor: '#1466D1',
                color: '#FFFFFF',
              }}
            >
              <FacebookIcon className="h-4 w-4 shrink-0" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
