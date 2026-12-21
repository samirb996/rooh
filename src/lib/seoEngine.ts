import type { MainTab } from '../types/domain';
import type { LocaleCode } from '../i18n/types';

export type SeoSectionKey =
  | 'home'
  | 'quran'
  | 'quran_page'
  | 'quran_surah'
  | 'quran_favorites'
  | 'listen'
  | 'adhkar'
  | 'tasbih'
  | 'prayer'
  | 'qibla'
  | 'settings';

export interface ParsedAppRoute {
  tab: MainTab;
  section: SeoSectionKey;
  quranPage?: number;
  quranSurah?: number;
  prayerView?: 'schedule' | 'qibla';
  quranIntent?: 'hub' | 'reader' | 'favorites' | 'khatmah' | null;
}

export interface SeoDynamicContext {
  surahNumber?: number;
  surahNameAr?: string;
  surahNameEn?: string;
  mushafPage?: number;
  cityName?: string;
}

export interface HreflangAlternate {
  hreflang: 'ar' | 'en' | 'x-default';
  href: string;
}

export interface ResolvedSeoMetadata {
  title: string;
  description: string;
  keywords: string;
  canonicalPath: string;
  canonicalUrl: string;
  ogType: 'website' | 'article';
  ogSiteName: string;
  ogLocale: string;
  ogAlternateLocale: string;
  ogImageUrl: string;
  ogImageAlt: string;
  twitterCard: 'summary_large_image';
  robots: string;
  alternates: HreflangAlternate[];
  jsonLd: Record<string, unknown>;
}

export const SEO_OG_IMAGE_PATH = '/og-image.png';
export const SEO_OG_IMAGE_WIDTH = 1200;
export const SEO_OG_IMAGE_HEIGHT = 630;

/**
 * Pure URL parser: converts clean semantic SPA paths into strongly-typed route state
 * so shared links, browser history, and search engine crawlers resolve directly to the target screen.
 */
export function parseSeoRoute(pathname: string, search = ''): ParsedAppRoute {
  const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search || '');

  // Support legacy query deep links (?tab=quran&page=45) as graceful upgrades
  const qTab = params.get('tab');
  if (cleanPath === '/' && qTab) {
    if (qTab === 'quran') {
      const p = Number(params.get('page'));
      if (Number.isInteger(p) && p >= 1 && p <= 604) {
        return { tab: 'quran', section: 'quran_page', quranPage: p, quranIntent: 'reader' };
      }
      return { tab: 'quran', section: 'quran', quranIntent: 'hub' };
    }
    if (qTab === 'listen') return { tab: 'listen', section: 'listen' };
    if (qTab === 'adhkar') return { tab: 'adhkar', section: 'adhkar' };
    if (qTab === 'tasbih') return { tab: 'tasbih', section: 'tasbih' };
    if (qTab === 'prayer') return { tab: 'prayer', section: 'prayer', prayerView: 'schedule' };
    if (qTab === 'qibla') return { tab: 'prayer', section: 'qibla', prayerView: 'qibla' };
    if (qTab === 'settings') return { tab: 'settings', section: 'settings' };
  }

  const surahMatch = cleanPath.match(/^\/quran\/surah\/(\d{1,3})$/i);
  if (surahMatch) {
    const s = Number(surahMatch[1]);
    if (s >= 1 && s <= 114) {
      return { tab: 'quran', section: 'quran_surah', quranSurah: s, quranIntent: 'reader' };
    }
  }

  const pageMatch = cleanPath.match(/^\/quran\/page\/(\d{1,3})$/i);
  if (pageMatch) {
    const p = Number(pageMatch[1]);
    if (p >= 1 && p <= 604) {
      return { tab: 'quran', section: 'quran_page', quranPage: p, quranIntent: 'reader' };
    }
  }

  if (cleanPath === '/quran/favorites') {
    return { tab: 'quran', section: 'quran_favorites', quranIntent: 'favorites' };
  }
  if (cleanPath === '/quran') {
    return { tab: 'quran', section: 'quran', quranIntent: 'hub' };
  }
  if (cleanPath === '/listen') {
    return { tab: 'listen', section: 'listen' };
  }
  if (cleanPath === '/adhkar') {
    return { tab: 'adhkar', section: 'adhkar' };
  }
  if (cleanPath === '/tasbih') {
    return { tab: 'tasbih', section: 'tasbih' };
  }
  if (cleanPath === '/qibla') {
    return { tab: 'prayer', section: 'qibla', prayerView: 'qibla' };
  }
  if (cleanPath === '/prayer') {
    return { tab: 'prayer', section: 'prayer', prayerView: 'schedule' };
  }
  if (cleanPath === '/settings') {
    return { tab: 'settings', section: 'settings' };
  }

  return { tab: 'home', section: 'home' };
}

