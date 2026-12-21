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
| **Holy Quran (604 Pages)** | Full Uthmani script, instant 1-tap Ayah actions, Multi-Ayah selection (up to 20 ayahs), 3-tab index (Surahs by Juz, all 240 Hizb quarters with openings, Favorites), **on-demand offline Tafsir Al-Muyassar**, distraction-free landscape mode, 3D book page-flip, bookmarks with notes, Khatmah planner, and **21 verified verse-by-verse reciters**. |
| **Listen to Quran (247+ Reciters)** | Dedicated continuous full-Surah audio library powered directly by **MP3Quran.net** & **QuranicAudio.com** (including 4 complete Saud Al-Shuraim recordings & Makkah Taraweeh 1425–1443H), multi-Riwaya filtering (Hafs, Warsh, Qalun, Mujawwad), lock-screen `MediaSession` controls, playback speed, repeat, sleep timer, and **per-Surah offline downloads** (`CacheStorage`). |
| **Export Studio & Sharing** | Client-side high-resolution **PNG Image & HD Reciter Video (`MP4`/`WebM`)** exporter in `9:16` Story/Reels, `1:1` Square, and `4:5` Portrait — with **8 procedural offline backgrounds + custom device photo upload**, dim slider, 4 Islamic frame templates, 8 color palettes, font controls, direct social icons (WhatsApp, Telegram, X, Facebook), and **App Share modal with scannable QR Code**. |
| **Prayer, Adhan & Qibla** | Bundled offline Adhan voices (Makkah, Madinah, Al-Aqsa, Alafasy Fajr, Qatami, Takbirat), per-prayer sound/silent rules, Web/SW prayer notifications with persistent next-prayer card, Umm al-Qura dual calendar, `.ics` export, and live + solar Qibla compass. |
| **Adhkar & Tasbih** | Expanded Hisn al-Muslim collection (morning, evening, after prayer, sleep with **full interactive Surah Al-Mulk & As-Sajdah**, daily duas including Istikhara, travel, home, clothing, and **10 full Sunnah Surahs** with virtues), plus a physics-driven Misbaha bead strand. |
| **Offline PWA, Back Nav & SEO** | Pure static Cloudflare Workers Assets (zero backend cost), IndexedDB persistence with JSON backup/restore, LIFO hierarchical hardware Back navigation (Android/PWA best practice), 5 themes (`System`, `Cream`, `Emerald`, `Dark`, `AMOLED`), Arabic/English i18n, and dynamic Schema.org + sitemap generation. |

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

## Open-Source Libraries, Data, Fonts & Audio Credits

Rouh is built with gratitude on top of the following open-source libraries, datasets, typefaces, and public Islamic audio archives. All external services are accessed directly from the user's browser with zero tracking and zero intermediary backend.

> يعتمد تطبيق «رووح» على المصادر والمكتبات المفتوحة والواجهات العامة الموثوقة التالية مباشرة من جهاز المستخدم دون أي خادم وسيط أو تتبّع:

### 1. Core Frameworks & UI Libraries

