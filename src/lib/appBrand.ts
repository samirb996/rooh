import QRCode from 'qrcode';

export interface DynamicAppBrand {
  url: string;
  domain: string;
}

const qrImageCache = new Map<string, HTMLImageElement>();

/**
 * Automatically resolves the current app's public URL and display domain.
 * Priority:
 * 1. `import.meta.env.VITE_SITE_URL` (optional explicit build-time override for forks)
 * 2. `window.location.origin` (automatic for every self-hosted deployment / custom domain)
 * 3. Fallback `https://rooh.samirb.com` (SSR / Node tests only)
 */
export function resolveDynamicAppBrand(): DynamicAppBrand {
  let rawUrl = '';

  const envUrl =
    typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_SITE_URL;
  if (typeof envUrl === 'string' && envUrl.trim()) {
    rawUrl = envUrl.trim();
  } else if (typeof window !== 'undefined' && window.location?.origin) {
    const origin = window.location.origin;
    if (/^https?:\/\//i.test(origin)) {
      rawUrl = origin;
    }
  }

  if (!rawUrl) {
    rawUrl = 'https://rooh.samirb.com';
  }

  const normalizedUrl = rawUrl.replace(/\/+$/, '');
  let domain = normalizedUrl.replace(/^https?:\/\//i, '').replace(/\/.*$/, '');
  try {
    domain = new URL(normalizedUrl).host || domain;
  } catch {
    // Keep regex-stripped domain fallback
  }

  return {
    url: normalizedUrl,
    domain,
  };
}

/**
 * Generates and caches a crisp scannable QR Code HTMLImageElement for the given URL.
 * Zero network cost — generated 100% locally in the browser.
 */
export async function loadDynamicQrImage(url: string): Promise<HTMLImageElement> {
  const cached = qrImageCache.get(url);
  if (cached && cached.complete && cached.naturalWidth > 0) {
    return cached;
  }

  const dataUrl = await QRCode.toDataURL(url, {
    width: 512,
    margin: 1,
    color: {
      dark: '#0B2A21',
      light: '#FFFFFF',
    },
    errorCorrectionLevel: 'M',
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('QR_IMAGE_LOAD_FAILED'));
    el.src = dataUrl;
  });

  qrImageCache.set(url, img);
  return img;
}
