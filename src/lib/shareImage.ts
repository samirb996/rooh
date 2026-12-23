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

export type ShareCardBackground =
  | 'none'
  | 'starry_night'
  | 'mosque_horizon'
  | 'dawn_clouds'
  | 'golden_marble'
  | 'andalusi_arch'
  | 'desert_dunes'
  | 'emerald_mist'
  | 'custom';

export interface ShareBackgroundOption {
  id: Exclude<ShareCardBackground, 'custom'>;
  ar: string;
  en: string;
  previewGradient: string;
}

export const SHARE_BACKGROUND_LIBRARY: ShareBackgroundOption[] = [
  {
    id: 'none',
    ar: 'لون القالب',
    en: 'Theme Color',
    previewGradient: 'linear-gradient(135deg, #0D4A3A 0%, #166852 100%)',
  },
  {
    id: 'starry_night',
    ar: 'سماء ليل ونجوم',
    en: 'Starry Night',
    previewGradient: 'linear-gradient(180deg, #071124 0%, #10254A 65%, #1A3A63 100%)',
  },
  {
    id: 'mosque_horizon',
    ar: 'أفق مسجد ليلي',
    en: 'Mosque Horizon',
    previewGradient: 'linear-gradient(180deg, #0A1E24 0%, #134144 65%, #071418 100%)',
  },
  {
    id: 'dawn_clouds',
    ar: 'فجر وغيوم',
    en: 'Dawn Sky',
    previewGradient: 'linear-gradient(180deg, #1B2C4F 0%, #4A5476 52%, #B57D58 100%)',
  },
  {
    id: 'golden_marble',
    ar: 'رخام مذهّب',
    en: 'Gold Marble',
    previewGradient: 'linear-gradient(135deg, #111312 0%, #1F2622 50%, #3A301C 100%)',
  },
  {
    id: 'andalusi_arch',
    ar: 'زخرفة أندلسية',
    en: 'Andalusi',
    previewGradient: 'linear-gradient(145deg, #241913 0%, #3E2A1E 60%, #5B3E26 100%)',
  },
  {
    id: 'desert_dunes',
    ar: 'غروب صحراوي',
    en: 'Desert Sunset',
    previewGradient: 'linear-gradient(180deg, #291B2E 0%, #7C443B 55%, #C6834E 100%)',
  },
  {
    id: 'emerald_mist',
    ar: 'نور زمردي',
    en: 'Emerald Mist',
    previewGradient: 'linear-gradient(160deg, #041C15 0%, #0B4635 55%, #166951 100%)',
  },
];

export interface ShareBrandWatermark {
  qrImage: HTMLImageElement;
  appName: string;
  domain: string;
}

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
  background?: ShareCardBackground;
  customBgImage?: HTMLImageElement | null;
  bgDimOpacity?: number;
  qrWatermark?: ShareBrandWatermark | null;
}

