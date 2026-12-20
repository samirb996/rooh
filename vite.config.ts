import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: false,
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'notification-badge.png',
          'og-image.png',
          'robots.txt',
          'sitemap.xml',
        ],
        manifest: {
          id: '/',
          name: 'رووح — القرآن الكريم والأذكار ومواقيت الصلاة',
          short_name: 'رووح',
          description:
            'رفيقك الهادئ بدون إعلانات للقرآن الكريم بالرسم العثماني، أذكار الصباح والمساء، المسبحة التفاعلية، مواقيت الصلاة والأذان، وبوصلة القبلة بلا إنترنت.',
          dir: 'rtl',
          lang: 'ar',
          categories: ['lifestyle', 'books', 'education'],
          theme_color: '#FAF6EE',
          background_color: '#FAF6EE',
          display: 'standalone',
          display_override: ['fullscreen', 'standalone'],
          orientation: 'any',
          start_url: '/',
          scope: '/',
          shortcuts: [
            {
              name: 'المصحف الشريف',
              short_name: 'المصحف',
              url: '/quran',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'أذكار الصباح والمساء',
              short_name: 'الأذكار',
              url: '/adhkar',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'مواقيت الصلاة',
              short_name: 'الصلاة',
              url: '/prayer',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'اتجاه القبلة',
              short_name: 'القبلة',
              url: '/qibla',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
          ],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          // Precache static assets while keeping tafsir-muyassar.json lazy on-demand (zero startup cost)
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,json}'],
          globIgnores: ['data/tafsir-muyassar.json'],
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/robots\.txt$/, /^\/sitemap\.xml$/, /^\/og-image\.png$/],
          runtimeCaching: [
            {
              urlPattern: /\/data\/(data-manifest|adhkar)\.json$/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'rouh-offline-core-v2',
                networkTimeoutSeconds: 2,
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /\/data\/(quran-uthmani|tafsir-muyassar)\.json$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'rouh-offline-core-v2',
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /\.(?:woff2|woff|ttf)$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'rouh-offline-core-v2',
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              urlPattern: /\/audio\/adhan\/.*\.mp3$/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'rouh-adhan-audio-v1',
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
          type: 'module',
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs still resolve in production builds.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    build: {
      chunkSizeWarningLimit: 900,
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
