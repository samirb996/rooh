import { toArabicIndicDigits } from './dateUtils';

export type ShareCardPalette = 'cream' | 'emerald' | 'night' | 'mihrab';
export type ShareCardFormat = 'square' | 'story';
export type ShareCardKind = 'ayah' | 'dhikr' | 'hadith';

export interface RenderIslamicCardOptions {
  kind: ShareCardKind;
  title: string;
  bodyText: string;
  sourceText?: string;
  palette: ShareCardPalette;
  format?: ShareCardFormat;
  footerLabel?: string;
}

interface RenderAyahCardOptions {
  ayahText: string;
  surahName: string;
  ayahNumber: number;
  pageNumber: number;
  palette: ShareCardPalette;
  format?: ShareCardFormat;
  footerLabel?: string;
}

const PALETTES: Record<
  ShareCardPalette,
  { bg: string; bg2?: string; border: string; ornament: string; text: string; meta: string }
> = {
  cream: {
    bg: '#FAF6EE',
    border: '#C9B182',
    ornament: '#9E7432',
    text: '#1C1915',
    meta: '#5C5244',
  },
  emerald: {
    bg: '#0A362A',
    bg2: '#124D3C',
    border: '#D9BA7B',
    ornament: '#E8C988',
    text: '#FAF6EE',
    meta: '#CFE3DC',
  },
  night: {
    bg: '#0E1311',
    bg2: '#161E1B',
    border: '#34D399',
    ornament: '#E3BE78',
    text: '#F2EFE9',
    meta: '#A8B3AF',
  },
  mihrab: {
    bg: '#F4EFE4',
    bg2: '#EAE2D0',
    border: '#0F5C47',
    ornament: '#A67C37',
    text: '#182420',
    meta: '#485E56',
  },
};

function wrapRtlLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.split(/\n+/).map((p) => p.trim()).filter(Boolean);
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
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
  }
  return lines;
}

function drawIslamicOrnamentHeader(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2;

  // 8-pointed Rub' el-Hizb emblem
  ctx.translate(cx, y);
  ctx.strokeRect(-14, -14, 28, 28);
  ctx.save();
  ctx.rotate(Math.PI / 4);
  ctx.strokeRect(-14, -14, 28, 28);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Renders a high-resolution ornamental Islamic card (Ayah, Dhikr, Dua, or Hadith)
 * locally on HTML5 Canvas in Square (1080x1080) or Story (1080x1920) format.
 */
export async function renderIslamicCardCanvas(
  options: RenderIslamicCardOptions
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Continue if font readiness check fails
    }
  }

  const format: ShareCardFormat = options.format ?? 'square';
  const width = 1080;
  const paddingX = format === 'story' ? 104 : 110;
  const maxTextWidth = width - paddingX * 2;
  const colors = PALETTES[options.palette];

  const tempCanvas = document.createElement('canvas');
  const tempCtx = tempCanvas.getContext('2d');
  if (!tempCtx) throw new Error('Canvas 2D context unavailable');

  const textLen = options.bodyText.length;
  let fontSize =
    textLen > 520 ? 34 : textLen > 350 ? 40 : textLen > 180 ? 46 : format === 'story' ? 58 : 54;
  if (format === 'story' && textLen <= 140) {
    fontSize = 62;
  }
  const lineHeight = Math.round(fontSize * 2.05);

  tempCtx.direction = 'rtl';
  tempCtx.font = `400 ${fontSize}px "Amiri Quran", serif`;
  const lines = wrapRtlLines(tempCtx, options.bodyText, maxTextWidth);

  const headerHeight = format === 'story' ? 320 : 210;
  const footerHeight = format === 'story' ? 300 : 190;
  const minHeight = format === 'story' ? 1920 : 1080;
  const height = Math.max(minHeight, headerHeight + lines.length * lineHeight + footerHeight);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Background (solid or rich diagonal gradient)
  if (colors.bg2) {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, colors.bg);
    grad.addColorStop(1, colors.bg2);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = colors.bg;
  }
  ctx.fillRect(0, 0, width, height);

  // Mihrab subtle top arch for 'mihrab' and 'emerald' palettes
  if (options.palette === 'mihrab' || options.palette === 'emerald') {
    ctx.save();
    ctx.strokeStyle = colors.border;
    ctx.globalAlpha = 0.25;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(86, height - 86);
    ctx.lineTo(86, 260);
    ctx.quadraticCurveTo(86, 90, width / 2, 74);
    ctx.quadraticCurveTo(width - 86, 90, width - 86, 260);
    ctx.lineTo(width - 86, height - 86);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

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

  // Top ornamental emblem & Title
  const emblemY = format === 'story' ? 180 : 108;
  drawIslamicOrnamentHeader(ctx, width / 2, emblemY, colors.ornament);

  const titleY = format === 'story' ? 254 : 168;
  ctx.textAlign = 'center';
  ctx.fillStyle = colors.ornament;
  ctx.font = '700 34px "IBM Plex Sans Arabic", sans-serif';
  ctx.fillText(options.title, width / 2, titleY);

  // Decorative separator line
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 160, titleY + 28);
  ctx.lineTo(width / 2 + 160, titleY + 28);
  ctx.stroke();

  // Body Lines (Always RTL Arabic script)
  ctx.direction = 'rtl';
  ctx.fillStyle = colors.text;
  ctx.font = `400 ${fontSize}px "Amiri Quran", serif`;
  const textBlockHeight = lines.length * lineHeight;
  const availableBody = height - headerHeight - footerHeight;
  const startY =
    headerHeight +
    Math.max(lineHeight * 0.72, (availableBody - textBlockHeight) / 2 + lineHeight * 0.68);

  lines.forEach((line, i) => {
    ctx.fillText(line, width / 2, startY + i * lineHeight);
  });

  // Optional Source line above footer
  if (options.sourceText) {
    ctx.fillStyle = colors.ornament;
    ctx.font = '600 24px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(options.sourceText, width / 2, height - (format === 'story' ? 180 : 128));
  }

  // Footer Brand & Domain
  ctx.fillStyle = colors.meta;
  ctx.font = '500 25px "IBM Plex Sans Arabic", sans-serif';
  const footerLabel = options.footerLabel ?? 'رووح · rooh.samirb.com';
  ctx.fillText(footerLabel, width / 2, height - (format === 'story' ? 116 : 80));

  return canvas;
}

/**
 * Backwards-compatible wrapper for Quranic Ayah share cards.
 */
export async function renderAyahShareCanvas(
  options: RenderAyahCardOptions
): Promise<HTMLCanvasElement> {
  const fullText = `${options.ayahText} ﴿${toArabicIndicDigits(options.ayahNumber)}﴾`;
  return renderIslamicCardCanvas({
    kind: 'ayah',
    title: options.surahName,
    bodyText: fullText,
    palette: options.palette,
    format: options.format ?? 'square',
    footerLabel:
      options.footerLabel ??
      `${options.surahName} · صفحة ${toArabicIndicDigits(options.pageNumber)} · رووح`,
  });
}
