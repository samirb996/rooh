import React, { useEffect, useState } from 'react';
import { Download, Share2, X } from 'lucide-react';
import type { EnrichedAyah } from '../../types/domain';
import { useAppSettings } from '../../hooks/useAppSettings';
import { formatSurahName } from '../../i18n';
import { stripLeadingBasmalah } from '../../lib/arabicSearch';
import { renderAyahShareCanvas, type ShareCardPalette } from '../../lib/shareImage';

interface ShareAyahModalProps {
  ayah: EnrichedAyah | null;
  onClose: () => void;
}

export const ShareAyahModal: React.FC<ShareAyahModalProps> = ({ ayah, onClose }) => {
  const { locale, t, formatNum } = useAppSettings();
  const [palette, setPalette] = useState<ShareCardPalette>('cream');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [canvasBlob, setCanvasBlob] = useState<Blob | null>(null);
  const [statusKey, setStatusKey] = useState<'renderError' | 'savedSuccess' | null>(null);

  useEffect(() => {
    if (!ayah) return;
    let cancelled = false;
    let objectUrl: string | null = null;
    setStatusKey(null);

    const cleanText = stripLeadingBasmalah(ayah.surahNumber, ayah.nInSurah, ayah.text);
    const localizedSurah = formatSurahName(ayah.surahName, ayah.surahEnglishName, locale);
    const headerSurah =
      locale === 'ar' || !ayah.surahEnglishName
        ? ayah.surahName
        : `${ayah.surahName} — ${ayah.surahEnglishName}`;

    renderAyahShareCanvas({
      ayahText: cleanText,
      surahName: headerSurah,
      ayahNumber: ayah.nInSurah,
      pageNumber: ayah.page,
      palette,
      footerLabel: t.quran.shareModal.canvasFooter(
        localizedSurah,
        formatNum(ayah.nInSurah),
        formatNum(ayah.page)
      ),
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
  }, [ayah, palette, locale, t.quran.shareModal, formatNum]);

  if (!ayah) return null;

  const fileName = `ayah-${ayah.surahNumber}-${ayah.nInSurah}.png`;
  const localizedSurah = formatSurahName(ayah.surahName, ayah.surahEnglishName, locale);

  const handleDownload = () => {
    if (!previewUrl) return;
    const link = document.createElement('a');
    link.href = previewUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setStatusKey('savedSuccess');
  };

  const handleNativeShare = async () => {
    if (!canvasBlob) return;
    const file = new File([canvasBlob], fileName, { type: 'image/png' });
    if (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {
      try {
        await navigator.share({
          title: `${localizedSurah} — ${t.quran.ayahLabel(String(ayah.nInSurah))}`,
          files: [file],
        });
        return;
      } catch {
        // User cancelled or share failed; fallback to download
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
      aria-label={t.quran.shareModal.dialogAria}
      className="absolute inset-0 z-50 flex flex-col"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      <div
        className="flex h-14 shrink-0 items-center justify-between border-b px-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <h2 className="text-base font-bold">{t.quran.shareModal.title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.quran.shareModal.closeAria}
          className="smooth-press flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
          style={{ color: 'var(--text-secondary)' }}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="app-scroll flex-1 space-y-4 p-4">
        {/* Palette Selector */}
        <div className="grid grid-cols-3 gap-2">
          {(['cream', 'emerald', 'night'] as ShareCardPalette[]).map((pId) => {
            const active = palette === pId;
            return (
              <button
                key={pId}
                type="button"
                onClick={() => setPalette(pId)}
                className="smooth-press min-h-[42px] truncate rounded-xl border px-2 text-xs font-semibold"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                  borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                  color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                }}
              >
                {t.quran.shareModal.palettes[pId]}
              </button>
            );
          })}
        </div>

        {/* Image Preview */}
        <div
          className="flex items-center justify-center overflow-hidden rounded-2xl border p-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={`${localizedSurah} — ${t.quran.ayahLabel(String(ayah.nInSurah))}`}
              referrerPolicy="no-referrer"
              className="max-h-[380px] w-auto rounded-xl object-contain shadow-sm"
            />
          ) : (
            <div className="py-16 text-xs" style={{ color: 'var(--text-muted)' }}>
              {t.quran.shareModal.renderingPreview}
            </div>
          )}
        </div>

        {statusMsg && (
          <p className="text-center text-xs font-medium" style={{ color: 'var(--accent)' }}>
            {statusMsg}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleNativeShare}
            disabled={!canvasBlob}
            className="smooth-press flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold disabled:opacity-40"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-text)',
            }}
          >
            <Share2 className="h-4 w-4 shrink-0" />
            <span className="truncate">{t.quran.shareModal.shareCardBtn}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={!previewUrl}
            className="smooth-press flex min-h-[46px] items-center justify-center gap-2 rounded-xl border px-3 text-sm font-semibold disabled:opacity-40"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <Download className="h-4 w-4 shrink-0" />
            <span className="truncate">{t.quran.shareModal.savePngBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