/**
 * Pure canonical path serializer matching parseSeoRoute symmetrically.
 */
export function buildSeoPath(route: {
  tab: MainTab;
  prayerView?: 'schedule' | 'qibla';
  quranMode?: 'hub' | 'reader';
  quranHubTab?: 'surahs' | 'juz' | 'bookmarks';
  quranPage?: number;
  quranSurah?: number;
}): string {
  if (route.tab === 'home') return '/';
  if (route.tab === 'listen') return '/listen';
  if (route.tab === 'adhkar') return '/adhkar';
  if (route.tab === 'tasbih') return '/tasbih';
  if (route.tab === 'settings') return '/settings';
  if (route.tab === 'prayer') {
    return route.prayerView === 'qibla' ? '/qibla' : '/prayer';
  }
  if (route.tab === 'quran') {
    if (route.quranMode === 'reader') {
      if (route.quranPage && route.quranPage >= 1 && route.quranPage <= 604) {
        return `/quran/page/${Math.floor(route.quranPage)}`;
      }
      if (route.quranSurah && route.quranSurah >= 1 && route.quranSurah <= 114) {
        return `/quran/surah/${Math.floor(route.quranSurah)}`;
      }
    }
    if (route.quranHubTab === 'bookmarks') {
      return '/quran/favorites';
    }
    return '/quran';
  }
  return '/';
}

function normalizeOrigin(origin: string): string {
  const cleaned = (origin || 'https://rouh.app').trim().replace(/\/+$/, '');
  return cleaned.startsWith('http://') || cleaned.startsWith('https://')
    ? cleaned
    : 'https://rouh.app';
}

