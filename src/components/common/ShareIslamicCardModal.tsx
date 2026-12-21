import React, { useEffect, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignRight,
  Check,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Palette,
  RectangleVertical,
  RotateCcw,
  Share2,
  SlidersHorizontal,
  Square,
  Trash2,
  Type,
  Volume2,
  X,
} from 'lucide-react';
import { FacebookIcon, TelegramIcon, WhatsAppIcon, XIcon } from './SocialIcons';
import { useAppSettings } from '../../hooks/useAppSettings';
import { BACK_PRIORITY, useBackHandler } from '../../lib/backNavigation';
import { VERIFIED_RECITERS } from '../../lib/audioCache';
import {
  renderIslamicCardCanvas,
  SHARE_BACKGROUND_LIBRARY,
  type ShareCardBackground,
  type ShareCardFontScale,
  type ShareCardFormat,
  type ShareCardKind,
  type ShareCardPalette,
  type ShareCardTemplate,
  type ShareCardTextAlign,
} from '../../lib/shareImage';
import {
  exportAyahRecitationVideo,
  isVideoExportSupported,
  MAX_VIDEO_AYAHS,
  type ExportAyahVideoResult,
  type VideoDisplayMode,
  type VideoExportAyah,
  type VideoExportProgress,
} from '../../lib/shareVideo';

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
  /** Optional structured Ayahs list enabling Client-Side HD Video export with Quran Reciter audio */
  videoAyahs?: VideoExportAyah[];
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

