#!/usr/bin/env node
/**
 * Scalable SEO Sitemap & Robots Generator for Rouh (رووح)
 * Usage:
 *   SITE_URL=https://your-domain.com node scripts/generate-seo-assets.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_ORIGIN =
  process.env.SITE_URL ||
  process.env.APP_URL ||
  'https://ais-pre-pr42kedlo5ogbp56yffb66-828495824118.europe-west2.run.app';

const origin = DEFAULT_ORIGIN.replace(/\/+$/, '');
const today = new Date().toISOString().slice(0, 10);

const coreRoutes = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/quran', changefreq: 'weekly', priority: '0.95' },
  { path: '/adhkar', changefreq: 'weekly', priority: '0.9' },
  { path: '/prayer', changefreq: 'daily', priority: '0.9' },
  { path: '/qibla', changefreq: 'monthly', priority: '0.85' },
  { path: '/tasbih', changefreq: 'monthly', priority: '0.85' },
];

const surahRoutes = Array.from({ length: 114 }, (_, idx) => ({
  path: `/quran/surah/${idx + 1}`,
  changefreq: 'monthly',
  priority: idx === 0 || idx === 1 || idx === 17 || idx === 35 || idx === 66 ? '0.85' : '0.75',
}));

const allRoutes = [...coreRoutes, ...surahRoutes];

function renderUrlEntry({ path: routePath, changefreq, priority }) {
  const loc = `${origin}${routePath}`;
  return [
    '  <url>',
    `    <loc>${loc}</loc>`,
    `    <lastmod>${today}</lastmod>`,
    `    <changefreq>${changefreq}</changefreq>`,
    `    <priority>${priority}</priority>`,
    `    <xhtml:link rel="alternate" hreflang="ar" href="${loc}?lang=ar" />`,
    `    <xhtml:link rel="alternate" hreflang="en" href="${loc}?lang=en" />`,
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${loc}" />`,
    '  </url>',
  ].join('\n');
}

const sitemapXml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
  '        xmlns:xhtml="http://www.w3.org/1999/xhtml">',
  ...allRoutes.map(renderUrlEntry),
  '</urlset>',
  '',
].join('\n');

const publicDir = path.resolve(process.cwd(), 'public');
fs.writeFileSync(path.join(publicDir, 'sitemap.xml'), sitemapXml, 'utf8');

const robotsTxt = [
  '# Rouh (رووح) — Holy Quran, Adhkar & Prayer Times PWA',
  '# Search Engine Crawler Directives',
  '',
  'User-agent: *',
  'Allow: /',
  'Disallow: /settings',
  '',
  '# XML Sitemap (Core Routes + 114 Surahs + Multilingual Alternates)',
  `Sitemap: ${origin}/sitemap.xml`,
  '',
].join('\n');

fs.writeFileSync(path.join(publicDir, 'robots.txt'), robotsTxt, 'utf8');

console.log(`Generated sitemap.xml (${allRoutes.length} URLs) and robots.txt for ${origin}`);