function clampSeoText(text: string, maxLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trim()}…`;
}

/**
 * Resolves full per-route SEO metadata (Title 30-60 chars, Description 120-160 chars,
 * Canonical URL, Hreflang alternates, OpenGraph, Twitter Card, and Schema.org @graph JSON-LD).
 */
export function resolveRouteSeoMetadata(
  section: SeoSectionKey,
  locale: LocaleCode,
  rawOrigin: string,
  context: SeoDynamicContext = {}
): ResolvedSeoMetadata {
  const origin = normalizeOrigin(rawOrigin);
  const isAr = locale === 'ar';

  let canonicalPath = '/';
  let title = '';
  let description = '';
  let keywords = '';
  let ogType: 'website' | 'article' = 'website';
  let breadcrumbName = isAr ? 'الرئيسية' : 'Home';

  switch (section) {
    case 'quran':
      canonicalPath = '/quran';
      title = isAr
        ? 'المصحف الشريف كامل بالرسم العثماني | رووح'
        : 'Holy Quran Uthmani Mushaf Offline | Rouh';
      description = isAr
        ? 'تصفح فهرس السور والأجزاء وأرباع الأحزاب في المصحف الشريف بالرسم العثماني مع التلاوة الصوتية وخطة الختمة والعلامات المرجعية بدون إنترنت.'
        : 'Browse all 114 Surahs, 30 Juz, and 240 Hizb quarters in authentic Uthmani script with audio recitations, Khatmah plans, and bookmarks offline.';
      keywords = isAr
        ? 'القرآن الكريم, المصحف الشريف, الرسم العثماني, فهرس السور, الأجزاء, الأحزاب, ختمة القرآن, قراءة القرآن بدون إنترنت, رووح'
        : 'Holy Quran, Uthmani Mushaf, Offline Quran, Surah Index, Juz, Hizb, Quran Audio, Khatmah Planner, Rouh';
      breadcrumbName = isAr ? 'المصحف الشريف' : 'Holy Quran';
      break;

    case 'quran_surah': {
      const sNum = context.surahNumber ?? 1;
      const sAr = context.surahNameAr || `سورة ${sNum}`;
      const sEn = context.surahNameEn || `Surah ${sNum}`;
      canonicalPath = `/quran/surah/${sNum}`;
      ogType = 'article';
      title = isAr
        ? clampSeoText(`${sAr} — قراءة واستماع بالرسم العثماني | رووح`, 60)
        : clampSeoText(`Surah ${sEn} (${sNum}) – Read & Listen | Rouh`, 60);
      description = isAr
        ? `اقرأ ${sAr} كاملة بالرسم العثماني الواضح مع إمكانية الاستماع للتلاوة بصوت نخبة القراء، حفظ العلامات المرجعية، ومشاركة الآيات في تطبيق رووح.`
        : `Read Surah ${sEn} in authentic Uthmani Mushaf script with verse-by-verse audio recitations, bookmarks, and distraction-free full-screen mode on Rouh.`;
      keywords = isAr
        ? `${sAr}, قراءة ${sAr}, استماع ${sAr}, المصحف العثماني, القرآن الكريم, رووح`
        : `Surah ${sEn}, Read Surah ${sEn}, Quran Uthmani, Islamic App, Rouh`;
      breadcrumbName = isAr ? sAr : `Surah ${sEn}`;
      break;
    }

    case 'quran_page': {
      const page = context.mushafPage ?? 1;
      const sAr = context.surahNameAr || 'المصحف الشريف';
      const sEn = context.surahNameEn || 'Holy Quran';
      canonicalPath = `/quran/page/${page}`;
      ogType = 'article';
      title = isAr
        ? clampSeoText(`${sAr} — صفحة ${page} من المصحف | رووح`, 60)
        : clampSeoText(`Quran Page ${page} – ${sEn} Mushaf | Rouh`, 60);
      description = isAr
        ? `اقرأ الصفحة ${page} من المصحف الشريف (${sAr}) بملء الشاشة مع الرسم العثماني المتوازن، خيار القراءة بالعرض، التلاوة الصوتية، وحفظ موضع التلاوة.`
        : `Read Page ${page} of the Holy Quran (${sEn}) in balanced full-screen Uthmani script with landscape reading, audio playback, and saved bookmarks.`;
      keywords = isAr
        ? `صفحة ${page} من القرآن, ${sAr}, المصحف الشريف, قراءة القرآن, رووح`
        : `Quran Page ${page}, ${sEn}, Uthmani Mushaf, Offline Quran Reader, Rouh`;
      breadcrumbName = isAr ? `صفحة ${page}` : `Page ${page}`;
      break;
    }

    case 'quran_favorites':
      canonicalPath = '/quran/favorites';
      title = isAr
        ? 'المفضلة والعلامات المرجعية للقرآن | رووح'
        : 'Saved Quran Bookmarks & Favorites | Rouh';
      description = isAr
        ? 'ارجع بسرعة إلى آياتك المحفوظة وعلاماتك المرجعية وملاحظات التدبر مرتبة حسب الأجزاء داخل تطبيق رووح المجاني بدون إنترنت.'
        : 'Quickly return to your saved Quran verses, page bookmarks, and personal reflection notes organized by Juz inside Rouh offline PWA.';
      keywords = isAr
        ? 'مفضلة القرآن, علامات مرجعية, حفظ موضع القراءة, رووح'
        : 'Quran Bookmarks, Saved Ayahs, Reflection Notes, Rouh';
      breadcrumbName = isAr ? 'المفضلة' : 'Favorites';
      break;

    case 'listen':
      canonicalPath = '/listen';
      title = isAr
        ? 'استماع القرآن الكريم كاملاً بأصوات القراء | رووح'
        : 'Listen to Full Quran Recitations Offline | Rouh';
      description = isAr
        ? 'استمع وحمّل سور القرآن الكريم كاملة بصوت أكثر من 246 قارئاً وبمختلف الروايات (حفص، ورش، قالون، المجوّد وتلاوات الحرم المكي) مع دعم التشغيل أوفلاين.'
        : 'Stream and download continuous full Surah recitations from 246+ Quran reciters across multiple Riwayat (Hafs, Warsh, Qalun, Mujawwad, Haramain) with offline support.';
      keywords = isAr
        ? 'استماع القرآن, تلاوة القرآن, سعود الشريم, السديس, العفاسي, الحصري, mp3quran, تحميل سور القرآن, رووح'
        : 'Listen Quran, Full Surah Audio, Saud Al-Shuraim, Alafasy, Offline Quran MP3, Rouh';
      breadcrumbName = isAr ? 'استماع القرآن' : 'Listen';
      break;

    case 'adhkar':
      canonicalPath = '/adhkar';
      title = isAr
        ? 'أذكار الصباح والمساء وحصن المسلم | رووح'
        : 'Morning & Evening Adhkar – Hisn al-Muslim | Rouh';
      description = isAr
        ? 'اقرأ أذكار الصباح والمساء، أذكار بعد الصلاة، أذكار النوم، والرقية الشرعية من حصن المسلم بعداد تفاعلي دقيق وسجل إنجاز يومي بدون إنترنت.'
        : 'Read authentic Morning & Evening Adhkar, after-prayer remembrances, sleep supplications, and Ruqyah from Hisn al-Muslim with tactile counters offline.';
      keywords = isAr
        ? 'أذكار الصباح, أذكار المساء, حصن المسلم, أذكار بعد الصلاة, أذكار النوم, الرقية الشرعية, أدعية, رووح'
        : 'Morning Adhkar, Evening Adhkar, Hisn al-Muslim, Islamic Duas, Ruqyah, Offline Adhkar, Rouh';
      breadcrumbName = isAr ? 'الأذكار' : 'Adhkar';
      break;

    case 'tasbih':
      canonicalPath = '/tasbih';
      title = isAr
        ? 'المسبحة الإلكترونية الذكية والسبحة | رووح'
        : 'Interactive Digital Misbaha & Tasbih | Rouh';
      description = isAr
        ? 'سبّح بسهولة عبر المسبحة الإلكترونية التفاعلية بسحب الخرز الواقعي، الأهداف اليومية، الأذكار المخصصة، وعداد التسبيح اليومي الكامل في رووح.'
        : 'Count daily Dhikr effortlessly with Rouh interactive tactile Misbaha beads, custom phrases, milestone goals, and offline daily Tasbih history.';
      keywords = isAr
        ? 'المسبحة الإلكترونية, سبحة إلكترونية, عداد التسبيح, استغفار, تسبيح, أذكار, رووح'
        : 'Digital Tasbih, Misbaha Counter, Dhikr Counter, Istighfar, Islamic App, Rouh';
      breadcrumbName = isAr ? 'المسبحة' : 'Tasbih';
      break;

    case 'prayer': {
      const city = context.cityName;
      canonicalPath = '/prayer';
      title = isAr
        ? clampSeoText(
            city ? `مواقيت الصلاة والأذان في ${city} | رووح` : 'مواقيت الصلاة والأذان والتقويم الهجري | رووح',
            60
          )
        : clampSeoText(
            city ? `Prayer Times & Adhan in ${city} | Rouh` : 'Accurate Prayer Times & Hijri Calendar | Rouh',
            60
          );
      description = isAr
        ? 'تعرف على مواقيت الصلاة الدقيقة وأصوات الأذان الحقيقية لمؤذني الحرمين والتقويم الهجري والميلادي والمناسبات الإسلامية ومتابعة صلواتك اليومية.'
        : 'View accurate daily prayer times, authentic Haramain Muezzin Adhan voices, dual Hijri-Gregorian Umm al-Qura calendar, and daily prayer tracking.';
      keywords = isAr
        ? 'مواقيت الصلاة, أوقات الصلاة, أذان مكة, أذان المدينة, التقويم الهجري, أم القرى, الأعياد الإسلامية, رووح'
        : 'Prayer Times, Salah Schedule, Makkah Adhan, Hijri Calendar, Umm al-Qura, Islamic Holidays, Rouh';
      breadcrumbName = isAr ? 'مواقيت الصلاة' : 'Prayer Times';
      break;
    }

    case 'qibla':
      canonicalPath = '/qibla';
      title = isAr
        ? 'بوصلة اتجاه القبلة الدقيقة نحو الكعبة | رووح'
        : 'Accurate Qibla Direction Compass Offline | Rouh';
      description = isAr
        ? 'حدد اتجاه القبلة نحو الكعبة المشرفة بدقة عالية عبر بوصلة الهاتف الحية أو الاسترشاد بموقع الشمس والمسافة بالكيلومتر في تطبيق رووح.'
        : 'Find the exact Qibla direction toward the Kaaba with live compass orientation, solar azimuth guidance, and accurate distance offline in Rouh.';
      keywords = isAr
        ? 'اتجاه القبلة, بوصلة القبلة, الكعبة المشرفة, تحديد القبلة بدون إنترنت, رووح'
        : 'Qibla Compass, Qibla Direction, Kaaba Bearing, Offline Qibla Finder, Rouh';
      breadcrumbName = isAr ? 'اتجاه القبلة' : 'Qibla Compass';
      break;

    case 'settings':
      canonicalPath = '/settings';
      title = isAr
        ? 'الإعدادات، الثيمات، والنسخ الاحتياطي | رووح'
        : 'Settings, Themes & Offline Backup | Rouh';
      description = isAr
        ? 'خصص لغة التطبيق، المظهر النهاري والليلي، اتجاه الشاشة، مركز العمل بدون إنترنت، وتصدير واستعادة النسخة الاحتياطية لبياناتك في رووح.'
        : 'Customize app language, daylight or AMOLED dark themes, offline data center, and private JSON backup export and restore in Rouh.';
      keywords = isAr
        ? 'إعدادات رووح, الوضع الليلي, العمل بدون إنترنت, نسخ احتياطي'
        : 'Rouh Settings, Dark Theme, Offline PWA Center, JSON Backup';
      breadcrumbName = isAr ? 'الإعدادات' : 'Settings';
      break;

    case 'home':
    default:
      canonicalPath = '/';
      title = isAr
        ? 'رووح — القرآن الكريم والأذكار ومواقيت الصلاة'
        : 'Rouh – Holy Quran, Adhkar & Prayer Times PWA';
      description = isAr
        ? 'رفيقك الهادئ بدون إعلانات للقرآن الكريم بالرسم العثماني، أذكار الصباح والمساء، المسبحة التفاعلية، مواقيت الصلاة والأذان، وبوصلة القبلة بلا إنترنت.'
        : 'Ad-free offline-first sanctuary for the Holy Quran in Uthmani script, Hisn al-Muslim Adhkar, tactile Misbaha, authentic Adhan prayer times, and Qibla.';
      keywords = isAr
        ? 'رووح, القرآن الكريم, المصحف الشريف, أذكار الصباح والمساء, حصن المسلم, المسبحة الإلكترونية, مواقيت الصلاة, الأذان, اتجاه القبلة, تطبيق إسلامي بدون إعلانات'
        : 'Rouh, Holy Quran, Uthmani Mushaf, Adhkar, Hisn al-Muslim, Tasbih, Misbaha, Prayer Times, Adhan, Qibla Compass, Offline Islamic PWA';
      breadcrumbName = isAr ? 'الرئيسية' : 'Home';
      break;
  }

  const canonicalUrl = `${origin}${canonicalPath}`;
  const ogImageUrl = `${origin}${SEO_OG_IMAGE_PATH}`;
  const ogSiteName = isAr ? 'رووح' : 'Rouh';
  const ogImageAlt = isAr
    ? 'رووح — تطبيق القرآن الكريم بالرسم العثماني والأذكار ومواقيت الصلاة بدون إنترنت'
    : 'Rouh — Offline Holy Quran, Adhkar, Misbaha & Prayer Times Web App';

  const alternates: HreflangAlternate[] = [
    { hreflang: 'ar', href: `${canonicalUrl}?lang=ar` },
    { hreflang: 'en', href: `${canonicalUrl}?lang=en` },
    { hreflang: 'x-default', href: canonicalUrl },
  ];

  // Build BreadcrumbList dynamically
  const breadcrumbItems: Record<string, unknown>[] = [
    {
      '@type': 'ListItem',
      position: 1,
      name: isAr ? 'رووح' : 'Rouh',
      item: `${origin}/`,
    },
  ];

  if (section === 'quran_surah' || section === 'quran_page' || section === 'quran_favorites') {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 2,
      name: isAr ? 'المصحف الشريف' : 'Holy Quran',
      item: `${origin}/quran`,
    });
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 3,
      name: breadcrumbName,
      item: canonicalUrl,
    });
  } else if (section === 'qibla') {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 2,
      name: isAr ? 'مواقيت الصلاة' : 'Prayer Times',
      item: `${origin}/prayer`,
    });
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 3,
      name: breadcrumbName,
      item: canonicalUrl,
    });
  } else if (section !== 'home') {
    breadcrumbItems.push({
      '@type': 'ListItem',
      position: 2,
      name: breadcrumbName,
      item: canonicalUrl,
    });
  }

  const graphNodes: Record<string, unknown>[] = [
    {
      '@type': 'WebApplication',
      '@id': `${origin}/#webapp`,
      name: isAr ? 'رووح — القرآن الكريم والأذكار ومواقيت الصلاة' : 'Rouh — Holy Quran, Adhkar & Prayer Times',
      alternateName: ['رووح', 'Rouh', 'Rooh'],
      url: `${origin}/`,
      applicationCategory: 'LifestyleApplication',
      operatingSystem: 'All',
      browserRequirements: 'Requires HTML5 & JavaScript',
      inLanguage: ['ar', 'en'],
      isAccessibleForFree: true,
      description,
      image: ogImageUrl,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD',
      },
      featureList: isAr
        ? [
            'المصحف الشريف كامل بالرسم العثماني (604 صفحات و114 سورة)',
            'تلاوات صوتية متصلة مع التحديد الفوري للآية',
            'أذكار الصباح والمساء وحصن المسلم بعداد يومي',
            'مسبحة إلكترونية تفاعلية بسحب الخرز الواقعي',
            'مواقيت الصلاة الفلكية وأصوات أذان حقيقية لمؤذني الحرمين',
            'بوصلة اتجاه القبلة وتقويم هجري وميلادي مزدوج',
            'يعمل بالكامل بدون إنترنت وخالٍ من الإعلانات والتتبع',
          ]
        : [
            'Complete Holy Quran in authentic Uthmani script (604 pages, 114 Surahs)',
            'Verse-by-verse audio recitations with live highlighting',
            'Morning & Evening Adhkar from Hisn al-Muslim with daily tracking',
            'Interactive tactile Misbaha bead counter with custom Dhikr goals',
            'Astronomical prayer times with authentic Haramain Muezzin Adhan audio',
            'Live Qibla compass and dual Hijri-Gregorian Umm al-Qura calendar',
            '100% offline-first PWA with zero ads or user tracking',
          ],
    },
    {
      '@type': 'WebSite',
      '@id': `${origin}/#website`,
      name: ogSiteName,
      alternateName: isAr ? 'Rouh' : 'رووح',
      url: `${origin}/`,
      inLanguage: ['ar', 'en'],
      potentialAction: {
        '@type': 'SearchAction',
        target: {
          '@type': 'EntryPoint',
          urlTemplate: `${origin}/quran?q={search_term_string}`,
        },
        'query-input': 'required name=search_term_string',
      },
    },
    {
      '@type': 'BreadcrumbList',
      '@id': `${canonicalUrl}#breadcrumb`,
      itemListElement: breadcrumbItems,
    },
  ];

  // Add FAQPage structured data on Home for Google Rich Results
  if (section === 'home') {
    graphNodes.push({
      '@type': 'FAQPage',
      '@id': `${origin}/#faq`,
      mainEntity: isAr
        ? [
            {
              '@type': 'Question',
              name: 'هل يعمل تطبيق رووح للقرآن والأذكار بدون إنترنت؟',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'نعم، يعمل تطبيق رووح بالكامل بدون إنترنت بعد فتحه وتخزين بياناته محلياً، بما في ذلك المصحف العثماني الكامل، حصن المسلم، المسبحة، مواقيت الصلاة، وأصوات الأذان.',
              },
            },
            {
              '@type': 'Question',
              name: 'هل تطبيق رووح مجاني وخالٍ من الإعلانات؟',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'نعم، تطبيق رووح مجاني 100% وخالٍ من الإعلانات أو التتبع، وتحفظ جميع علاماتك المرجعية وختمتك وأذكارك بخصوصية تامة على جهازك فقط.',
              },
            },
            {
              '@type': 'Question',
              name: 'كيف يتم حساب مواقيت الصلاة واتجاه القبلة في رووح؟',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'يعتمد رووح على الحسابات الفلكية الدقيقة لعدة هيئات معتمدة مثل أم القرى ورابطة العالم الإسلامي والهيئة المصرية، مع بوصلة قبلة حية وتقويم هجري وميلادي مزدوج.',
              },
            },
          ]
        : [
            {
              '@type': 'Question',
              name: 'Does Rouh work completely offline for Quran, Adhkar, and Prayer Times?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Yes. Rouh is an offline-first Progressive Web App that stores the full Uthmani Quran, Hisn al-Muslim Adhkar, astronomical prayer times, Qibla math, and authentic Adhan voices locally.',
              },
            },
            {
              '@type': 'Question',
              name: 'Is Rouh free and ad-free?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Yes. Rouh is 100% free with zero advertisements or third-party tracking. Bookmarks, Khatmah progress, and daily devotion records stay privately on your own device.',
              },
            },
          ],
    });
  }

  // Add Chapter schema when reading a specific Surah or Mushaf page
  if (section === 'quran_surah' || section === 'quran_page') {
    graphNodes.push({
      '@type': 'Chapter',
      '@id': `${canonicalUrl}#chapter`,
      name: breadcrumbName,
      isPartOf: {
        '@type': 'Book',
        name: isAr ? 'القرآن الكريم' : 'The Holy Quran',
        inLanguage: 'ar',
      },
      ...(context.mushafPage ? { pageStart: context.mushafPage, pageEnd: context.mushafPage } : {}),
      ...(context.surahNumber ? { position: context.surahNumber } : {}),
      url: canonicalUrl,
    });
  }

  return {
    title,
    description,
    keywords,
    canonicalPath,
    canonicalUrl,
    ogType,
    ogSiteName,
    ogLocale: isAr ? 'ar_SA' : 'en_US',
    ogAlternateLocale: isAr ? 'en_US' : 'ar_SA',
    ogImageUrl,
    ogImageAlt,
    twitterCard: 'summary_large_image',
    robots:
      section === 'settings'
        ? 'noindex, follow'
        : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
    alternates,
    jsonLd: {
      '@context': 'https://schema.org',
      '@graph': graphNodes,
    },
  };
}
