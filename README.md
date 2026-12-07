<div align="center">

<img src="public/pwa-192x192.png" alt="Rouh Logo" width="92" height="92" />

# Rouh · رووح

**An offline-first, zero-ad, privacy-preserving Islamic companion PWA — built for calm daily worship.**

> تطبيق «رووح» مفتوح المصدر ومجاني بالكامل بلا إعلانات: المصحف الشريف بالرسم العثماني، أذكار حصن المسلم، المسبحة التفاعلية، مواقيت الصلاة والأذان، وبوصلة القبلة بلا إنترنت.

[![License: MIT](https://img.shields.io/badge/License-MIT-0F5C47?style=flat-square)](./LICENSE)
[![Deploy: Cloudflare Workers](https://img.shields.io/badge/Deploy-Cloudflare_Workers-F38020?style=flat-square&logo=cloudflare&logoColor=white)](./wrangler.jsonc)
[![Offline First: PWA](https://img.shields.io/badge/PWA-100%25_Offline-0B2A21?style=flat-square)](./vite.config.ts)

**[Live Preview](https://rooh.samirb.com)** · **[Architecture Spec](./docs/SPEC.md)** · **[Source Repository](https://github.com/samirb996/rooh)**

</div>

---

## Highlights

| Module | What's Inside |
| :--- | :--- |
| **Holy Quran (604 Pages)** | Full Uthmani script, 3-tab index (Surahs by Juz, all 240 Hizb quarters with openings, Favorites), **on-demand offline Tafsir Al-Muyassar** (`public/data/tafsir-muyassar.json`), distraction-free landscape mode, unified multi-reciter audio dock, bookmarks with notes, Khatmah planner, and Ayah image sharing. |
| **Prayer, Adhan & Qibla** | 6 bundled offline Adhan voices (Makkah, Madinah, Al-Aqsa, Alafasy Fajr, Qatami, Makkah Takbir), per-prayer sound/silent rules, Web/SW prayer notifications with monochrome Android status badge + persistent next-prayer shade card, Umm al-Qura dual calendar, `.ics` export, and live + solar Qibla compass. |
| **Adhkar & Tasbih** | Complete Hisn al-Muslim in a focused **1-dhikr-per-page** card flow with daily progress log, plus a physics-driven Misbaha bead strand with persistent progress, custom targets, forward/reverse counting, and full reset. |
| **Offline PWA & SEO** | Pure static Cloudflare Workers Assets (zero backend calls), IndexedDB persistence with JSON backup/restore, 5 themes (`System`, `Cream`, `Emerald`, `Dark`, `AMOLED`), Arabic/English i18n, and dynamic Schema.org + sitemap generation. |

---

## Quick Start & Usage

### Prerequisites
- **Node.js 20+** (or **Bun**)

### 1. Local Development
```bash
git clone https://github.com/samirb996/rooh.git
cd rooh
npm install --legacy-peer-deps
npm run dev
```

### 2. Production Build & SEO Generation
Before building for your own domain, generate `public/sitemap.xml` and `public/robots.txt` for your target URL:

```bash
# Linux / macOS
SITE_URL=https://your-domain.com npm run seo:generate && npm run build

# Windows PowerShell
$env:SITE_URL="https://your-domain.com"; npm run seo:generate; npm run build
```

### 3. Deploy to Cloudflare Workers (Static Assets)
This project is preconfigured in [`wrangler.jsonc`](./wrangler.jsonc) as pure static assets (`./dist` with SPA fallback — zero Worker invocations):

- **Option A — Git Integration (Recommended):** Connect this repository to Cloudflare Workers & Pages, set the build command to `npm run seo:generate && npm run build` (with `SITE_URL` env var), and deploy `dist`.
- **Option B — Direct CLI:**
  ```bash
  npx wrangler deploy
  ```

### 4. Verify Integrity & Tests
```bash
npm run typecheck
npx tsx --test src/lib/core.test.ts
```

---

## Project Structure

```text
├── docs/                # Architecture & technical specification (SPEC.md)
├── public/              # Static assets: Quran & Adhkar JSON, Adhan MP3s, icons, SEO files
├── scripts/             # Build helpers (data prep & scalable SEO sitemap generator)
├── src/
│   ├── components/      # Modular screens (quran, adhkar, tasbih, prayer, home, settings)
│   ├── db/              # IndexedDB persistence & JSON backup validator
│   ├── hooks/           # App settings, PWA install, Wake Lock, SEO, Prayer notifications
│   ├── i18n/            # Extensible Arabic & English localization bundles
│   └── lib/             # Pure engines (prayer, Qibla, Hijri, Tasbih physics, SEO, audio)
├── index.html           # Vite entry HTML with OpenGraph & JSON-LD metadata
├── vite.config.ts       # Vite + Workbox PWA precache & runtime caching config
├── wrangler.jsonc       # Cloudflare Workers static assets configuration
└── LICENSE              # MIT License
```

---

## External Libraries & Credits

Rouh is built with gratitude on top of these open-source libraries and resources:

- **[React](https://react.dev/)** & **[TypeScript](https://www.typescriptlang.org/)** — UI rendering and strict type safety
- **[Vite](https://vite.dev/)** & **[vite-plugin-pwa](https://vite-pwa-org.netlify.app/)** (Workbox) — Bundling and offline Service Worker precaching
- **[Tailwind CSS](https://tailwindcss.com/)** — Utility-first styling and multi-theme CSS variables
- **[Adhan.js](https://github.com/batoulapps/adhan-js)** by Batoul Apps — Astronomical prayer time and Qibla calculations
- **[idb](https://github.com/jakearchibald/idb)** by Jake Archibald — Lightweight IndexedDB wrapper for offline user data
- **[Lucide React](https://lucide.dev/)** — Crisp open-source SVG iconography
- **[Motion](https://motion.dev/)** — Smooth UI transitions
- **[Fontsource (`@fontsource/amiri-quran`, `@fontsource/ibm-plex-sans-arabic`)](https://fontsource.org/)** — Self-hosted offline Arabic & Quranic typography
- **Tafsir Al-Muyassar (`public/data/tafsir-muyassar.json`)** — Authentic concise Arabic Tafsir (King Fahd Glorious Quran Printing Complex, exported statically via [AlQuran.cloud](https://alquran.cloud/)) lazy-loaded on demand and cached offline via Workbox `CacheFirst` (zero server/AI cost)

---

## Reporting Bugs & Feedback

Found an issue or have a suggestion? Open a structured **[Bug Report on GitHub Issues](https://github.com/samirb996/rooh/issues/new?template=bug_report.md)** (you can drag-and-drop screenshots directly into the form) — also accessible inside the app under **Settings → Open Source Project**.

---

## License

Released under the **[MIT License](./LICENSE)** — you are free to use, modify, self-host, and redistribute this project with attribution.