export interface VideoFrameAnimationState {
  timeSec: number;
  /** 0..1 smooth fade/entrance progress of current ayah slide */
  slideProgress: number;
  /** 0..1 normalized real-time voice energy for audio wave */
  audioLevel: number;
  reciterName?: string;
  slideBadge?: string;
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

function deterministicHash(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

export function wrapRtlLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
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
  color: string,
  scale = 1
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 2 * scale;
  const r = 14 * scale;

  ctx.translate(cx, y);
  ctx.strokeRect(-r, -r, r * 2, r * 2);
  ctx.save();
  ctx.rotate(Math.PI / 4);
  ctx.strokeRect(-r, -r, r * 2, r * 2);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(0, 0, 4 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGeometricLattice(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  color: string,
  alpha = 0.08,
  scale = 1
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 1.5 * scale;
  const step = 120 * scale;
  const r = 22 * scale;
  for (let y = step / 2; y < height; y += step) {
    for (let x = step / 2; x < width; x += step) {
      ctx.save();
      ctx.translate(x, y);
      ctx.strokeRect(-r, -r, r * 2, r * 2);
      ctx.rotate(Math.PI / 4);
      ctx.strokeRect(-r, -r, r * 2, r * 2);
      ctx.restore();
    }
  }
  ctx.restore();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  width: number,
  height: number,
  zoom = 1
) {
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  const scale = Math.max(width / iw, height / ih) * zoom;
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = (width - dw) / 2;
  const dy = (height - dh) / 2;
  ctx.drawImage(img, dx, dy, dw, dh);
}

function drawProceduralBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  background: ShareCardBackground,
  customBgImage: HTMLImageElement | null | undefined,
  dimOpacity: number,
  timeSec = 0
) {
  const s = width / 1080;

  if (background === 'custom' && customBgImage) {
    const gentleZoom = 1 + Math.min(0.06, timeSec * 0.004);
    drawCoverImage(ctx, customBgImage, width, height, gentleZoom);
    ctx.fillStyle = `rgba(6, 10, 12, ${Math.min(0.88, Math.max(0.1, dimOpacity))})`;
    ctx.fillRect(0, 0, width, height);
    return;
  }

  if (background === 'starry_night') {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#050B18');
    grad.addColorStop(0.55, '#0D2142');
    grad.addColorStop(1, '#17345C');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle glowing crescent moon top-left
    const moonX = width * 0.2;
    const moonY = height * 0.14;
    const moonGlow = ctx.createRadialGradient(moonX, moonY, 8 * s, moonX, moonY, 160 * s);
    moonGlow.addColorStop(0, 'rgba(246, 224, 168, 0.34)');
    moonGlow.addColorStop(1, 'transparent');
    ctx.fillStyle = moonGlow;
    ctx.fillRect(0, 0, width, height);

    ctx.save();
    ctx.fillStyle = '#F7E7B8';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 28 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#08142B';
    ctx.beginPath();
    ctx.arc(moonX + 11 * s, moonY - 6 * s, 25 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Twinkling deterministic starfield
    for (let i = 0; i < 110; i += 1) {
      const sx = deterministicHash(i + 1) * width;
      const sy = deterministicHash(i + 101) * height * 0.86;
      const radius = (0.8 + deterministicHash(i + 201) * 2.1) * s;
      const twinkle = 0.45 + 0.55 * Math.sin(timeSec * 2.4 + i * 1.7);
      ctx.fillStyle = `rgba(255, 248, 225, ${(0.28 + twinkle * 0.58).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (background === 'mosque_horizon') {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#07171C');
    grad.addColorStop(0.58, '#0F3639');
    grad.addColorStop(0.84, '#1B524E');
    grad.addColorStop(1, '#081518');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Soft halo behind central dome
    const halo = ctx.createRadialGradient(
      width / 2,
      height * 0.84,
      20 * s,
      width / 2,
      height * 0.84,
      460 * s
    );
    halo.addColorStop(0, 'rgba(232, 201, 136, 0.26)');
    halo.addColorStop(1, 'transparent');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, width, height);

    // Subtle stars
    for (let i = 0; i < 60; i += 1) {
      const sx = deterministicHash(i + 301) * width;
      const sy = deterministicHash(i + 401) * height * 0.55;
      const r = (0.8 + deterministicHash(i + 501) * 1.6) * s;
      const twinkle = 0.5 + 0.5 * Math.sin(timeSec * 2 + i);
      ctx.fillStyle = `rgba(255, 246, 220, ${(0.25 + twinkle * 0.45).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Mosque domes & twin minarets silhouette along bottom
    ctx.save();
    ctx.fillStyle = 'rgba(5, 16, 19, 0.82)';
    const baseY = height;
    const horizonY = height - 120 * s;
    ctx.fillRect(0, horizonY, width, 120 * s);

    // Central grand dome
    ctx.beginPath();
    ctx.moveTo(width * 0.34, horizonY);
    ctx.quadraticCurveTo(width * 0.36, horizonY - 125 * s, width * 0.5, horizonY - 165 * s);
    ctx.quadraticCurveTo(width * 0.64, horizonY - 125 * s, width * 0.66, horizonY);
    ctx.closePath();
    ctx.fill();

    // Side domes
    for (const cx of [width * 0.25, width * 0.75]) {
      ctx.beginPath();
      ctx.arc(cx, horizonY, 72 * s, Math.PI, 0);
      ctx.fill();
    }

    // Twin minarets
    for (const mx of [width * 0.14, width * 0.86]) {
      ctx.fillRect(mx - 12 * s, horizonY - 220 * s, 24 * s, 220 * s);
      ctx.beginPath();
      ctx.moveTo(mx - 16 * s, horizonY - 220 * s);
      ctx.lineTo(mx, horizonY - 270 * s);
      ctx.lineTo(mx + 16 * s, horizonY - 220 * s);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillRect(0, baseY - 20 * s, width, 20 * s);
    ctx.restore();
  } else if (background === 'dawn_clouds') {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#13223D');
    grad.addColorStop(0.42, '#2F4063');
    grad.addColorStop(0.76, '#7E5A5E');
    grad.addColorStop(1, '#B8825E');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Soft layered dawn clouds
    ctx.save();
    for (let i = 0; i < 8; i += 1) {
      const drift = Math.sin(timeSec * 0.35 + i) * 18 * s;
      const cx = deterministicHash(i + 71) * width + drift;
      const cy = height * (0.2 + deterministicHash(i + 91) * 0.65);
      const rx = (220 + deterministicHash(i + 121) * 260) * s;
      const ry = (55 + deterministicHash(i + 141) * 65) * s;
      const cGrad = ctx.createRadialGradient(cx, cy, 10 * s, cx, cy, rx);
      cGrad.addColorStop(0, 'rgba(255, 234, 210, 0.18)');
      cGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = cGrad;
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (background === 'golden_marble') {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#0D0F0E');
    grad.addColorStop(0.5, '#191E1B');
    grad.addColorStop(1, '#0F1110');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Subtle golden marble veins
    ctx.save();
    for (let v = 0; v < 7; v += 1) {
      ctx.beginPath();
      ctx.strokeStyle =
        v % 2 === 0 ? 'rgba(218, 179, 98, 0.16)' : 'rgba(255, 240, 200, 0.08)';
      ctx.lineWidth = (1.5 + (v % 3) * 1.4) * s;
      const startY = (v / 7) * height;
      ctx.moveTo(0, startY);
      ctx.bezierCurveTo(
        width * 0.32,
        startY + (deterministicHash(v + 11) - 0.5) * 320 * s,
        width * 0.68,
        startY + (deterministicHash(v + 29) - 0.5) * 360 * s,
        width,
        startY + (deterministicHash(v + 47) - 0.5) * 240 * s
      );
      ctx.stroke();
    }
    ctx.restore();
  } else if (background === 'andalusi_arch') {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#20150F');
    grad.addColorStop(0.5, '#342217');
    grad.addColorStop(1, '#1A110C');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    drawGeometricLattice(ctx, width, height, '#E8C988', 0.12, s);
  } else if (background === 'desert_dunes') {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#1D1426');
    grad.addColorStop(0.45, '#59323B');
    grad.addColorStop(0.75, '#A95D42');
    grad.addColorStop(1, '#D8965A');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Sun glow
    const sunGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.68,
      20 * s,
      width * 0.5,
      height * 0.68,
      360 * s
    );
    sunGrad.addColorStop(0, 'rgba(255, 220, 158, 0.38)');
    sunGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = sunGrad;
    ctx.fillRect(0, 0, width, height);

    // Layered dunes silhouettes
    const duneLayers = [
      { y: height * 0.78, color: 'rgba(65, 31, 24, 0.55)', amp: 52 * s, phase: 0.4 },
      { y: height * 0.86, color: 'rgba(38, 18, 16, 0.78)', amp: 44 * s, phase: 2.1 },
    ];
    for (const layer of duneLayers) {
      ctx.fillStyle = layer.color;
      ctx.beginPath();
      ctx.moveTo(0, height);
      for (let x = 0; x <= width; x += 40 * s) {
        const dy = Math.sin((x / width) * Math.PI * 2 + layer.phase) * layer.amp;
        ctx.lineTo(x, layer.y + dy);
      }
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();
    }
  } else if (background === 'emerald_mist') {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#041A14');
    grad.addColorStop(0.5, '#0A3E2F');
    grad.addColorStop(1, '#06261D');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Soft aurora sanctuary light beams
    const shift = Math.sin(timeSec * 0.7) * 45 * s;
    const beam = ctx.createRadialGradient(
      width * 0.5 + shift,
      height * 0.35,
      30 * s,
      width * 0.5 + shift,
      height * 0.35,
      width * 0.72
    );
    beam.addColorStop(0, 'rgba(52, 211, 153, 0.22)');
    beam.addColorStop(0.5, 'rgba(232, 201, 136, 0.08)');
    beam.addColorStop(1, 'transparent');
    ctx.fillStyle = beam;
    ctx.fillRect(0, 0, width, height);
  }

  // Apply user-controlled readability dim veil over scenic backgrounds
  const effectiveDim = Math.min(0.85, Math.max(0.05, dimOpacity * 0.65));
  ctx.fillStyle = `rgba(5, 8, 10, ${effectiveDim})`;
  ctx.fillRect(0, 0, width, height);
}

/**
 * Draws a single Islamic Card frame (static PNG or animated 30fps Video frame) onto any 2D Canvas.
 */
export function drawIslamicCardFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: RenderIslamicCardOptions,
  anim?: VideoFrameAnimationState
): void {
  const s = width / 1080;
  const format: ShareCardFormat = options.format ?? 'square';
  const template: ShareCardTemplate = options.template ?? 'ornate';
  const fontScale: ShareCardFontScale = options.fontScale ?? 'md';
  const textAlign: ShareCardTextAlign = options.textAlign ?? 'center';
  const showHeader = options.showHeader !== false;
  const showFooter = options.showFooter !== false;
  const showBasmalah = Boolean(options.showBasmalah);
  const background: ShareCardBackground = options.background ?? 'none';
  const bgDimOpacity = options.bgDimOpacity ?? 0.42;

  const hasScenicBg =
    background !== 'none' && (background !== 'custom' || Boolean(options.customBgImage));

  // When a scenic or custom photo background is active, force luminous high-contrast calligraphy palette
  const baseColors = PALETTES[options.palette];
  const colors = hasScenicBg
    ? {
        bg: baseColors.bg,
        bg2: baseColors.bg2,
        border: '#E5C687',
        ornament: '#F2D694',
        text: '#FAF7F0',
        meta: '#DCE5E1',
      }
    : baseColors;

  const paddingX = Math.round((format === 'story' ? 104 : 110) * s);
  const maxTextWidth = width - paddingX * 2;

  // 1. Background Layer
  if (hasScenicBg) {
    drawProceduralBackground(
      ctx,
      width,
      height,
      background,
      options.customBgImage,
      bgDimOpacity,
      anim?.timeSec ?? 0
    );
  } else {
    if (colors.bg2) {
      const grad = ctx.createLinearGradient(0, 0, width, height);
      grad.addColorStop(0, colors.bg);
      grad.addColorStop(1, colors.bg2);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = colors.bg;
    }
    ctx.fillRect(0, 0, width, height);

    const radial = ctx.createRadialGradient(
      width / 2,
      height * 0.45,
      60 * s,
      width / 2,
      height * 0.45,
      width * 0.65
    );
    radial.addColorStop(0, `${colors.ornament}18`);
    radial.addColorStop(1, 'transparent');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, width, height);
  }

  // 2. Frame Template Architecture
  if (template === 'geometric') {
    drawGeometricLattice(ctx, width, height, colors.ornament, 0.08, s);
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 2.5 * s;
    ctx.strokeRect(48 * s, 48 * s, width - 96 * s, height - 96 * s);
    ctx.save();
    ctx.globalAlpha = 0.4;
    ctx.lineWidth = 1.2 * s;
    ctx.strokeRect(64 * s, 64 * s, width - 128 * s, height - 128 * s);
    ctx.restore();
  } else if (template === 'mihrab') {
    ctx.save();
    ctx.strokeStyle = colors.border;
    ctx.globalAlpha = 0.52;
    ctx.lineWidth = 4 * s;
    ctx.beginPath();
    ctx.moveTo(82 * s, height - 82 * s);
    ctx.lineTo(82 * s, 255 * s);
    ctx.quadraticCurveTo(82 * s, 86 * s, width / 2, 70 * s);
    ctx.quadraticCurveTo(width - 82 * s, 86 * s, width - 82 * s, 255 * s);
    ctx.lineTo(width - 82 * s, height - 82 * s);
    ctx.closePath();
    ctx.stroke();

    ctx.globalAlpha = 0.22;
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(102 * s, height - 102 * s);
    ctx.lineTo(102 * s, 265 * s);
    ctx.quadraticCurveTo(102 * s, 110 * s, width / 2, 94 * s);
    ctx.quadraticCurveTo(width - 102 * s, 110 * s, width - 102 * s, 265 * s);
    ctx.lineTo(width - 102 * s, height - 102 * s);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  } else if (template === 'ornate') {
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 3 * s;
    ctx.strokeRect(44 * s, 44 * s, width - 88 * s, height - 88 * s);

    ctx.lineWidth = 1.2 * s;
    ctx.strokeRect(58 * s, 58 * s, width - 116 * s, height - 116 * s);

    const corners = [
      [44 * s, 44 * s],
      [width - 44 * s, 44 * s],
      [44 * s, height - 44 * s],
      [width - 44 * s, height - 44 * s],
    ];
    ctx.fillStyle = colors.ornament;
    for (const [cx, cy] of corners) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.PI / 4);
      ctx.fillRect(-9 * s, -9 * s, 18 * s, 18 * s);
      ctx.restore();
    }
  } else {
    ctx.save();
    ctx.strokeStyle = colors.border;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 1.5 * s;
    ctx.strokeRect(56 * s, 56 * s, width - 112 * s, height - 112 * s);
    ctx.restore();
  }

  // 3. Header
  const headerHeight = Math.round(
    (showHeader ? (format === 'story' ? 310 : 215) : format === 'story' ? 140 : 100) * s
  );
  const footerHeight = Math.round(
    (showFooter ? (format === 'story' ? 310 : 205) : format === 'story' ? 150 : 110) * s
  );

  if (showHeader) {
    const emblemY = (format === 'story' ? 175 : 108) * s;
    drawIslamicOrnamentHeader(ctx, width / 2, emblemY, colors.ornament, s);

    const titleY = (format === 'story' ? 248 : 168) * s;
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.ornament;
    ctx.font = `700 ${Math.round(34 * s)}px "IBM Plex Sans Arabic", sans-serif`;
    ctx.fillText(options.title, width / 2, titleY);

    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.moveTo(width / 2 - 160 * s, titleY + 28 * s);
    ctx.lineTo(width / 2 + 160 * s, titleY + 28 * s);
    ctx.stroke();

    if (anim?.slideBadge) {
      ctx.fillStyle = colors.meta;
      ctx.font = `600 ${Math.round(22 * s)}px "IBM Plex Sans Arabic", sans-serif`;
      ctx.fillText(anim.slideBadge, width / 2, titleY + 64 * s);
    }
  }

  // 4. Typography Layout & Auto-fit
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

  let fontSize = Math.max(20, Math.round(baseFontSize * scaleFactor * s));
  let lineHeight = Math.round(fontSize * 2.02);

  ctx.direction = 'rtl';
  ctx.font = `400 ${fontSize}px "Amiri Quran", serif`;
  let lines = wrapRtlLines(ctx, options.bodyText, maxTextWidth);

  const basmalahSpace = showBasmalah ? Math.round(fontSize * 1.9) : 0;
  const availableBody = height - headerHeight - footerHeight;

  while (basmalahSpace + lines.length * lineHeight > availableBody && fontSize > Math.round(22 * s)) {
    fontSize -= Math.max(1, Math.round(2 * s));
    lineHeight = Math.round(fontSize * 1.95);
    ctx.font = `400 ${fontSize}px "Amiri Quran", serif`;
    lines = wrapRtlLines(ctx, options.bodyText, maxTextWidth);
  }

  const textBlockHeight = basmalahSpace + lines.length * lineHeight;
  let cursorY =
    headerHeight +
    Math.max(lineHeight * 0.72, (availableBody - textBlockHeight) / 2 + lineHeight * 0.68);

  // Smooth fade-in + subtle upward glide for Video slides
  const fadeAlpha = anim ? Math.min(1, anim.slideProgress * 3.5) : 1;
  const glideOffsetY = anim ? (1 - fadeAlpha) * 18 * s : 0;

  ctx.save();
  ctx.globalAlpha = fadeAlpha;
  if (hasScenicBg) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
    ctx.shadowBlur = 5 * s;
    ctx.shadowOffsetY = 2 * s;
  }

  if (showBasmalah) {
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.ornament;
    ctx.font = `400 ${Math.max(Math.round(22 * s), fontSize - Math.round(4 * s))}px "Amiri Quran", serif`;
    ctx.fillText('بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', width / 2, cursorY + glideOffsetY);
    cursorY += basmalahSpace;
  }

  ctx.direction = 'rtl';
  ctx.textAlign = textAlign;
  ctx.fillStyle = colors.text;
  ctx.font = `400 ${fontSize}px "Amiri Quran", serif`;
  const textX = textAlign === 'right' ? width - paddingX : width / 2;

  lines.forEach((line, i) => {
    ctx.fillText(line, textX, cursorY + glideOffsetY + i * lineHeight);
  });
  ctx.restore();

  // 5. Video Live Audio Waveform & Reciter Badge
  if (anim) {
    const waveY = height - (format === 'story' ? 235 : 155) * s;
    const barCount = 21;
    const barGap = 11 * s;
    const barWidth = 5 * s;
    const totalWaveW = barCount * barWidth + (barCount - 1) * barGap;
    const startWaveX = (width - totalWaveW) / 2;

    ctx.save();
    ctx.fillStyle = colors.ornament;
    for (let i = 0; i < barCount; i += 1) {
      const distCenter = 1 - Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
      const waveOsc = 0.5 + 0.5 * Math.sin(anim.timeSec * 7 + i * 0.75);
      const energy = Math.max(0.14, anim.audioLevel * 1.15);
      const barH = (10 + distCenter * (12 + 44 * energy * waveOsc)) * s;
      const bx = startWaveX + i * (barWidth + barGap);
      ctx.globalAlpha = 0.55 + distCenter * 0.45;
      ctx.beginPath();
      ctx.roundRect(bx, waveY - barH / 2, barWidth, barH, barWidth / 2);
      ctx.fill();
    }
    ctx.restore();

    if (anim.reciterName) {
      ctx.textAlign = 'center';
      ctx.fillStyle = colors.ornament;
      ctx.font = `600 ${Math.round(24 * s)}px "IBM Plex Sans Arabic", sans-serif`;
      ctx.fillText(anim.reciterName, width / 2, waveY + 52 * s);
    }
  } else if (options.sourceText && showFooter) {
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.ornament;
    ctx.font = `600 ${Math.round(24 * s)}px "IBM Plex Sans Arabic", sans-serif`;
    ctx.fillText(options.sourceText, width / 2, height - (format === 'story' ? 176 : 124) * s);
  }

  // 6. Footer Brand & Domain
  if (showFooter) {
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.meta;
    ctx.font = `500 ${Math.round(24 * s)}px "IBM Plex Sans Arabic", sans-serif`;
    const footerLabel = options.footerLabel ?? 'رووح · rooh.samirb.com';
    ctx.fillText(footerLabel, width / 2, height - (format === 'story' ? 112 : 76) * s);
  }

  // 7. Optional Compact QR Code Watermark Badge (Default: OFF)
  if (options.qrWatermark) {
    const wm = options.qrWatermark;
    const qrSize = Math.round(88 * s);
    const pad = Math.round(10 * s);
    const badgeW = qrSize + pad * 2;
    const badgeH = qrSize + Math.round(42 * s);
    const marginX = Math.round(74 * s);
    const marginY = Math.round((format === 'story' ? 164 : 112) * s);
    const bx = width - marginX - badgeW;
    const by = height - marginY - badgeH;

    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = Math.max(1.5, 2 * s);
    ctx.beginPath();
    ctx.roundRect(bx, by, badgeW, badgeH, 16 * s);
    ctx.fill();
    ctx.stroke();

    ctx.drawImage(wm.qrImage, bx + pad, by + pad, qrSize, qrSize);

    ctx.fillStyle = '#0B2A21';
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.round(17 * s)}px "IBM Plex Sans Arabic", sans-serif`;
    ctx.fillText(wm.appName, bx + badgeW / 2, by + pad + qrSize + Math.round(20 * s));
    ctx.restore();
  }
}

/**
 * Draws a serene 2-second closing outro card for videos (App Name + dynamic QR Code + Domain).
 */
export function drawOutroSceneFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: RenderIslamicCardOptions,
  brand: ShareBrandWatermark,
  locale: 'ar' | 'en',
  progress: number
): void {
  const s = width / 1080;
  const baseColors = PALETTES[options.palette];
  const hasScenicBg =
    (options.background ?? 'none') !== 'none' &&
    (options.background !== 'custom' || Boolean(options.customBgImage));
  const colors = hasScenicBg
    ? {
        bg: baseColors.bg,
        bg2: baseColors.bg2,
        border: '#E5C687',
        ornament: '#F2D694',
        text: '#FAF7F0',
        meta: '#DCE5E1',
      }
    : baseColors;

  if (hasScenicBg && options.background) {
    drawProceduralBackground(
      ctx,
      width,
      height,
      options.background,
      options.customBgImage,
      Math.max(0.55, options.bgDimOpacity ?? 0.55),
      progress * 2
    );
  } else if (colors.bg2) {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, colors.bg);
    grad.addColorStop(1, colors.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, width, height);
  }

  // Classic double frame
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 3 * s;
  ctx.strokeRect(48 * s, 48 * s, width - 96 * s, height - 96 * s);
  ctx.lineWidth = 1.2 * s;
  ctx.strokeRect(62 * s, 62 * s, width - 124 * s, height - 124 * s);

  const alpha = Math.min(1, progress * 3.2);
  ctx.save();
  ctx.globalAlpha = alpha;
  const cx = width / 2;
  const cy = height / 2;

  drawIslamicOrnamentHeader(ctx, cx, cy - 235 * s, colors.ornament, s * 1.15);

  ctx.textAlign = 'center';
  ctx.fillStyle = colors.text;
  ctx.font = `700 ${Math.round(58 * s)}px "IBM Plex Sans Arabic", sans-serif`;
  ctx.fillText(brand.appName, cx, cy - 145 * s);

  // Scannable QR Card
  const qrSize = Math.round(256 * s);
  const qrPad = Math.round(20 * s);
  const cardSize = qrSize + qrPad * 2;
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 3 * s;
  ctx.beginPath();
  ctx.roundRect(cx - cardSize / 2, cy - 102 * s, cardSize, cardSize, 28 * s);
  ctx.fill();
  ctx.stroke();

  ctx.drawImage(brand.qrImage, cx - qrSize / 2, cy - 102 * s + qrPad, qrSize, qrSize);

  ctx.fillStyle = colors.ornament;
  ctx.font = `700 ${Math.round(30 * s)}px "IBM Plex Sans Arabic", sans-serif`;
  ctx.fillText(brand.domain, cx, cy + cardSize - 56 * s);

  ctx.fillStyle = colors.meta;
  ctx.font = `500 ${Math.round(24 * s)}px "IBM Plex Sans Arabic", sans-serif`;
  ctx.fillText(
    locale === 'ar'
      ? 'امسح الرمز لفتح التطبيق ومشاركته كصدقة جارية'
      : 'Scan QR to open & share the app',
    cx,
    cy + cardSize - 10 * s
  );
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
  // High-DPI QHD base width (1440px) so Arabic diacritics stay razor-sharp after social compression
  const width = 1440;
  const s = width / 1080;
  const targetHeight =
    format === 'story' ? 2560 : format === 'portrait' ? 1800 : 1440;

  // Measure if ultra-long multi-ayah static image needs extra vertical room
  const tempCanvas = document.createElement('canvas');
  const tempCtx = tempCanvas.getContext('2d');
  if (!tempCtx) throw new Error('Canvas 2D context unavailable');
  tempCtx.direction = 'rtl';
  tempCtx.font = `400 ${Math.round(28 * s)}px "Amiri Quran", serif`;
  const paddingX = Math.round((format === 'story' ? 104 : 110) * s);
  const minLines = wrapRtlLines(tempCtx, options.bodyText, width - paddingX * 2);
  const neededHeight = Math.round((560 + minLines.length * 56) * s);
  const height = Math.max(targetHeight, neededHeight);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  drawIslamicCardFrame(ctx, width, height, options);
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
