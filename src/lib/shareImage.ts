import { toArabicIndicDigits } from './dateUtils';

export type ShareCardPalette =
  | 'cream'
  | 'emerald'
  | 'night'
  | 'mihrab'
  | 'fajr'
  | 'madinah'
  | 'kaaba'
  | 'desert';
export type ShareCardFormat = 'square' | 'story' | 'portrait';
export type ShareCardTemplate = 'ornate' | 'mihrab' | 'geometric' | 'minimal';
export type ShareCardFontScale = 'sm' | 'md' | 'lg' | 'xl';
export type ShareCardTextAlign = 'center' | 'right';
export type ShareCardKind = 'ayah' | 'dhikr' | 'hadith';

export interface RenderIslamicCardOptions {
  kind: ShareCardKind;
  title: string;
  bodyText: string;
  sourceText?: string;
  palette: ShareCardPalette;
  format?: ShareCardFormat;
  template?: ShareCardTemplate;
  fontScale?: ShareCardFontScale;
  textAlign?: ShareCardTextAlign;
  showHeader?: boolean;
  showFooter?: boolean;
  showBasmalah?: boolean;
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
  fajr: {
    bg: '#0E2440',
    bg2: '#1A3E68',
    border: '#C9B37E',
    ornament: '#F2DDA8',
    text: '#F7FAFF',
    meta: '#C2D4EC',
  },
  madinah: {
    bg: '#163526',
    bg2: '#244F3B',
    border: '#D9BE84',
    ornament: '#F0D79D',
    text: '#FBF8F1',
    meta: '#CFE0D7',
  },
  kaaba: {
    bg: '#0A0A0C',
    bg2: '#191714',
    border: '#D4AF37',
    ornament: '#F0CE6B',
    text: '#FAF5E8',
    meta: '#C6B99B',
  },
  desert: {
    bg: '#F5E8D0',
    bg2: '#E7D4B3',
    border: '#7A5633',
    ornament: '#8D5B26',
    text: '#2B1D12',
    meta: '#634A34',
  },
};

function wrapRtlLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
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

function drawGeometricLattice(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.08;
  ctx.lineWidth = 1.5;
  const step = 120;
  for (let y = step / 2; y < height; y += step) {
    for (let x = step / 2; x < width; x += step) {
      ctx.save();
      ctx.translate(x, y);
      ctx.strokeRect(-22, -22, 44, 44);
      ctx.rotate(Math.PI / 4);
      ctx.strokeRect(-22, -22, 44, 44);
      ctx.restore();
    }
  }
  ctx.restore();
}

/**
 * Renders a high-resolution ornamental Islamic card (Ayah/Multi-Ayah, Dhikr, Dua, or Hadith)
 * locally on HTML5 Canvas in Square (1080x1080), Portrait (1080x1350), or Story/Reels (1080x1920).
 */
