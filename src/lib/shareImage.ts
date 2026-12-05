import { toArabicIndicDigits } from './dateUtils';

export type ShareCardPalette = 'cream' | 'emerald' | 'night';

interface RenderAyahCardOptions {
  ayahText: string;
  surahName: string;
  ayahNumber: number;
  pageNumber: number;
  palette: ShareCardPalette;
  footerLabel?: string;
}

const PALETTES: Record<
  ShareCardPalette,
  { bg: string; border: string; ornament: string; text: string; meta: string }
> = {
  cream: {
    bg: '#FAF6EE',
    border: '#C9B182',
    ornament: '#9E7432',
    text: '#1C1915',
    meta: '#5C5244',
  },
  emerald: {
    bg: '#0D4A3A',
    border: '#D9BA7B',
    ornament: '#E8C988',
    text: '#FAF6EE',
    meta: '#CFE3DC',
  },
  night: {
    bg: '#111715',
    border: '#34D399',
    ornament: '#E3BE78',
    text: '#F2EFE9',
    meta: '#A8B3AF',
  },
};

function wrapRtlLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const testLine = current ? `${current} ${word}` : word;
    const width = ctx.measureText(testLine).width;
    if (width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = testLine;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Renders a high-resolution ornamental Quranic Ayah card locally on HTML5 Canvas (1080px wide)
 * with zero external network calls or watermarks.
 */
export async function renderAyahShareCanvas(
  options: RenderAyahCardOptions
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Continue if font readiness check fails
    }
  }

  const width = 1080;
  const paddingX = 110;
  const maxTextWidth = width - paddingX * 2;
  const colors = PALETTES[options.palette];

  const tempCanvas = document.createElement('canvas');
  const tempCtx = tempCanvas.getContext('2d');
  if (!tempCtx) throw new Error('Canvas 2D context unavailable');

  const fullText = `${options.ayahText} ﴿${toArabicIndicDigits(options.ayahNumber)}﴾`;
  const fontSize = fullText.length > 350 ? 40 : fullText.length > 180 ? 46 : 54;
  const lineHeight = Math.round(fontSize * 2.15);

  tempCtx.direction = 'rtl';
  tempCtx.font = `400 ${fontSize}px "Amiri Quran", serif`;
  const lines = wrapRtlLines(tempCtx, fullText, maxTextWidth);

  const headerHeight = 200;
  const footerHeight = 180;
  const height = Math.max(1080, headerHeight + lines.length * lineHeight + footerHeight);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Background
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, width, height);

  // Double classic Mushaf frame
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 3;
  ctx.strokeRect(44, 44, width - 88, height - 88);

  ctx.lineWidth = 1.2;
  ctx.strokeRect(58, 58, width - 116, height - 116);

  // Corner diamonds
  const corners = [
    [44, 44],
    [width - 44, 44],
    [44, height - 44],
    [width - 44, height - 44],
  ];
  ctx.fillStyle = colors.ornament;
  for (const [cx, cy] of corners) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-9, -9, 18, 18);
    ctx.restore();
  }

  // Header Surah Name
  ctx.textAlign = 'center';
  ctx.fillStyle = colors.ornament;
  ctx.font = '600 34px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText(options.surahName, width / 2, 138);

  // Decorative separator line
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 150, 165);
  ctx.lineTo(width / 2 + 150, 165);
  ctx.stroke();

  // Ayah Lines (Always RTL Uthmani Quranic script)
  ctx.direction = 'rtl';
  ctx.fillStyle = colors.text;
  ctx.font = `400 ${fontSize}px "Amiri Quran", serif`;
  const textBlockHeight = lines.length * lineHeight;
  const availableBody = height - headerHeight - footerHeight;
  const startY = headerHeight + Math.max(lineHeight * 0.75, (availableBody - textBlockHeight) / 2 + lineHeight * 0.72);

  lines.forEach((line, i) => {
    ctx.fillText(line, width / 2, startY + i * lineHeight);
  });

  // Footer Reference
  ctx.fillStyle = colors.meta;
  ctx.font = '500 26px "IBM Plex Sans Arabic", sans-serif';
  const footerLabel =
    options.footerLabel ??
    `${options.surahName} · الآية ${toArabicIndicDigits(options.ayahNumber)} · صفحة ${toArabicIndicDigits(options.pageNumber)}`;
  ctx.fillText(footerLabel, width / 2, height - 96);

  return canvas;
}