| Resource | Link | Purpose |
| :--- | :--- | :--- |
| **React** | [react.dev](https://react.dev/) · [GitHub](https://github.com/facebook/react) | Component UI architecture |
| **TypeScript** | [typescriptlang.org](https://www.typescriptlang.org/) · [GitHub](https://github.com/microsoft/TypeScript) | Strict static type safety |
| **Vite** | [vite.dev](https://vite.dev/) · [GitHub](https://github.com/vitejs/vite) | Fast bundling & dev server |
| **vite-plugin-pwa & Workbox** | [vite-pwa-org.netlify.app](https://vite-pwa-org.netlify.app/) · [Workbox](https://developer.chrome.com/docs/workbox/) | Offline Service Worker precaching & runtime caching |
| **Tailwind CSS** | [tailwindcss.com](https://tailwindcss.com/) · [GitHub](https://github.com/tailwindlabs/tailwindcss) | Utility-first styling & semantic multi-theme tokens |
| **Lucide React** | [lucide.dev](https://lucide.dev/) · [GitHub](https://github.com/lucide-icons/lucide) | Open-source crisp SVG iconography |
| **Motion** | [motion.dev](https://motion.dev/) · [GitHub](https://github.com/motiondivision/motion) | Smooth compositor animations & transitions |
| **Adhan.js** (Batoul Apps) | [github.com/batoulapps/adhan-js](https://github.com/batoulapps/adhan-js) | Astronomical prayer time calculations & Qibla bearing |
| **idb** (Jake Archibald) | [github.com/jakearchibald/idb](https://github.com/jakearchibald/idb) | Lightweight Promise-based IndexedDB wrapper for offline user data |
| **node-qrcode** (`qrcode`) | [github.com/soldair/node-qrcode](https://github.com/soldair/node-qrcode) | Client-side scannable QR Code generation for sharing the app |
| **tsx** | [github.com/privatenumber/tsx](https://github.com/privatenumber/tsx) | TypeScript test execution with Node.js built-in test runner |

### 2. Typography (Self-Hosted Offline Fonts)

| Font | Link | Usage |
| :--- | :--- | :--- |
| **Amiri Quran** (Alif Type / Khaled Hosny) | [github.com/aliftype/amiri](https://github.com/aliftype/amiri) · [Fontsource](https://fontsource.org/fonts/amiri-quran) | Uthmani script rendering for the Holy Quran & share cards |
| **IBM Plex Sans Arabic** (IBM) | [github.com/IBM/plex](https://github.com/IBM/plex) · [Fontsource](https://fontsource.org/fonts/ibm-plex-sans-arabic) | Crisp Arabic & Latin UI typography |

### 3. Quranic Text, Tafsir & Adhkar Sources

| Dataset | Source / Link | License / Notes |
| :--- | :--- | :--- |
| **Quran Uthmani Script** (`public/data/quran-uthmani.json`) | [AlQuran.cloud](https://alquran.cloud/) · [King Fahd Glorious Quran Printing Complex](https://qurancomplex.gov.sa/) | Verified 114 Surahs, 6,236 Ayahs, 604 Mushaf pages, 15 Sajdas (bundled offline) |
| **Tafsir Al-Muyassar** (`public/data/tafsir-muyassar.json`) | [AlQuran.cloud](https://alquran.cloud/) · [KFGQPC](https://qurancomplex.gov.sa/) | Authentic concise Arabic Tafsir, lazy-loaded on demand & cached offline |
| **Adhkar & Supplications** (`public/data/adhkar.json`) | Compiled from *Hisn al-Muslim* (حصن المسلم) & canonical Hadith collections | Verified morning/evening/sleep/after-prayer remembrances & daily duas with sources |

### 4. Quran Audio Recitation APIs & Archives (Client-Side, Zero Server Cost)

| Provider | Link | Usage |
| :--- | :--- | :--- |
| **EveryAyah.com** | [everyayah.com](https://everyayah.com/) | Verse-by-verse CORS MP3 streaming, offline caching & video export (21 reciters & riwayat) |
| **MP3Quran.net (API v3 & CDN)** | [mp3quran.net](https://www.mp3quran.net/) · [API v3](https://mp3quran.net/api/v3/reciters?language=ar) | Continuous full-Surah audio directory (246+ reciters & multiple riwayat) with offline downloads |
| **QuranicAudio.com** | [quranicaudio.com](https://quranicaudio.com/) | Full-Surah Haramain archives (Saud Al-Shuraim rare older recitation, Sudais & Shuraim, Makkah Taraweeh 1425–1443H) |

### 5. Hosting & Native Web APIs

- **[Cloudflare Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/)** — Pure static deployment (`./dist`) with zero server-side Worker invocations.
- **Standard Browser Web APIs** — `Canvas 2D` & `captureStream` / `MediaRecorder` (client-side PNG & HD video export), `Web Audio API` (synchronized waveform), `MediaSession API` (lock-screen controls), `IndexedDB`, `CacheStorage`, `Service Worker`, `Notifications API`, `Screen Wake Lock API`, and `Web Share API`.

---

## Reporting Bugs & Feedback

Found an issue or have a suggestion? Open a structured **[Bug Report on GitHub Issues](https://github.com/samirb996/rooh/issues/new?template=bug_report.md)** (you can drag-and-drop screenshots directly into the form) — also accessible inside the app under **Settings → Open Source Project**.

---

## License

Released under the **[MIT License](./LICENSE)** — you are free to use, modify, self-host, and redistribute this project with attribution.