export async function renderIslamicCardCanvas(
  options: RenderIslamicCardOptions
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && 'fonts' in document) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 600)),
      ]);
    } catch {
      // Continue if font readiness check fails
    }
  }

  const format: ShareCardFormat = options.format ?? 'square';
  const template: ShareCardTemplate = options.template ?? 'ornate';
  const fontScale: ShareCardFontScale = options.fontScale ?? 'md';
  const textAlign: ShareCardTextAlign = options.textAlign ?? 'center';
  const showHeader = options.showHeader !== false;
  const showFooter = options.showFooter !== false;
  const showBasmalah = Boolean(options.showBasmalah);

  const width = 1080;
  const paddingX = format === 'story' ? 104 : 110;
  const maxTextWidth = width - paddingX * 2;
  const colors = PALETTES[options.palette];

  const tempCanvas = document.createElement('canvas');
  const tempCtx = tempCanvas.getContext('2d');
  if (!tempCtx) throw new Error('Canvas 2D context unavailable');

  const textLen = options.bodyText.length;
  let baseFontSize =
    textLen > 950
      ? 28
      : textLen > 680
        ? 32
        : textLen > 450
          ? 36
          : textLen > 260
            ? 42
            : textLen > 140
              ? 48
              : format === 'story'
                ? 58
                : 54;
  if (format === 'story' && textLen <= 120) {
    baseFontSize = 62;
  }
  const scaleFactor =
    fontScale === 'sm' ? 0.84 : fontScale === 'lg' ? 1.14 : fontScale === 'xl' ? 1.28 : 1;

  let fontSize = Math.max(24, Math.round(baseFontSize * scaleFactor));
  let lineHeight = Math.round(fontSize * 2.02);

  tempCtx.direction = 'rtl';
  tempCtx.font = `400 ${fontSize}px "Amiri Quran", serif`;
  let lines = wrapRtlLines(tempCtx, options.bodyText, maxTextWidth);

  const headerHeight = showHeader
    ? format === 'story'
      ? 310
      : 215
    : format === 'story'
      ? 140
      : 100;
  const basmalahSpace = showBasmalah ? Math.round(fontSize * 1.9) : 0;
  const footerHeight = showFooter
    ? format === 'story'
      ? 270
      : 175
    : format === 'story'
      ? 130
      : 95;
  const targetHeight = format === 'story' ? 1920 : format === 'portrait' ? 1350 : 1080;

  // Gently auto-fit font slightly if multi-ayah text barely exceeds target ratio
  while (
    headerHeight + basmalahSpace + lines.length * lineHeight + footerHeight > targetHeight &&
    fontSize > 26
  ) {
    fontSize -= 2;
    lineHeight = Math.round(fontSize * 1.96);
    tempCtx.font = `400 ${fontSize}px "Amiri Quran", serif`;
    lines = wrapRtlLines(tempCtx, options.bodyText, maxTextWidth);
  }

  const height = Math.max(
    targetHeight,
    headerHeight + basmalahSpace + lines.length * lineHeight + footerHeight
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Background
  if (colors.bg2) {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, colors.bg);
    grad.addColorStop(1, colors.bg2);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = colors.bg;
  }
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient center glow
  const radial = ctx.createRadialGradient(
    width / 2,
    height * 0.45,
    60,
    width / 2,
    height * 0.45,
    width * 0.65
  );
  radial.addColorStop(0, `${colors.ornament}18`);
  radial.addColorStop(1, 'transparent');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, width, height);

  // Template architecture
  if (template === 'geometric') {
    drawGeometricLattice(ctx, width, height, colors.ornament);
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(48, 48, width - 96, height - 96);
    ctx.save();
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(64, 64, width - 128, height - 128);
    ctx.restore();
  } else if (template === 'mihrab') {
    ctx.save();
    ctx.strokeStyle = colors.border;
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(82, height - 82);
    ctx.lineTo(82, 255);
    ctx.quadraticCurveTo(82, 86, width / 2, 70);
    ctx.quadraticCurveTo(width - 82, 86, width - 82, 255);
    ctx.lineTo(width - 82, height - 82);
    ctx.closePath();
    ctx.stroke();

    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(102, height - 102);
    ctx.lineTo(102, 265);
    ctx.quadraticCurveTo(102, 110, width / 2, 94);
    ctx.quadraticCurveTo(width - 102, 110, width - 102, 265);
    ctx.lineTo(width - 102, height - 102);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  } else if (template === 'ornate') {
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 3;
    ctx.strokeRect(44, 44, width - 88, height - 88);

    ctx.lineWidth = 1.2;
    ctx.strokeRect(58, 58, width - 116, height - 116);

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
  } else {
    ctx.save();
    ctx.strokeStyle = colors.border;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(56, 56, width - 112, height - 112);
    ctx.restore();
  }

  // Header
  if (showHeader) {
    const emblemY = format === 'story' ? 175 : 108;
    drawIslamicOrnamentHeader(ctx, width / 2, emblemY, colors.ornament);

    const titleY = format === 'story' ? 248 : 168;
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.ornament;
    ctx.font = '700 34px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(options.title, width / 2, titleY);

    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 160, titleY + 28);
    ctx.lineTo(width / 2 + 160, titleY + 28);
    ctx.stroke();
  }

  // Body Text Block
  const textBlockHeight = basmalahSpace + lines.length * lineHeight;
  const availableBody = height - headerHeight - footerHeight;
  let cursorY =
    headerHeight +
    Math.max(lineHeight * 0.72, (availableBody - textBlockHeight) / 2 + lineHeight * 0.68);

  if (showBasmalah) {
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.ornament;
    ctx.font = `400 ${Math.max(26, fontSize - 4)}px "Amiri Quran", serif`;
    ctx.fillText('بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', width / 2, cursorY);
    cursorY += basmalahSpace;
  }

  ctx.direction = 'rtl';
  ctx.textAlign = textAlign;
  ctx.fillStyle = colors.text;
  ctx.font = `400 ${fontSize}px "Amiri Quran", serif`;
  const textX = textAlign === 'right' ? width - paddingX : width / 2;

  lines.forEach((line, i) => {
    ctx.fillText(line, textX, cursorY + i * lineHeight);
  });

  // Optional Source line above footer
  if (options.sourceText && showFooter) {
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.ornament;
    ctx.font = '600 24px "IBM Plex Sans Arabic", sans-serif';
    ctx.fillText(options.sourceText, width / 2, height - (format === 'story' ? 176 : 124));
  }

  // Footer Brand & Domain
  if (showFooter) {
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.meta;
    ctx.font = '500 25px "IBM Plex Sans Arabic", sans-serif';
    const footerLabel = options.footerLabel ?? 'رووح · rooh.samirb.com';
    ctx.fillText(footerLabel, width / 2, height - (format === 'story' ? 112 : 76));
  }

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
