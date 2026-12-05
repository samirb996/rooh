# هيكلة المشروع — Project Structure Guide

هذا الدليل يوضح وظيفة كل مجلد وملف في المشروع وما الذي يُرفع إلى GitHub:

## 1. المجلدات الرئيسية
- **`src/`** — الكود المصدري للتطبيق (React + TypeScript): الشاشات، المحركات البرمجية، الإشعارات، والترجمة. **(يُرفع لـ GitHub)**
- **`public/`** — الملفات الثابتة: بيانات المصحف والأذكار (`data/`)، ملفات الأذان (`audio/`)، الأيقونات، وملفات السيو (`robots.txt`, `sitemap.xml`). **(يُرفع لـ GitHub)**
- **`docs/`** — الوثائق والمواصفات المعمارية (`SPEC.md`, `STRUCTURE.md`). **(يُرفع لـ GitHub)**
- **`scripts/`** — سكربتات المساعدة: توليد السيو (`generate-seo-assets.mjs`) ومزامنة مجلد GitHub (`sync-github.mjs`). **(يُرفع لـ GitHub)**
- **`archive/`** — ملفات قديمة أو أرشيفية محلية غير مطلوبة للنشر. **(مستبعد في `.gitignore` — لا يُرفع)**
- **`node_modules/` و`dist/`** — مجلدات التثبيت والبناء المحلية. **(مستبعدة في `.gitignore` — لا تُرفع)**

## 2. ملفات الجذر الإلزامية (يجب أن تبقى في الجذر لعمل GitHub وVite وCloudflare)
- **`README.md`** — واجهة المستودع الرئيسية على GitHub.
- **`LICENSE`** — رخصة MIT لإعادة الاستخدام المفتوح المصدر (يتعرف عليها GitHub تلقائياً).
- **`index.html`** — نقطة الدخول لتطبيق Vite.
- **`package.json` و`bun.lock`** — تعريف المشروع والمكتبات.
- **`vite.config.ts` و`tsconfig.json`** — إعدادات البناء وTypeScript وPWA.
- **`wrangler.jsonc`** — إعدادات النشر الثابت على Cloudflare Workers.
- **`.gitignore`** — قائمة الاستبعاد التلقائي لـ Git.

## 3. مجلد الرفع الجاهز (`github-release/`)
لإنشاء أو تحديث مجلد داخل جذر المشروع يحتوي **فقط** على الملفات المخصصة للرفع إلى GitHub (بدون `node_modules` أو `dist` أو `archive`):
```bash
npm run github:sync
```
سيتم تحديث المجلد `./github-release` داخل جذر المشروع تلقائياً ليصبح كل ما بداخله جاهزاً للرفع إلى GitHub.
