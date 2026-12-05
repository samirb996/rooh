import { useEffect } from 'react';
import type { LocaleCode } from '../i18n/types';
import {
  resolveRouteSeoMetadata,
  SEO_OG_IMAGE_HEIGHT,
  SEO_OG_IMAGE_WIDTH,
  type SeoDynamicContext,
  type SeoSectionKey,
} from '../lib/seoEngine';

function upsertMeta(attrName: 'name' | 'property', attrValue: string, content: string): void {
  if (typeof document === 'undefined') return;
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(
  rel: string,
  href: string,
  extraAttrs: Record<string, string> = {},
  selectorKey?: string
): void {
  if (typeof document === 'undefined') return;
  const selector = selectorKey
    ? `link[rel="${rel}"][${selectorKey}]`
    : `link[rel="${rel}"]`;
  let el = document.head.querySelector<HTMLLinkElement>(selector);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
  for (const [k, v] of Object.entries(extraAttrs)) {
    el.setAttribute(k, v);
  }
}

function upsertJsonLd(payload: Record<string, unknown>): void {
  if (typeof document === 'undefined') return;
  let script = document.getElementById('rouh-seo-jsonld') as HTMLScriptElement | null;
  if (!script) {
    script = document.createElement('script');
    script.id = 'rouh-seo-jsonld';
    script.type = 'application/ld+json';
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(payload);
}

/**
 * Synchronizes document head metadata (Title, Description, Keywords, Robots, Canonical,
 * Hreflang alternates, OpenGraph, Twitter Cards, and dynamic Schema.org JSON-LD @graph)
 * whenever the active route, Surah/Page, city, or language changes.
 */
export function useSeoManager(
  section: SeoSectionKey,
  locale: LocaleCode,
  context: SeoDynamicContext = {}
): void {
  const { surahNumber, surahNameAr, surahNameEn, mushafPage, cityName } = context;

  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const meta = resolveRouteSeoMetadata(section, locale, window.location.origin, {
      surahNumber,
      surahNameAr,
      surahNameEn,
      mushafPage,
      cityName,
    });

    document.title = meta.title;

    upsertMeta('name', 'description', meta.description);
    upsertMeta('name', 'keywords', meta.keywords);
    upsertMeta('name', 'robots', meta.robots);
    upsertMeta('name', 'application-name', meta.ogSiteName);

    // OpenGraph tags
    upsertMeta('property', 'og:type', meta.ogType);
    upsertMeta('property', 'og:site_name', meta.ogSiteName);
    upsertMeta('property', 'og:title', meta.title);
    upsertMeta('property', 'og:description', meta.description);
    upsertMeta('property', 'og:url', meta.canonicalUrl);
    upsertMeta('property', 'og:locale', meta.ogLocale);
    upsertMeta('property', 'og:locale:alternate', meta.ogAlternateLocale);
    upsertMeta('property', 'og:image', meta.ogImageUrl);
    upsertMeta('property', 'og:image:width', String(SEO_OG_IMAGE_WIDTH));
    upsertMeta('property', 'og:image:height', String(SEO_OG_IMAGE_HEIGHT));
    upsertMeta('property', 'og:image:alt', meta.ogImageAlt);

    // Twitter / X Card tags
    upsertMeta('name', 'twitter:card', meta.twitterCard);
    upsertMeta('name', 'twitter:title', meta.title);
    upsertMeta('name', 'twitter:description', meta.description);
    upsertMeta('name', 'twitter:image', meta.ogImageUrl);
    upsertMeta('name', 'twitter:image:alt', meta.ogImageAlt);

    // Canonical & Multilingual Hreflang links
    upsertLink('canonical', meta.canonicalUrl);
    for (const alt of meta.alternates) {
      upsertLink('alternate', alt.href, { hreflang: alt.hreflang }, `hreflang="${alt.hreflang}"`);
    }

    // Dynamic Schema.org JSON-LD @graph
    upsertJsonLd(meta.jsonLd);
  }, [section, locale, surahNumber, surahNameAr, surahNameEn, mushafPage, cityName]);
}
