import React, { useEffect, useState } from 'react';
import { Download, RectangleVertical, Share2, Square, X } from 'lucide-react';
import { useAppSettings } from '../../hooks/useAppSettings';
import {
  renderIslamicCardCanvas,
  type ShareCardFontScale,
  type ShareCardFormat,
  type ShareCardKind,
  type ShareCardPalette,
  type ShareCardTemplate,
} from '../../lib/shareImage';

export interface ShareCardInput {
  kind: ShareCardKind;
  title: string;
  bodyText: string;
  sourceText?: string;
  footerLabel?: string;
  fileName: string;
}

interface ShareIslamicCardModalProps {
  card: ShareCardInput | null;
  onClose: () => void;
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
  { id: 'minimal', ar: 'مخطوطة هادئة', en: 'Minimal' },
];

const FONT_SCALE_OPTIONS: Array<{ id: ShareCardFontScale; ar: string; en: string }> = [
  { id: 'sm', ar: 'أ-', en: 'A-' },
  { id: 'md', ar: 'عادي', en: 'Med' },
  { id: 'lg', ar: 'أ+', en: 'A+' },
];

export const ShareIslamicCardModal: React.FC<ShareIslamicCardModalProps> = ({ card, onClose }) => {
  const { locale, t } = useAppSettings();
  const [palette, setPalette] = useState<ShareCardPalette>('emerald');
  const [format, setFormat] = useState<ShareCardFormat>('square');
  const [template, setTemplate] = useState<ShareCardTemplate>('ornate');
  const [fontScale, setFontScale] = useState<ShareCardFontScale>('md');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [canvasBlob, setCanvasBlob] = useState<Blob | null>(null);
  const [statusKey, setStatusKey] = useState<'renderError' | 'savedSuccess' | null>(null);

  useEffect(() => {
    if (!card) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    setStatusKey(null);

    renderIslamicCardCanvas({
      kind: card.kind,
      title: card.title,
      bodyText: card.bodyText,
      sourceText: card.sourceText,
      palette,
      format,
      template,
      fontScale,
      footerLabel: card.footerLabel ?? 'رووح · rooh.samirb.com',
    })
      .then((canvas) => {
        if (cancelled) return;
        canvas.toBlob((blob) => {
          if (cancelled || !blob) return;
          objectUrl = URL.createObjectURL(blob);
          setCanvasBlob(blob);
          setPreviewUrl(objectUrl);
        }, 'image/png');
      })
      .catch(() => {
        if (!cancelled) setStatusKey('renderError');
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [card, palette, format, template, fontScale]);

  if (!card) return null;

  const handleDownload = () => {
    if (!previewUrl) return;
    const link = document.createElement('a');
    link.href = previewUrl;
    link.download = `${card.fileName}-${format}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setStatusKey('savedSuccess');
  };

  const handleNativeShare = async () => {
    if (!canvasBlob) return;
    const file = new File([canvasBlob], `${card.fileName}-${format}.png`, { type: 'image/png' });
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      try {
        await navigator.share({
          title: card.title,
          files: [file],
        });
        return;
      } catch {
        // Fallback to download
      }
    }
    handleDownload();
  };

  const statusMsg =
    statusKey === 'renderError'
      ? t.quran.shareModal.renderError
      : statusKey === 'savedSuccess'
        ? t.quran.shareModal.savedSuccess
        : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={locale === 'ar' ? 'تصميم ومشاركة البطاقة' : 'Design & Share Card'}
      className="fixed inset-0 z-50 flex flex-col"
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
        <h2 className="truncate text-base font-bold">
          {locale === 'ar' ? 'مشاركة كصورة' : 'Share as Image'}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.quran.shareModal.closeAria}
          className="smooth-press flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Live Preview Canvas */}
      <div className="app-scroll flex flex-1 flex-col items-center justify-center p-4">
        {previewUrl ? (
          <img
            src={previewUrl}
            alt={card.title}
            className={`w-full rounded-2xl border object-contain shadow-lg ${
              format === 'story' ? 'max-h-[54dvh] max-w-[260px]' : 'max-w-[340px]'
            }`}
            style={{ borderColor: 'var(--border-strong)' }}
          />
        ) : (
          <div className="py-12 text-sm" style={{ color: 'var(--text-muted)' }}>
            {t.quran.shareModal.renderingPreview}
          </div>
        )}

        {statusMsg && (
          <p
            role="status"
            className="mt-3 text-xs font-semibold"
            style={{
              color: statusKey === 'renderError' ? 'var(--danger)' : 'var(--accent)',
            }}
          >
            {statusMsg}
          </p>
        )}
      </div>

      {/* Format (Square vs Story) + 4 Islamic Themes + Share/Save */}
      <div
        className="pb-safe shrink-0 space-y-2.5 border-t p-3.5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {/* Format Toggle: Square Post (1:1) vs Story / Reels (9:16) */}
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => setFormat('square')}
            className="smooth-press flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border text-xs font-bold"
            style={{
              backgroundColor: format === 'square' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
              borderColor: format === 'square' ? 'var(--accent)' : 'var(--border-subtle)',
              color: format === 'square' ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            <Square className="h-3.5 w-3.5" />
            <span>{locale === 'ar' ? 'بوست مربع (1:1)' : 'Square Post (1:1)'}</span>
          </button>

          <button
            type="button"
            onClick={() => setFormat('story')}
            className="smooth-press flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border text-xs font-bold"
            style={{
              backgroundColor: format === 'story' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
              borderColor: format === 'story' ? 'var(--accent)' : 'var(--border-subtle)',
              color: format === 'story' ? 'var(--accent)' : 'var(--text-primary)',
            }}
          >
            <RectangleVertical className="h-3.5 w-3.5" />
            <span>{locale === 'ar' ? 'ستوري / ريلز (9:16)' : 'Story / Reels (9:16)'}</span>
          </button>
        </div>

        {/* Frame Template & Font Size Row */}
        <div className="flex items-center gap-1.5">
          <div className="grid flex-1 grid-cols-3 gap-1">
            {TEMPLATE_OPTIONS.map((tpl) => {
              const active = template === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setTemplate(tpl.id)}
                  className="smooth-press flex min-h-[34px] items-center justify-center rounded-xl border px-1.5 text-[11px] font-bold"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    color: active ? 'var(--accent)' : 'var(--text-primary)',
                  }}
                >
                  {locale === 'ar' ? tpl.ar : tpl.en}
                </button>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {FONT_SCALE_OPTIONS.map((fs) => {
              const active = fontScale === fs.id;
              return (
                <button
                  key={fs.id}
                  type="button"
                  onClick={() => setFontScale(fs.id)}
                  className="smooth-press flex min-h-[34px] min-w-[34px] items-center justify-center rounded-xl border px-1.5 text-[11px] font-bold"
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
        </div>

        {/* 8 Islamic Design Themes */}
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

        {/* Share & Save Buttons */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!canvasBlob}
            onClick={handleNativeShare}
            className="smooth-press flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl text-sm font-bold disabled:opacity-45"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-text)',
            }}
          >
            <Share2 className="h-4 w-4" />
            <span>{locale === 'ar' ? 'مشاركة (واتساب/ستوري)' : 'Share Image'}</span>
          </button>

          <button
            type="button"
            disabled={!previewUrl}
            onClick={handleDownload}
            className="smooth-press flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border text-sm font-bold disabled:opacity-45"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <Download className="h-4 w-4" />
            <span>{t.quran.shareModal.savePngBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