type StudioTab = 'format' | 'background' | 'design' | 'text';
type ExportMode = 'image' | 'video';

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
  videoAyahs,
}) => {
  const { settings, locale, t, formatNum } = useAppSettings();
  const [exportMode, setExportMode] = useState<ExportMode>('image');
  const [studioTab, setStudioTab] = useState<StudioTab>('format');

  // Visual Customization State
  const [palette, setPalette] = useState<ShareCardPalette>('emerald');
  const [format, setFormat] = useState<ShareCardFormat>('story');
  const [template, setTemplate] = useState<ShareCardTemplate>('ornate');
  const [fontScale, setFontScale] = useState<ShareCardFontScale>('md');
  const [textAlign, setTextAlign] = useState<ShareCardTextAlign>('center');
  const [showHeader, setShowHeader] = useState<boolean>(true);
  const [showFooter, setShowFooter] = useState<boolean>(true);
  const [showBasmalah, setShowBasmalah] = useState<boolean>(false);

  // Background Library + Custom Local Photo State
  const [background, setBackground] = useState<ShareCardBackground>('none');
  const [bgDimOpacity, setBgDimOpacity] = useState<number>(0.42);
  const [customBgImage, setCustomBgImage] = useState<HTMLImageElement | null>(null);
  const [customBgPreviewUrl, setCustomBgPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Image Output State
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [canvasBlob, setCanvasBlob] = useState<Blob | null>(null);
  const [statusKey, setStatusKey] = useState<
    'renderError' | 'savedSuccess' | 'copiedText' | 'videoError' | 'videoSaved' | null
  >(null);

  // Video Export State (Client-Side Zero-Cost Reciter Audio + HD Canvas)
  const canExportVideo = Boolean(videoAyahs && videoAyahs.length > 0 && isVideoExportSupported());
  const [videoReciterId, setVideoReciterId] = useState<string>(
    settings.reciterId || VERIFIED_RECITERS[0].id
  );
  const [videoDisplayMode, setVideoDisplayMode] = useState<VideoDisplayMode>('synced');
  const [isExportingVideo, setIsExportingVideo] = useState<boolean>(false);
  const [videoProgress, setVideoProgress] = useState<VideoExportProgress | null>(null);
  const [generatedVideo, setGeneratedVideo] = useState<{
    url: string;
    result: ExportAyahVideoResult;
  } | null>(null);
  const videoAbortRef = useRef<AbortController | null>(null);

  // Wire into hierarchical Back Navigation
  useBackHandler(
    Boolean(card),
    () => {
      videoAbortRef.current?.abort();
      onClose();
    },
    BACK_PRIORITY.MODAL
  );

  // Cleanup custom photo URL & generated video URL on unmount
  useEffect(() => {
    return () => {
      videoAbortRef.current?.abort();
      if (customBgPreviewUrl) URL.revokeObjectURL(customBgPreviewUrl);
      if (generatedVideo?.url) URL.revokeObjectURL(generatedVideo.url);
    };
  }, []);

  // Invalidate previously rendered video when visual settings or ayahs change
  const clearGeneratedVideo = () => {
    setGeneratedVideo((prev) => {
      if (prev?.url) URL.revokeObjectURL(prev.url);
      return null;
    });
  };

  // Sync default Basmalah toggle when switching cards
  const defaultBasmalah = Boolean(card?.defaultShowBasmalah);
  const cardKey = card ? `${card.kind}:${card.fileName}` : '';
  useEffect(() => {
    setShowBasmalah(defaultBasmalah);
    clearGeneratedVideo();
  }, [cardKey, defaultBasmalah]);

  useEffect(() => {
    clearGeneratedVideo();
  }, [
    palette,
    format,
    template,
    fontScale,
    textAlign,
    showHeader,
    showFooter,
    showBasmalah,
    background,
    bgDimOpacity,
    customBgImage,
    videoReciterId,
    videoDisplayMode,
  ]);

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
      background,
      customBgImage,
      bgDimOpacity,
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
    background,
    customBgImage,
    bgDimOpacity,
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

  const handleCustomBgFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      if (customBgPreviewUrl) URL.revokeObjectURL(customBgPreviewUrl);
      setCustomBgPreviewUrl(objUrl);
      setCustomBgImage(img);
      setBackground('custom');
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
    };
    img.src = objUrl;
    e.target.value = '';
  };

  const handleClearCustomBg = () => {
    if (customBgPreviewUrl) URL.revokeObjectURL(customBgPreviewUrl);
    setCustomBgPreviewUrl(null);
    setCustomBgImage(null);
    setBackground('none');
  };

  const handleDownloadImage = () => {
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

  const handleNativeShareImage = async () => {
    const blob = canvasBlob ?? (previewDataUrl ? dataUrlToBlob(previewDataUrl) : null);
    if (!blob) {
      handleDownloadImage();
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
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    handleDownloadImage();
  };

  const handleGenerateVideo = async () => {
    if (!videoAyahs || videoAyahs.length === 0 || isExportingVideo) return;
    videoAbortRef.current?.abort();
    const controller = new AbortController();
    videoAbortRef.current = controller;

    clearGeneratedVideo();
    setStatusKey(null);
    setIsExportingVideo(true);
    setVideoProgress({
      phase: 'loading_audio',
      percent: 5,
      currentIndex: 1,
      totalCount: Math.min(videoAyahs.length, MAX_VIDEO_AYAHS),
    });

    const chosenReciter =
      VERIFIED_RECITERS.find((r) => r.id === videoReciterId) ?? VERIFIED_RECITERS[0];
    const reciterLocalized = t.quran.audio.reciters[chosenReciter.id]?.name ?? chosenReciter.name;

    try {
      const result = await exportAyahRecitationVideo({
        ayahs: videoAyahs,
        reciterId: chosenReciter.id,
        reciterName: reciterLocalized,
        displayMode: videoDisplayMode,
        locale,
        signal: controller.signal,
        onProgress: (prog) => setVideoProgress(prog),
        cardOptions: {
          kind: card.kind,
          title: card.title,
          bodyText: card.bodyText,
          sourceText: card.sourceText,
          palette,
          format,
          template,
          fontScale,
          textAlign,
          showHeader,
          showFooter,
          showBasmalah: cardAllowBasmalah && showBasmalah,
          footerLabel: cardFooterLabel,
          background,
          customBgImage,
          bgDimOpacity,
        },
      });
      const url = URL.createObjectURL(result.blob);
      setGeneratedVideo({ url, result });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setStatusKey('videoError');
      }
    } finally {
      setIsExportingVideo(false);
      setVideoProgress(null);
      if (videoAbortRef.current === controller) {
        videoAbortRef.current = null;
      }
    }
  };

  const handleDownloadVideo = () => {
    if (!generatedVideo) return;
    const link = document.createElement('a');
    link.href = generatedVideo.url;
    link.download = `${card.fileName}-${format}.${generatedVideo.result.ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setStatusKey('videoSaved');
    window.setTimeout(() => setStatusKey((prev) => (prev === 'videoSaved' ? null : prev)), 2500);
  };

  const handleShareVideo = async () => {
    if (!generatedVideo) return;
    const { blob, ext, mimeType } = generatedVideo.result;
    const file = new File([blob], `${card.fileName}-${format}.${ext}`, { type: mimeType });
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
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    handleDownloadVideo();
  };

  const statusMsg =
    statusKey === 'renderError'
      ? t.quran.shareModal.renderError
      : statusKey === 'savedSuccess'
        ? t.quran.shareModal.savedSuccess
        : statusKey === 'videoSaved'
          ? locale === 'ar'
            ? 'تم حفظ الفيديو على جهازك بنجاح ✓'
            : 'Video saved to your device ✓'
          : statusKey === 'videoError'
            ? locale === 'ar'
              ? 'تعذر توليد الفيديو — تأكد من الاتصال بالإنترنت لتنزيل تلاوة القارئ أو حمّل السورة مسبقاً.'
              : 'Could not export video — check internet for reciter audio or cache surah offline.'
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
      {/* Hidden local file input for Custom Background */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleCustomBgFile}
        className="hidden"
      />

      {/* Top Bar with Image / Video+Reciter Mode Switch */}
      <div
        className="flex h-12 shrink-0 items-center justify-between gap-2 border-b px-3"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <Share2 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
          <h2 className="truncate text-xs font-bold sm:text-sm" style={{ color: 'var(--text-primary)' }}>
            {locale === 'ar' ? 'استوديو التصدير' : 'Export Studio'}
          </h2>
        </div>

        {canExportVideo && (
          <div
            className="flex shrink-0 items-center rounded-xl border p-0.5"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              disabled={isExportingVideo}
              onClick={() => setExportMode('image')}
              className="smooth-press flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold transition-colors disabled:opacity-50"
              style={{
                backgroundColor: exportMode === 'image' ? 'var(--accent)' : 'transparent',
                color: exportMode === 'image' ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
            >
              <ImageIcon className="h-3.5 w-3.5" />
              <span>{locale === 'ar' ? 'صورة' : 'Image'}</span>
            </button>
            <button
              type="button"
              disabled={isExportingVideo}
              onClick={() => setExportMode('video')}
              className="smooth-press flex h-7 items-center gap-1 rounded-lg px-2.5 text-[11px] font-bold transition-colors disabled:opacity-50"
              style={{
                backgroundColor: exportMode === 'video' ? 'var(--accent)' : 'transparent',
                color: exportMode === 'video' ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
            >
              <Film className="h-3.5 w-3.5" />
              <span>{locale === 'ar' ? 'فيديو + قارئ' : 'Video + Audio'}</span>
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            videoAbortRef.current?.abort();
            onClose();
          }}
          aria-label={t.quran.shareModal.closeAria}
          className="smooth-press flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
          style={{ color: 'var(--text-secondary)' }}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Live Preview Stage (Static Image OR Generated Video Player OR Recording Progress) */}
      <div className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden p-3">
        {exportMode === 'video' && generatedVideo ? (
          <video
            src={generatedVideo.url}
            controls
            playsInline
            className="max-h-full max-w-full rounded-2xl border bg-black object-contain shadow-lg"
            style={{ borderColor: 'var(--border-strong)' }}
          />
        ) : previewDataUrl ? (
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

        {/* Live Video Recording Overlay */}
        {isExportingVideo && videoProgress && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
            <div
              className="w-full max-w-xs space-y-3 rounded-2xl border p-4 text-center shadow-2xl"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <div className="flex items-center justify-center gap-2 text-xs font-bold" style={{ color: 'var(--accent)' }}>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>
                  {videoProgress.phase === 'loading_audio'
                    ? locale === 'ar'
                      ? `تجهيز تلاوة الآية ${formatNum(videoProgress.currentIndex)} من ${formatNum(videoProgress.totalCount)}...`
                      : `Loading Ayah ${videoProgress.currentIndex} of ${videoProgress.totalCount}...`
                    : videoProgress.phase === 'recording'
                      ? locale === 'ar'
                        ? `تسجيل الفيديو (الآية ${formatNum(videoProgress.currentIndex)} من ${formatNum(videoProgress.totalCount)})...`
                        : `Recording HD Video (${videoProgress.currentIndex}/${videoProgress.totalCount})...`
                      : locale === 'ar'
                        ? 'حفظ ملف الفيديو النهائي...'
                        : 'Finalizing video file...'}
                </span>
              </div>

              <div
                className="h-2 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{
                    width: `${videoProgress.percent}%`,
                    backgroundColor: 'var(--accent)',
                  }}
                />
              </div>

              <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
                <span className="tabular-nums font-bold">{videoProgress.percent}%</span>
                <button
                  type="button"
                  onClick={() => videoAbortRef.current?.abort()}
                  className="rounded-lg px-2 py-0.5 font-bold"
                  style={{ color: 'var(--danger)' }}
                >
                  {locale === 'ar' ? 'إلغاء' : 'Cancel'}
                </button>
              </div>
            </div>
          </div>
        )}

        {statusMsg && (
          <div
            role="status"
            className="absolute bottom-3 left-1/2 max-w-[92%] -translate-x-1/2 rounded-2xl border px-3.5 py-1.5 text-center text-xs font-bold shadow-md backdrop-blur-md"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor:
                statusKey === 'renderError' || statusKey === 'videoError'
                  ? 'var(--danger)'
                  : 'var(--accent)',
              color:
                statusKey === 'renderError' || statusKey === 'videoError'
                  ? 'var(--danger)'
                  : 'var(--accent)',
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
        {/* Always-Visible Multi-Ayah Selector Strip (when sharing Quran Ayahs) */}
        {topAddon && (
          <div className="border-b px-3 py-2" style={{ borderColor: 'var(--border-subtle)' }}>
            {topAddon}
          </div>
        )}

        {/* Studio Tabs (4 Clean Tabs) */}
        <div
          className="grid grid-cols-4 border-b px-1.5 pt-1"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {(
            [
              {
                id: 'format' as const,
                label:
                  exportMode === 'video'
                    ? locale === 'ar'
                      ? 'القارئ والمقاس'
                      : 'Reciter & Size'
                    : locale === 'ar'
                      ? 'المقاس'
                      : 'Format',
                Icon: exportMode === 'video' ? Volume2 : SlidersHorizontal,
              },
              {
                id: 'background' as const,
                label: locale === 'ar' ? 'الخلفيات' : 'Backgrounds',
                Icon: ImageIcon,
              },
              {
                id: 'design' as const,
                label: locale === 'ar' ? 'القالب والألوان' : 'Style',
                Icon: Palette,
              },
              {
                id: 'text' as const,
                label: locale === 'ar' ? 'الخط' : 'Text',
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
                className="smooth-press flex min-h-[36px] items-center justify-center gap-1 border-b-2 px-1 text-[11px] font-bold transition-colors"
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
        <div className="app-scroll max-h-[30dvh] space-y-2.5 px-3 py-2">
          {studioTab === 'format' && (
            <>
              {/* Video Reciter & Sync Options (shown when Video+Reciter mode is active) */}
              {exportMode === 'video' && canExportVideo && (
                <div
                  className="space-y-2 rounded-xl border p-2"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="video-reciter-select"
                      className="shrink-0 text-[11px] font-bold"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {locale === 'ar' ? 'القارئ:' : 'Reciter:'}
                    </label>
                    <select
                      id="video-reciter-select"
                      value={videoReciterId}
                      onChange={(e) => setVideoReciterId(e.target.value)}
                      className="min-w-0 flex-1 rounded-lg border px-2 py-1 text-xs font-semibold"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-strong)',
                        color: 'var(--text-primary)',
                        fontSize: '13px',
                      }}
                    >
                      {VERIFIED_RECITERS.map((r) => (
                        <option key={r.id} value={r.id}>
                          {t.quran.audio.reciters[r.id]?.name ?? r.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setVideoDisplayMode('synced')}
                      className="smooth-press rounded-lg border px-2 py-1.5 text-[11px] font-bold"
                      style={{
                        backgroundColor:
                          videoDisplayMode === 'synced' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        borderColor:
                          videoDisplayMode === 'synced' ? 'var(--accent)' : 'var(--border-subtle)',
                        color:
                          videoDisplayMode === 'synced'
                            ? 'var(--accent)'
                            : 'var(--text-secondary)',
                      }}
                    >
                      {locale === 'ar' ? 'آية بآية مع الصوت' : 'Synced Ayah-by-Ayah'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setVideoDisplayMode('all')}
                      className="smooth-press rounded-lg border px-2 py-1.5 text-[11px] font-bold"
                      style={{
                        backgroundColor:
                          videoDisplayMode === 'all' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        borderColor:
                          videoDisplayMode === 'all' ? 'var(--accent)' : 'var(--border-subtle)',
                        color:
                          videoDisplayMode === 'all' ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {locale === 'ar' ? 'كل الآيات معاً' : 'All Ayahs Together'}
                    </button>
                  </div>

                  {videoAyahs && videoAyahs.length > MAX_VIDEO_AYAHS && (
                    <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {locale === 'ar'
                        ? `ملاحظة: حفاظاً على سرعة الجهاز، سيتضمن الفيديو أول ${formatNum(MAX_VIDEO_AYAHS)} آيات من التحديد.`
                        : `Note: Video export includes the first ${MAX_VIDEO_AYAHS} selected ayahs for smooth performance.`}
                    </p>
                  )}
                </div>
              )}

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

          {studioTab === 'background' && (
            <>
              {/* Custom Image Upload from Device + Clear */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="smooth-press flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold"
                  style={{
                    backgroundColor:
                      background === 'custom' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    borderColor:
                      background === 'custom' ? 'var(--accent)' : 'var(--border-strong)',
                    color: background === 'custom' ? 'var(--accent)' : 'var(--text-primary)',
                  }}
                >
                  <ImagePlus className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                  <span>
                    {customBgImage
                      ? locale === 'ar'
                        ? 'تغيير الخلفية المخصصة'
                        : 'Change Custom Photo'
                      : locale === 'ar'
                        ? 'اختيار خلفية مخصصة من جهازك'
                        : 'Upload Custom Background'}
                  </span>
                </button>

                {customBgImage && (
                  <button
                    type="button"
                    onClick={handleClearCustomBg}
                    aria-label={locale === 'ar' ? 'حذف الخلفية المخصصة' : 'Remove custom photo'}
                    className="smooth-press flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-xl border"
                    style={{
                      backgroundColor: 'var(--danger-soft)',
                      borderColor: 'var(--danger)',
                      color: 'var(--danger)',
                    }}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Offline High-Res Procedural Background Library (0 KB static image bloat) */}
              <div className="grid grid-cols-4 gap-1.5">
                {SHARE_BACKGROUND_LIBRARY.map((bg) => {
                  const active = background === bg.id;
                  return (
                    <button
                      key={bg.id}
                      type="button"
                      onClick={() => setBackground(bg.id)}
                      className="smooth-press flex flex-col items-center gap-1 rounded-xl border p-1.5 text-center"
                      style={{
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                        borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                        color: active ? 'var(--accent)' : 'var(--text-primary)',
                      }}
                    >
                      <span
                        className="h-7 w-full rounded-lg border"
                        style={{
                          background: bg.previewGradient,
                          borderColor: 'rgba(255,255,255,0.2)',
                        }}
                      />
                      <span className="max-w-full truncate text-[10px] font-bold">
                        {locale === 'ar' ? bg.ar : bg.en}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Readability Dim Slider when scenic/custom background is active */}
              {background !== 'none' && (
                <div className="flex items-center gap-2 pt-0.5">
                  <label
                    htmlFor="bg-dim-slider"
                    className="shrink-0 text-[11px] font-semibold"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {locale === 'ar' ? 'تعتيم الخلفية' : 'Dim Overlay'}
                  </label>
                  <input
                    id="bg-dim-slider"
                    type="range"
                    min={15}
                    max={85}
                    value={Math.round(bgDimOpacity * 100)}
                    onChange={(e) => setBgDimOpacity(Number(e.target.value) / 100)}
                    className="h-1.5 flex-1 accent-[var(--accent)]"
                  />
                  <span
                    className="tabular-nums w-9 text-end text-[11px] font-bold"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {Math.round(bgDimOpacity * 100)}%
                  </span>
                </div>
              )}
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
                  const active = palette === p.id && background === 'none';
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setPalette(p.id);
                        if (background !== 'none') setBackground('none');
                      }}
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

        {/* Publish & Export Action Bar */}
        <div
          className="space-y-1.5 border-t px-3 py-2.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {exportMode === 'video' && canExportVideo ? (
            generatedVideo ? (
              <div className="space-y-1.5">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleShareVideo}
                    className="smooth-press flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-text)',
                    }}
                  >
                    <Share2 className="h-4 w-4 shrink-0" />
                    <span>{locale === 'ar' ? 'مشاركة الفيديو' : 'Share Video'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadVideo}
                    className="smooth-press flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border text-xs font-bold"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-strong)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <Download className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                    <span>
                      {locale === 'ar'
                        ? `حفظ (${generatedVideo.result.ext.toUpperCase()})`
                        : `Save (.${generatedVideo.result.ext})`}
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={clearGeneratedVideo}
                  className="smooth-press flex min-h-[34px] w-full items-center justify-center gap-1 rounded-xl border text-[11px] font-bold"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>{locale === 'ar' ? 'تعديل وإعادة التوليد' : 'Edit & Re-generate'}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isExportingVideo}
                onClick={handleGenerateVideo}
                className="smooth-press flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl text-xs font-bold disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-text)',
                }}
              >
                {isExportingVideo ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Film className="h-4 w-4 shrink-0" />
                )}
                <span>
                  {isExportingVideo
                    ? locale === 'ar'
                      ? 'جاري تجهيز الفيديو...'
                      : 'Generating Video...'
                    : locale === 'ar'
                      ? 'توليد وتصدير فيديو HD بصوت القارئ'
                      : 'Generate HD Video with Reciter Audio'}
                </span>
              </button>
            )
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={!previewDataUrl}
                  onClick={handleNativeShareImage}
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
                  onClick={handleDownloadImage}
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
            </>
          )}
        </div>
      </div>
    </div>
  );
};
