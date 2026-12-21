import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { AdhkarCategoryId, AppTheme, DataManifest, QuranDataset } from '../types/domain';
import { detectPlatformAndStandalone, evaluateSyncDecision } from './offlineEngine';
import {
  BACK_PRIORITY,
  dispatchBackAction,
  registerBackHandler,
} from './backNavigation';
import {
  patchMp4DurationBuffer,
  patchWebmDurationBuffer,
} from './mediaDurationFix';
import {
  computeViewportTransform,
  detectIsMobileTouchDevice,
  resolveLayoutOrientation,
  resolveLocaleFromPreference,
  resolveThemeFromPreference,
} from './devicePreferences';
import {
  buildSeoPath,
  parseSeoRoute,
  resolveRouteSeoMetadata,
  type SeoSectionKey,
} from './seoEngine';
import {
  buildQuranSearchIndex,
  normalizeArabicQuery,
  searchQuranIndex,
  stripLeadingBasmalah,
} from './arabicSearch';
import {
  diffDaysBetweenKeys,
  formatGregorianDate,
  formatHijriDate,
  formatLocalDateKey,
  getEffectiveDayKey,
  toArabicIndicDigits,
  toWesternDigits,
} from './dateUtils';
import {
  computeDistanceToKaabaKm,
  computeSolarPosition,
  extractCompassHeading,
  headingFromQuaternion,
  isInsideSacredMosque,
  shortestSignedAngleDiff,
  stepUnwrappedAngle,
} from './qiblaEngine';
import {
  advanceBaseSerial,
  computeBeadPositions,
  CORD_SLOTS,
  evaluateBeadRelease,
  INITIAL_BASE_SERIAL,
  projectPointerDeltaToProgress,
} from './tasbihPhysics';
import {
  computeKhatmahMetrics,
  recordKhatmahWirdProgress,
  startNewKhatmahPlan,
} from './khatmahLogic';
import {
  CALCULATION_METHODS,
  computeDailyPrayerSchedule,
  formatPrayerClockTime,
  type PrayerId,
} from './prayerEngine';
import { OFFLINE_CITIES } from './cities';
import { getAyahAudioUrl, VERIFIED_RECITERS } from './audioCache';
import { generatePrayerCalendarIcs } from './icsGenerator';
import {
  countCompletedPrayersOnDate,
  isPrayerCompletedOnDate,
  resolveJuzForPage,
  stepDateByDays,
  togglePrayerCompletion,
} from './prayerTracker';
import {
  ADHAN_VOICES,
  formatAudioTimeMMSS,
  getAdhanAudioUrl,
  resolvePrayerSoundId,
} from './adhanAudio';
import {
  buildCalendarMonthSheet,
  civilToHijriParts,
  hijriToCivilParts,
  ISLAMIC_HOLIDAY_DEFS,
  listIslamicHolidaysAroundDate,
} from './hijriCalendar';
import {
  buildHizbQuarterEntries,
  computeBalancedMushafMetrics,
  formatHizbQuarterBadge,
  groupHizbQuartersByJuz,
} from './quranIndex';
import { DEFAULT_SETTINGS } from '../db/database';
import { validateBackupPayload } from '../db/backup';
import {
  formatLocaleDigits,
  formatSurahName,
  getLocaleBundle,
  resolveLocalizedLocation,
  SUPPORTED_LOCALES,
} from '../i18n';

const quranJsonPath = path.resolve(process.cwd(), 'public/data/quran-uthmani.json');
const quranDataset = JSON.parse(fs.readFileSync(quranJsonPath, 'utf8')) as QuranDataset;

test('Makkah prayer clock formatting honors Asia/Riyadh timezone regardless of host OS timezone', () => {
  const decDate = new Date('2026-12-02T12:00:00Z');
  const makkah = computeDailyPrayerSchedule(
    decDate,
    21.4225,
    39.8262,
    'UmmAlQura',
    'Shafi',
    DEFAULT_SETTINGS.prayerOffsets,
    'Asia/Riyadh'
  );
  const formattedFajr = formatPrayerClockTime(makkah.fajr, 'Asia/Riyadh');
  assert.ok(
    formattedFajr.includes('05:') || formattedFajr.includes('5:'),
    `Expected Makkah December Fajr around 05:xx AM in Asia/Riyadh, got: ${formattedFajr}`
  );
});

test('Quran dataset satisfies all integrity invariants (114 surahs, 6236 ayahs, 604 pages, 15 sajdas)', () => {
  assert.equal(quranDataset.surahs.length, 114);
  let totalAyahs = 0;
  let sajdas = 0;
  const pages = new Set<number>();

  for (const s of quranDataset.surahs) {
    totalAyahs += s.ayahs.length;
    for (const a of s.ayahs) {
      pages.add(a.page);
      if (a.sajda) sajdas += 1;
    }
  }

  assert.equal(totalAyahs, 6236);
  assert.equal(pages.size, 604);
  assert.equal(sajdas, 15);
});

test('Dual-orthography Uthmani search matches Arabic, Surah:Ayah refs, and English Surah names', () => {
  const index = buildQuranSearchIndex(quranDataset);

  // "الحمد لله رب العالمين" — in Uthmani "ٱلْعَٰلَمِينَ" uses dagger alef without regular alef
  const resAlamin = searchQuranIndex(index, 'الحمد لله رب العالمين');
  assert.ok(resAlamin.length >= 1, 'Expected match for الحمد لله رب العالمين');
  assert.equal(resAlamin[0].ayah.surahNumber, 1);

  // "الرحمن الرحيم" — in modern spelling omits dagger alef
  const resRahman = searchQuranIndex(index, 'الرحمن الرحيم');
  assert.ok(resRahman.length >= 3, 'Expected matches for الرحمن الرحيم');

  // "الصلاة" — in Uthmani written "ٱلصَّلَوٰةَ"
  const resSalah = searchQuranIndex(index, 'اقيموا الصلاة');
  assert.ok(resSalah.length >= 1, 'Expected match for اقيموا الصلاة against Uthmani الصلوٰة');

  // Direct Surah:Ayah reference ("2:255" and keyboard "٢:٢٥٥" -> Ayat Al-Kursi, page 42)
  const resKursi = searchQuranIndex(index, '2:255');
  assert.equal(resKursi.length, 1);
  assert.equal(resKursi[0].ayah.surahNumber, 2);
  assert.equal(resKursi[0].ayah.nInSurah, 255);
  assert.equal(resKursi[0].ayah.page, 42);

  const resKursiEasternInput = searchQuranIndex(index, '٢:٢٥٥');
  assert.equal(resKursiEasternInput.length, 1);
  assert.equal(resKursiEasternInput[0].ayah.page, 42);

  // English / Latin Surah name ("Kahf" -> Surah 18, "Al-Mulk" -> Surah 67)
  const resKahf = searchQuranIndex(index, 'Kahf', 10);
  assert.ok(resKahf.length >= 1, 'Expected matches for English query Kahf');
  assert.equal(resKahf[0].ayah.surahNumber, 18);

  const resMulk = searchQuranIndex(index, 'Al-Mulk', 10);
  assert.ok(resMulk.length >= 1, 'Expected matches for English query Al-Mulk');
  assert.equal(resMulk[0].ayah.surahNumber, 67);

  // Basmalah stripping preserves Surah 1 Ayah 1 and strips from Surah 2 Ayah 1
  const fatihah1 = quranDataset.surahs[0].ayahs[0];
  assert.ok(stripLeadingBasmalah(1, 1, fatihah1.text).includes('بِسْمِ'));
  const baqarah1 = quranDataset.surahs[1].ayahs[0];
  assert.equal(normalizeArabicQuery(stripLeadingBasmalah(2, 1, baqarah1.text)), 'الم');
});

test('Local date key and Fajr day-boundary rollover work without UTC drift', () => {
  const preFajr = new Date(2026, 4, 10, 3, 30, 0); // May 10, 03:30 AM local
  const fajrTime = new Date(2026, 4, 10, 4, 25, 0); // May 10, 04:25 AM local
  const postFajr = new Date(2026, 4, 10, 5, 0, 0); // May 10, 05:00 AM local

  assert.equal(formatLocalDateKey(preFajr), '2026-05-10');
  assert.equal(getEffectiveDayKey(preFajr, 'midnight', fajrTime), '2026-05-10');
  assert.equal(getEffectiveDayKey(preFajr, 'fajr', fajrTime), '2026-05-09');
  assert.equal(getEffectiveDayKey(postFajr, 'fajr', fajrTime), '2026-05-10');
  assert.equal(diffDaysBetweenKeys('2026-05-01', '2026-05-10'), 9);
  assert.equal(toWesternDigits('٣٢٤٫٩٪'), '324.9%');
  assert.equal(toArabicIndicDigits(604), '604');
});

test('Khatmah daily wird and completion math calculate accurately across 604 pages', () => {
  const initial = startNewKhatmahPlan(
    {
      isActive: true,
      targetDays: 30,
      startDate: '2026-05-01',
      currentPage: 1,
      completedPagesCount: 0,
      dailyLog: {},
      completedKhatmahs: 0,
      updatedAt: '',
    },
    30,
    '2026-05-01'
  );

  const m1 = computeKhatmahMetrics(initial, '2026-05-01');
  assert.equal(m1.dailyWirdPages, 21); // ceil(604 / 30) = 21
  assert.equal(m1.nextFromPage, 1);
  assert.equal(m1.nextToPage, 21);

  const afterDay1 = recordKhatmahWirdProgress(initial, 21, '2026-05-01');
  assert.equal(afterDay1.completedPagesCount, 21);
  assert.equal(afterDay1.currentPage, 22);
  assert.equal(afterDay1.dailyLog['2026-05-01'], 21);

  const finished = recordKhatmahWirdProgress(afterDay1, 600, '2026-05-02');
  assert.equal(finished.completedPagesCount, 604);
  assert.equal(finished.completedKhatmahs, 1);
});

test('Adhan astronomical calculations and RFC 5545 .ics alarm generator produce valid output', () => {
  const sampleDate = new Date(2026, 2, 20, 12, 0, 0);
  // Cairo coordinates (30.0444, 31.2357) -> Qibla should be ~136.2° SE
  const cairoSchedule = computeDailyPrayerSchedule(
    sampleDate,
    30.0444,
    31.2357,
    'Egyptian',
    'Shafi',
    DEFAULT_SETTINGS.prayerOffsets
  );

  assert.ok(cairoSchedule.fajr.getTime() < cairoSchedule.sunrise.getTime());
  assert.ok(cairoSchedule.sunrise.getTime() < cairoSchedule.dhuhr.getTime());
  assert.ok(cairoSchedule.dhuhr.getTime() < cairoSchedule.asr.getTime());
  assert.ok(cairoSchedule.asr.getTime() < cairoSchedule.maghrib.getTime());
  assert.ok(cairoSchedule.maghrib.getTime() < cairoSchedule.isha.getTime());
  assert.ok(
    cairoSchedule.qiblaDegreesFromNorth > 134 && cairoSchedule.qiblaDegreesFromNorth < 138,
    `Unexpected Cairo Qibla bearing: ${cairoSchedule.qiblaDegreesFromNorth}`
  );

  const ics7d = generatePrayerCalendarIcs({
    settings: DEFAULT_SETTINGS,
    days: 7,
    alarmTiming: 'before_10m',
    startDate: sampleDate,
  });

  assert.ok(ics7d.startsWith('BEGIN:VCALENDAR\r\n'));
  assert.ok(ics7d.includes('TRIGGER:-PT10M\r\n'));
  const eventCount = (ics7d.match(/BEGIN:VEVENT/g) ?? []).length;
  assert.equal(eventCount, 35); // 7 days * 5 obligatory prayers
});

test('JSON Backup validator rejects malformed files and accepts valid schemaVersion 1 payloads', () => {
  assert.equal(validateBackupPayload(null).valid, false);
  assert.equal(validateBackupPayload({ appName: 'wrong', schemaVersion: 1 }).valid, false);

  const enInvalid = validateBackupPayload(null, 'en');
  assert.equal(enInvalid.valid, false);
  if (!enInvalid.valid) {
    assert.ok(enInvalid.error.includes('not a valid JSON object'));
  }

  const validSample = {
    schemaVersion: 1,
    appName: 'noor-islamic-pwa',
    exportedAt: '2026-05-10T00:00:00.000Z',
    settings: DEFAULT_SETTINGS,
    readingPosition: { page: 42, surahNumber: 2, ayahNumber: 255, updatedAt: '' },
    bookmarks: [],
    khatmah: {
      isActive: true,
      targetDays: 30,
      startDate: '2026-05-01',
      currentPage: 1,
      completedPagesCount: 0,
      dailyLog: {},
      completedKhatmahs: 0,
      updatedAt: '',
    },
    adhkarDaily: [{ dateKey: '2026-05-10', counts: { 'mor-1': 1 }, completedCategories: [], updatedAt: '' }],
    adhkarStats: { totalRepetitions: 1, completedDaysCount: 0, lastActiveDate: null },
    tasbihPhrases: [],
    tasbihDaily: [{ dateKey: '2026-05-10', count: 33, byPhrase: {}, updatedAt: '' }],
  };

  assert.equal(validateBackupPayload(validSample).valid, true);
});

test('Extensible i18n registry & dictionaries satisfy complete coverage for all registered locales', () => {
  assert.ok(SUPPORTED_LOCALES.length >= 2, 'Expected at least Arabic and English registered');

  const prayerIds: PrayerId[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const adhkarCategories: AdhkarCategoryId[] = [
    'morning',
    'evening',
    'after_prayer',
    'sleep',
    'wakeup',
    'mosque_home',
    'ruqyah',
    'duas',
    'sunnah_surahs',
  ];

  for (const localeMeta of SUPPORTED_LOCALES) {
    const { meta, dictionary: dict } = getLocaleBundle(localeMeta.code);
    assert.equal(meta.code, localeMeta.code);
    assert.ok(dict.meta.appTitle.length > 0);
    assert.ok(dict.meta.appDescription.length > 0);

    // Every offline city has localized name & country
    for (const city of OFFLINE_CITIES) {
      const locCity = dict.prayer.cities[city.id];
      assert.ok(locCity?.name, `Missing city name for ${city.id} in locale ${meta.code}`);
      assert.ok(locCity?.country, `Missing country for ${city.id} in locale ${meta.code}`);
    }

    // Every calculation method has localized label & description
    for (const m of CALCULATION_METHODS) {
      assert.ok(
        dict.prayer.methods[m.id]?.label,
        `Missing calculation method ${m.id} in locale ${meta.code}`
      );
    }

    // Every prayer has localized name
    for (const pid of prayerIds) {
      assert.ok(dict.prayer.prayers[pid], `Missing prayer ${pid} in locale ${meta.code}`);
    }

    // Every Adhkar category has localized title & subtitle
    for (const cid of adhkarCategories) {
      assert.ok(dict.adhkar.categories[cid]?.title, `Missing adhkar category ${cid} in ${meta.code}`);
    }

    // Every verified reciter has localized name & style
    for (const r of VERIFIED_RECITERS) {
      assert.ok(dict.quran.audio.reciters[r.id]?.name, `Missing reciter ${r.id} in ${meta.code}`);
    }

    // Every AppTheme (including 'emerald') has localized label & sub
    const allThemes: AppTheme[] = ['cream', 'emerald', 'dark', 'amoled'];
    for (const tid of allThemes) {
      assert.ok(dict.settings.themes[tid]?.label, `Missing theme ${tid} in ${meta.code}`);
    }
  }

  // Verify unified Western numerals (0-9) across ALL locales (Arabic & English) with zero Eastern digits
  const easternDigitRegex = /[\u0660-\u0669\u06F0-\u06F9\u066A]/;
  assert.equal(formatLocaleDigits(604, 'ar'), '604');
  assert.equal(formatLocaleDigits(604, 'en'), '604');
  assert.equal(formatSurahName('سورة الكهف', 'Al-Kahf', 'ar'), 'سورة الكهف');
  assert.equal(formatSurahName('سورة الكهف', 'Al-Kahf', 'en'), 'Surah Al-Kahf');

  const enDict = getLocaleBundle('en').dictionary;
  const locMakkah = resolveLocalizedLocation(DEFAULT_SETTINGS.location, enDict);
  assert.equal(locMakkah.cityName, 'Makkah');

  const sampleDate = new Date('2026-12-02T12:00:00Z');
  const arGreg = formatGregorianDate(sampleDate, 'Asia/Riyadh', 'ar');
  const arHijri = formatHijriDate(sampleDate, 'Asia/Riyadh', 'ar');
  const arClock = formatPrayerClockTime(sampleDate, 'Asia/Riyadh', 'ar');
  assert.equal(easternDigitRegex.test(arGreg), false, `Expected Western digits in arGreg: ${arGreg}`);
  assert.equal(easternDigitRegex.test(arHijri), false, `Expected Western digits in arHijri: ${arHijri}`);
  assert.equal(easternDigitRegex.test(arClock), false, `Expected Western digits in arClock: ${arClock}`);
  assert.ok(/\d/.test(arGreg) && /\d/.test(arHijri) && /\d/.test(arClock));

  const enGreg = formatGregorianDate(sampleDate, 'Asia/Riyadh', 'en');
  assert.ok(enGreg.includes('December') && enGreg.includes('2026'), `Got: ${enGreg}`);
  const enHijri = formatHijriDate(sampleDate, 'Asia/Riyadh', 'en');
  assert.ok(enHijri.length > 5);

  const enIcs = generatePrayerCalendarIcs({
    settings: { ...DEFAULT_SETTINGS, language: 'en' },
    days: 7,
    alarmTiming: 'on_time',
    startDate: sampleDate,
  });
  assert.ok(enIcs.includes('SUMMARY:Fajr Prayer (Makkah)\r\n'));

  // Verify EveryAyah audio URL formatting (SSSAAA.mp3) across reciters
  assert.equal(
    getAyahAudioUrl('ar.alafasy', 1, 1),
    'https://everyayah.com/data/Alafasy_128kbps/001001.mp3'
  );
  assert.equal(
    getAyahAudioUrl('ar.abdulbasitmurattal', 2, 255),
    'https://everyayah.com/data/Abdul_Basit_Murattal_192kbps/002255.mp3'
  );
  assert.equal(
    getAyahAudioUrl('ar.saoodshuraym', 114, 6),
    'https://everyayah.com/data/Saood_ash-Shuraym_128kbps/114006.mp3'
  );

  // Verify Rouh brand names across Arabic & English
  assert.equal(getLocaleBundle('ar').dictionary.meta.appName, 'رووح');
  assert.equal(getLocaleBundle('en').dictionary.meta.appName, 'Rouh');
});

test('Daily prayer completion tracker, date stepper, and Juz page resolver operate deterministically', () => {
  let log = togglePrayerCompletion({}, '2026-12-03', 'fajr');
  log = togglePrayerCompletion(log, '2026-12-03', 'isha');
  assert.equal(countCompletedPrayersOnDate(log, '2026-12-03'), 2);
  assert.equal(isPrayerCompletedOnDate(log, '2026-12-03', 'fajr'), true);
  assert.equal(isPrayerCompletedOnDate(log, '2026-12-03', 'asr'), false);

  // Toggling off removes cleanly
  log = togglePrayerCompletion(log, '2026-12-03', 'fajr');
  assert.equal(countCompletedPrayersOnDate(log, '2026-12-03'), 1);

  // Pure date stepper does not mutate original Date
  const base = new Date('2026-12-03T12:00:00Z');
  const nextDay = stepDateByDays(base, 1);
  const prevDay = stepDateByDays(base, -2);
  assert.equal(base.toISOString(), '2026-12-03T12:00:00.000Z');
  assert.equal(nextDay.toISOString(), '2026-12-04T12:00:00.000Z');
  assert.equal(prevDay.toISOString(), '2026-12-01T12:00:00.000Z');

  // Juz lookup maps pages accurately (e.g. Ayat Al-Kursi page 42 -> Juz 3, Al-Kahf page 293 -> Juz 15)
  const sampleJuzStarts = [
    { juz: 1, page: 1 },
    { juz: 2, page: 22 },
    { juz: 3, page: 42 },
    { juz: 15, page: 282 },
    { juz: 30, page: 582 },
  ];
  assert.equal(resolveJuzForPage(1, sampleJuzStarts), 1);
  assert.equal(resolveJuzForPage(42, sampleJuzStarts), 3);
  assert.equal(resolveJuzForPage(293, sampleJuzStarts), 15);
  assert.equal(resolveJuzForPage(604, sampleJuzStarts), 30);
});

test('PWA platform/standalone detector and differential SHA-256 offline sync evaluator work accurately', () => {
  // 1. iPhone Safari (not installed)
  const iosSafari = detectPlatformAndStandalone({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
    platform: 'iPhone',
    maxTouchPoints: 5,
    displayModeStandalone: false,
    navigatorStandalone: false,
  });
  assert.equal(iosSafari.isIOS, true);
  assert.equal(iosSafari.isIOSSafari, true);
  assert.equal(iosSafari.isInAppBrowser, false);
  assert.equal(iosSafari.isStandalone, false);

  // 2. iPhone inside WhatsApp in-app WebView
  const iosWhatsApp = detectPlatformAndStandalone({
    userAgent:
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 WhatsApp/24.10.80',
    platform: 'iPhone',
    maxTouchPoints: 5,
    displayModeStandalone: false,
    navigatorStandalone: false,
  });
  assert.equal(iosWhatsApp.isIOS, true);
  assert.equal(iosWhatsApp.isInAppBrowser, true);
  assert.equal(iosWhatsApp.isIOSSafari, false);

  // 3. iPadOS desktop-class Safari (MacIntel + touch points) installed to Home Screen
  const ipadStandalone = detectPlatformAndStandalone({
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15',
    platform: 'MacIntel',
    maxTouchPoints: 5,
    displayModeStandalone: false,
    navigatorStandalone: true,
  });
  assert.equal(ipadStandalone.isIOS, true);
  assert.equal(ipadStandalone.isStandalone, true);

  // 4. Android Chrome standalone
  const androidStandalone = detectPlatformAndStandalone({
    userAgent:
      'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
    displayModeStandalone: true,
    navigatorStandalone: false,
  });
  assert.equal(androidStandalone.isAndroid, true);
  assert.equal(androidStandalone.isStandalone, true);

  // 5. Differential SHA-256 sync decision avoids re-downloading unchanged 1.9 MB Quran JSON
  const manifestPath = path.resolve(process.cwd(), 'public/data/data-manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8')) as DataManifest;

  assert.equal(evaluateSyncDecision(null, manifest), 'not_downloaded');

  const matchingLocal = {
    isReady: true,
    quranSha256: manifest.files['quran-uthmani.json'].sha256,
    adhkarSha256: manifest.files['adhkar.json'].sha256,
    cachedAssetsCount: 16,
    totalCachedBytes: 2400000,
    persistedStorage: true,
    lastSyncedAt: '2026-12-03T00:00:00.000Z',
    lastVerifiedAt: '2026-12-03T00:00:00.000Z',
  };
  assert.equal(evaluateSyncDecision(matchingLocal, manifest), 'up_to_date');

  const outdatedLocal = {
    ...matchingLocal,
    adhkarSha256: '0000000000000000000000000000000000000000000000000000000000000000',
  };
  assert.equal(evaluateSyncDecision(outdatedLocal, manifest), 'update_available');
});

test('Device-first defaults (themeMode, orientationMode, languageMode) resolve accurately from OS signals', () => {
  // Verify DEFAULT_SETTINGS always default to device system signals
  assert.equal(DEFAULT_SETTINGS.themeMode, 'system');
  assert.equal(DEFAULT_SETTINGS.orientationMode, 'auto');
  assert.equal(DEFAULT_SETTINGS.languageMode, 'system');
  assert.equal(DEFAULT_SETTINGS.keepScreenAwake, true);
  assert.equal(DEFAULT_SETTINGS.quranBrightness, 100);

  // Theme resolution: 'system' follows OS prefers-color-scheme, explicit overrides win
  assert.equal(resolveThemeFromPreference('system', 'cream', false), 'cream');
  assert.equal(resolveThemeFromPreference('system', 'cream', true), 'dark');
  assert.equal(resolveThemeFromPreference('emerald', 'cream', false), 'emerald');
  assert.equal(resolveThemeFromPreference('amoled', 'cream', false), 'amoled');

  // Orientation resolution: 'auto' flips automatically when phone rotates to landscape
  assert.equal(resolveLayoutOrientation('auto', false), 'portrait');
  assert.equal(resolveLayoutOrientation('auto', true), 'landscape');
  assert.equal(resolveLayoutOrientation('portrait', true), 'portrait');
  assert.equal(resolveLayoutOrientation('landscape', false), 'landscape');

  // Language resolution: 'system' follows navigator.languages with safe fallback to 'ar'
  assert.equal(resolveLocaleFromPreference('system', 'ar', ['ar-SA', 'en-US']), 'ar');
  assert.equal(resolveLocaleFromPreference('system', 'ar', ['en-GB', 'ar-EG']), 'en');
  assert.equal(resolveLocaleFromPreference('system', 'ar', ['fr-FR', 'tr-TR']), 'ar');
  assert.equal(resolveLocaleFromPreference('en', 'ar', ['ar-SA']), 'en');

  // Hardware mobile-vs-desktop detection
  assert.equal(
    detectIsMobileTouchDevice({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
      maxTouchPoints: 0,
      coarsePointer: false,
      finePointer: true,
      canHover: true,
      screenMaxDim: 1920,
    }),
    false
  );
  // 2-in-1 touchscreen laptop must STILL be classified as desktop (never rotated sideways)
  assert.equal(
    detectIsMobileTouchDevice({
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36',
      maxTouchPoints: 10,
      coarsePointer: false,
      finePointer: true,
      canHover: true,
      screenMaxDim: 1920,
    }),
    false
  );
  // Real smartphone (iPhone / Android) is classified as mobile
  assert.equal(
    detectIsMobileTouchDevice({
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
      maxTouchPoints: 5,
      coarsePointer: true,
      finePointer: false,
      canHover: false,
      screenMaxDim: 844,
    }),
    true
  );

  // Viewport 90-degree CSS rotation applies ONLY on mobile phones — NEVER on laptops/desktops
  const forcedLandscapeOnPortraitPhone = computeViewportTransform('landscape', 412, 760, 'cw', true);
  assert.equal(forcedLandscapeOnPortraitPhone.layout, 'landscape');
  assert.equal(forcedLandscapeOnPortraitPhone.cssRotated, true);
  assert.equal(forcedLandscapeOnPortraitPhone.angleDeg, 90);
  assert.equal(forcedLandscapeOnPortraitPhone.logicalWidth, 760);
  assert.equal(forcedLandscapeOnPortraitPhone.logicalHeight, 412);

  const flippedLandscapeCcw = computeViewportTransform('landscape', 412, 760, 'ccw', true);
  assert.equal(flippedLandscapeCcw.angleDeg, -90);
  assert.equal(flippedLandscapeCcw.logicalWidth, 760);
  assert.equal(flippedLandscapeCcw.logicalHeight, 412);

  // When phone physically rotates sideways (vw > vh), angleDeg drops to 0 (no double-rotation!)
  const physicalLandscapePhone = computeViewportTransform('landscape', 760, 412, 'cw', true);
  assert.equal(physicalLandscapePhone.cssRotated, false);
  assert.equal(physicalLandscapePhone.angleDeg, 0);
  assert.equal(physicalLandscapePhone.logicalWidth, 760);
  assert.equal(physicalLandscapePhone.logicalHeight, 412);

  // Laptop inside a short preview iframe (1150x540) or narrow desktop window (420x800) NEVER CSS-rotates!
  const laptopShortIframePortrait = computeViewportTransform('portrait', 1150, 540, 'cw', false);
  assert.equal(laptopShortIframePortrait.layout, 'portrait');
  assert.equal(laptopShortIframePortrait.cssRotated, false);
  assert.equal(laptopShortIframePortrait.angleDeg, 0);

  const laptopNarrowWindowLandscape = computeViewportTransform('landscape', 420, 800, 'cw', false);
  assert.equal(laptopNarrowWindowLandscape.layout, 'landscape');
  assert.equal(laptopNarrowWindowLandscape.cssRotated, false);
  assert.equal(laptopNarrowWindowLandscape.angleDeg, 0);

  // Desktop portrait mode stays upright at 0deg without rotating a monitor
  const desktopPortraitMode = computeViewportTransform('portrait', 1440, 900, 'cw', false);
  assert.equal(desktopPortraitMode.cssRotated, false);
  assert.equal(desktopPortraitMode.angleDeg, 0);
});

test('Qibla compass engine computes accurate Kaaba distance, shortest angle unwrapping, quaternion/Euler headings, and solar azimuth', () => {
  // 1. Kaaba proximity & Haversine distances
  assert.equal(isInsideSacredMosque(21.4225, 39.8262), true);
  assert.equal(isInsideSacredMosque(24.7136, 46.6753), false); // Riyadh
  const cairoKm = computeDistanceToKaabaKm(30.0444, 31.2357);
  assert.ok(cairoKm > 1250 && cairoKm < 1320, `Expected Cairo ~1285 km from Kaaba, got ${cairoKm}`);

  // 2. Shortest signed diff & unwrapped rotation across 359° -> 1° (zero 358° backward spin)
  assert.equal(shortestSignedAngleDiff(350, 10), 20);
  assert.equal(shortestSignedAngleDiff(10, 350), -20);
  assert.equal(stepUnwrappedAngle(-359, -1), -361);
  assert.equal(stepUnwrappedAngle(-361, -359), -359);

  // 3. iOS webkitCompassHeading & Android Euler DeviceOrientation extraction
  const iosReading = extractCompassHeading({
    alpha: null,
    beta: null,
    gamma: null,
    webkitCompassHeading: 136.2,
    webkitCompassAccuracy: 12,
    screenOrientationAngle: 0,
  });
  assert.equal(iosReading?.headingDeg, 136.2);
  assert.equal(iosReading?.isAbsolute, true);
  assert.equal(iosReading?.accuracyDeg, 12);

  // Android alpha = 90 (rotated 90° CCW from North -> heading 270° West)
  const androidFlat = extractCompassHeading({
    alpha: 90,
    beta: 25,
    gamma: 0,
    absolute: true,
    screenOrientationAngle: 0,
  });
  assert.equal(androidFlat?.headingDeg, 270);
  assert.equal(androidFlat?.isAbsolute, true);

  // Landscape screen orientation compensation (+90°)
  const androidLandscape = extractCompassHeading({
    alpha: 90,
    beta: 0,
    gamma: 0,
    absolute: true,
    screenOrientationAngle: 90,
  });
  assert.equal(androidLandscape?.headingDeg, 0);

  // 4. W3C AbsoluteOrientationSensor quaternion -> compass heading
  // Identity quaternion [0, 0, 0, 1] => +Y points North (0°)
  assert.equal(headingFromQuaternion([0, 0, 0, 1], 0), 0);
  // -90° rotation around Z ([0, 0, -sin(45°), cos(45°)]) => +Y points East (90°)
  const s45 = Math.SQRT1_2;
  assert.equal(headingFromQuaternion([0, 0, -s45, s45], 0), 90);

  // 5. Offline Solar Azimuth & Altitude (Riyadh at 09:00 UTC = 12:00 noon local -> Sun South ~180°, daylight)
  const riyadhNoon = computeSolarPosition(new Date('2026-12-03T09:00:00Z'), 24.7136, 46.6753);
  assert.equal(riyadhNoon.isDaylight, true);
  assert.ok(
    riyadhNoon.azimuthDeg > 165 && riyadhNoon.azimuthDeg < 195,
    `Expected Riyadh noon sun near South (180°), got ${riyadhNoon.azimuthDeg}`
  );
  const riyadhMidnight = computeSolarPosition(new Date('2026-12-03T21:00:00Z'), 24.7136, 46.6753);
  assert.equal(riyadhMidnight.isDaylight, false);
});

test('Misbaha bead-strand physics moves beads across the full gap with 1:1 drag tracking and zero-snap continuity', () => {
  // 1. Resting layout has 11 buffered slots with 114-unit gap between Slot 5 (x=152) and Slot 6 (x=266)
  const rest = computeBeadPositions(0, INITIAL_BASE_SERIAL);
  assert.equal(rest.length, 11);
  assert.equal(rest[5].cx, 152);
  assert.equal(rest[6].cx, 266);
  assert.equal(rest[6].beadSerial, 1);
  // Deep end buffers sit completely outside [0, 380] even including r=20.5
  assert.ok(rest[0].cx + 20.5 < 0);
  assert.ok(rest[10].cx - 20.5 > 380);

  // 2. Mid-drag down-left (p = -0.5): Slot 6 bead is halfway across the center gap with physical lift
  const midLeft = computeBeadPositions(-0.5, INITIAL_BASE_SERIAL);
  const travelingLeft = midLeft.find((b) => b.isTravelingAcrossGap);
  assert.ok(travelingLeft, 'Expected active traveling bead during down-left pull');
  assert.equal(travelingLeft.cx, (266 + 152) / 2);
  assert.ok(travelingLeft.gapArcLift > 0.99);

  // 3. Full transit down-left (p = -1) matches next resting state for every bead inside or touching [0, 380]
  const isVisibleInViewport = (cx: number) => cx + 21 >= 0 && cx - 21 <= 380;
  const endLeftVis = computeBeadPositions(-1, INITIAL_BASE_SERIAL).filter((b) => isVisibleInViewport(b.cx));
  const nextRestLeftVis = computeBeadPositions(0, advanceBaseSerial(INITIAL_BASE_SERIAL, -1)).filter((b) =>
    isVisibleInViewport(b.cx)
  );
  assert.equal(endLeftVis.length, nextRestLeftVis.length);
  for (let i = 0; i < endLeftVis.length; i++) {
    assert.equal(endLeftVis[i].beadSerial, nextRestLeftVis[i].beadSerial);
    assert.ok(Math.abs(endLeftVis[i].cx - nextRestLeftVis[i].cx) < 1e-6);
    assert.ok(Math.abs(endLeftVis[i].cy - nextRestLeftVis[i].cy) < 1e-6);
  }

  // 4. Full transit up-right (p = +1) matches next resting state for every bead inside or touching [0, 380]
  const endRightVis = computeBeadPositions(1, INITIAL_BASE_SERIAL).filter((b) => isVisibleInViewport(b.cx));
  const nextRestRightVis = computeBeadPositions(0, advanceBaseSerial(INITIAL_BASE_SERIAL, 1)).filter((b) =>
    isVisibleInViewport(b.cx)
  );
  assert.equal(endRightVis.length, nextRestRightVis.length);
  for (let i = 0; i < endRightVis.length; i++) {
    assert.equal(endRightVis[i].beadSerial, nextRestRightVis[i].beadSerial);
    assert.ok(Math.abs(endRightVis[i].cx - nextRestRightVis[i].cx) < 1e-6);
    assert.ok(Math.abs(endRightVis[i].cy - nextRestRightVis[i].cy) < 1e-6);
  }

  // 5. Milestone 33rd bead (الشاهد) is flagged accurately at Slot 6 when count=32 (baseSerial = 27)
  const near33 = computeBeadPositions(0, 27);
  assert.equal(near33[6].beadSerial, 33);
  assert.equal(near33[6].isMilestoneBead, true);
  assert.equal(near33[5].isMilestoneBead, false);

  // 6. Pointer delta projection & gesture release outcomes (tap vs commit vs aborted spring-back)
  const pullLeftDelta = projectPointerDeltaToProgress(-90, 20, 350);
  assert.ok(pullLeftDelta < -0.85, `Expected full down-left pull progress, got ${pullLeftDelta}`);
  const pushRightDelta = projectPointerDeltaToProgress(90, -20, 350);
  assert.ok(pushRightDelta > 0.85, `Expected full up-right push progress, got ${pushRightDelta}`);

  assert.deepEqual(
    evaluateBeadRelease({
      currentProgress: -0.02,
      maxTravelPx: 3,
      velocityProgressPerSec: 0,
      completedDuringDrag: 0,
      defaultTapDirection: -1,
    }),
    { action: 'tap', targetDirection: -1 }
  );

  // Dragged 22px out and returned near 0 -> spring back without counting!
  assert.deepEqual(
    evaluateBeadRelease({
      currentProgress: -0.08,
      maxTravelPx: 22,
      velocityProgressPerSec: 0,
      completedDuringDrag: 0,
      defaultTapDirection: -1,
    }),
    { action: 'spring_back' }
  );

  // Dragged 55% across the gap -> commit!
  assert.deepEqual(
    evaluateBeadRelease({
      currentProgress: -0.55,
      maxTravelPx: 54,
      velocityProgressPerSec: -0.4,
      completedDuringDrag: 0,
      defaultTapDirection: -1,
    }),
    { action: 'commit', targetDirection: -1 }
  );

  // Already completed 1 bead during a brisk drag and lifted finger with fast follow-through (-0.22 at -3.2/s) -> spring back without double-counting!
  assert.deepEqual(
    evaluateBeadRelease({
      currentProgress: -0.22,
      maxTravelPx: 112,
      velocityProgressPerSec: -3.2,
      completedDuringDrag: 1,
      defaultTapDirection: -1,
    }),
    { action: 'spring_back' }
  );

  assert.equal(CORD_SLOTS.length, 11);
});

test('Bundled authentic Muezzin Adhan MP3 files exist locally, feedback.ts has zero musical Adhan synth, and per-prayer sound resolution works', () => {
  const feedbackSource = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/feedback.ts'), 'utf8');
  assert.equal(
    feedbackSource.includes('playLocalAdhanCall'),
    false,
    'Synthesized musical Adhan chime must be completely removed from feedback.ts'
  );

  assert.equal(ADHAN_VOICES.length, 12);
  for (const voice of ADHAN_VOICES) {
    const relPath = getAdhanAudioUrl(voice.id).replace(/^\//, '');
    const fullPath = path.resolve(process.cwd(), 'public', relPath);
    assert.equal(fs.existsSync(fullPath), true, `Missing bundled Adhan MP3: ${fullPath}`);
    const stat = fs.statSync(fullPath);
    assert.ok(stat.size > 100_000, `Expected real MP3 recording (>100 KB) for ${voice.id}, got ${stat.size} bytes`);

    const header = fs.readFileSync(fullPath).subarray(0, 4);
    const isId3 = header[0] === 0x49 && header[1] === 0x44 && header[2] === 0x33; // "ID3"
    const isMpegSync = header[0] === 0xff && (header[1] & 0xe0) === 0xe0;
    assert.ok(isId3 || isMpegSync, `Invalid MP3 header for ${voice.id}`);
  }

  // Sunrise defaults to silent; obligatory prayers default to Makkah and honor per-prayer overrides
  assert.equal(resolvePrayerSoundId({ adhanVoiceId: 'makkah' }, 'sunrise'), 'silent');
  assert.equal(resolvePrayerSoundId({ adhanVoiceId: 'makkah' }, 'dhuhr'), 'makkah');
  assert.equal(
    resolvePrayerSoundId(
      { adhanVoiceId: 'makkah', prayerSounds: { fajr: 'alafasy-fajr', isha: 'silent' } },
      'fajr'
    ),
    'alafasy-fajr'
  );
  assert.equal(
    resolvePrayerSoundId(
      { adhanVoiceId: 'makkah', prayerSounds: { fajr: 'alafasy-fajr', isha: 'silent' } },
      'isha'
    ),
    'silent'
  );

  assert.equal(formatAudioTimeMMSS(198.4), '03:18');
  assert.equal(formatAudioTimeMMSS(0), '00:00');
});

test('Dual Hijri/Gregorian Umm al-Qura calendar engine and Islamic Holidays produce exact bidirectional mappings and Western numerals', () => {
  const easternDigitRegex = /[\u0660-\u0669\u06F0-\u06F9\u066A]/;

  // Verify round-trip Hijri <-> Gregorian across 1448 AH months
  for (const hMonth of [1, 6, 9, 10, 12]) {
    for (const hDay of [1, 15, 29]) {
      const civil = hijriToCivilParts({ hYear: 1448, hMonth, hDay });
      const roundTrip = civilToHijriParts(civil);
      assert.deepEqual(roundTrip, { hYear: 1448, hMonth, hDay });
    }
  }

  // Hijri month sheet (Jumada II, 1448 -> Nov/Dec 2026)
  const hijriSheet = buildCalendarMonthSheet('hijri', 1448, 6, 'ar');
  assert.equal(hijriSheet.primaryTitle, 'جمادى الثاني, 1448');
  assert.equal(easternDigitRegex.test(hijriSheet.primaryTitle), false);
  assert.equal(easternDigitRegex.test(hijriSheet.secondarySubtitle), false);
  assert.ok(hijriSheet.days.length === 29 || hijriSheet.days.length === 30);
  assert.equal(hijriSheet.days[0].primaryDay, 1);
  assert.equal(hijriSheet.days[0].hMonth, 6);

  // Gregorian month sheet (December 2026 -> 31 days)
  const gregSheet = buildCalendarMonthSheet('gregorian', 2026, 12, 'ar');
  assert.equal(gregSheet.primaryTitle, 'ديسمبر, 2026');
  assert.equal(gregSheet.days.length, 31);
  assert.equal(gregSheet.days[0].primaryDay, 1);
  assert.equal(gregSheet.days[30].primaryDay, 31);

  // Islamic holidays list & complete i18n coverage across all locales
  const holidays1448 = listIslamicHolidaysAroundDate(
    new Date('2026-12-04T12:00:00Z'),
    1448,
    'Asia/Riyadh'
  );
  assert.equal(holidays1448.length, ISLAMIC_HOLIDAY_DEFS.length);

  for (const localeMeta of SUPPORTED_LOCALES) {
    const dict = getLocaleBundle(localeMeta.code).dictionary;
    assert.ok(dict.prayer.adhanVoices.silent.title.length > 0);
    for (const v of ADHAN_VOICES) {
      assert.ok(
        dict.prayer.adhanVoices[v.id]?.title.length > 0,
        `Missing adhanVoices.${v.id} in ${localeMeta.code}`
      );
    }
    for (const h of ISLAMIC_HOLIDAY_DEFS) {
      assert.ok(
        dict.prayer.calendarModal.holidays[h.id]?.title.length > 0,
        `Missing holiday ${h.id} in ${localeMeta.code}`
      );
    }
  }
});

test('Quran Hub Hizb quarter extractor (240 quarters across 30 Juz) and balanced Mushaf metrics work accurately', () => {
  assert.equal(formatHizbQuarterBadge(1), '1');
  assert.equal(formatHizbQuarterBadge(2), '1/4');
  assert.equal(formatHizbQuarterBadge(3), '1/2');
  assert.equal(formatHizbQuarterBadge(4), '3/4');
  assert.equal(formatHizbQuarterBadge(5), '2');
  assert.equal(formatHizbQuarterBadge(9), '3');

  const quarters = buildHizbQuarterEntries(quranDataset.surahs);
  assert.equal(quarters.length, 240);
  assert.equal(quarters[0].surahNumber, 1);
  assert.equal(quarters[0].ayahNumber, 1);
  assert.equal(quarters[0].badgeLabel, '1');
  assert.equal(quarters[1].surahNumber, 2);
  assert.equal(quarters[1].ayahNumber, 26);
  assert.equal(quarters[1].badgeLabel, '1/4');
  assert.equal(quarters[1].page, 5);
  assert.equal(quarters[4].surahNumber, 2);
  assert.equal(quarters[4].ayahNumber, 75);
  assert.equal(quarters[4].badgeLabel, '2');

  const juzStartsMap = new Map<number, { juz: number; page: number; surahNumber: number; surahName: string; surahEnglishName: string; ayahNumber: number }>();
  for (const s of quranDataset.surahs) {
    for (const a of s.ayahs) {
      if (!juzStartsMap.has(a.juz)) {
        juzStartsMap.set(a.juz, {
          juz: a.juz,
          page: a.page,
          surahNumber: s.number,
          surahName: s.name,
          surahEnglishName: s.englishName,
          ayahNumber: a.nInSurah,
        });
      }
    }
  }
  const juzGroups = groupHizbQuartersByJuz(quarters, Array.from(juzStartsMap.values()));
  assert.equal(juzGroups.length, 30);
  assert.equal(juzGroups[0].entries.length, 8);
  assert.equal(juzGroups[1].startPage, 22);

  // Opening page 1 centers cleanly; dense page 45 uses balanced reading line height
  const fatihahEnriched = quranDataset.surahs[0].ayahs.map((a) => ({
    ...a,
    surahNumber: 1,
    surahName: quranDataset.surahs[0].name,
    surahEnglishName: quranDataset.surahs[0].englishName,
    revelationType: quranDataset.surahs[0].revelationType,
  }));
  const p1Metrics = computeBalancedMushafMetrics(1, fatihahEnriched, 26, false);
  assert.equal(p1Metrics.isCenteredOpeningPage, true);
  assert.ok(p1Metrics.fontSizePx >= 26);

  const p45Ayahs = quranDataset.surahs[1].ayahs
    .filter((a) => a.page === 45)
    .map((a) => ({
      ...a,
      surahNumber: 2,
      surahName: quranDataset.surahs[1].name,
      surahEnglishName: quranDataset.surahs[1].englishName,
      revelationType: quranDataset.surahs[1].revelationType,
    }));
  const p45Metrics = computeBalancedMushafMetrics(45, p45Ayahs, 26, false);
  const p45ZoomedMetrics = computeBalancedMushafMetrics(45, p45Ayahs, 34, false);
  assert.equal(p45Metrics.isCenteredOpeningPage, false);
  assert.ok(p45Metrics.fontSizePx >= 18 && p45Metrics.fontSizePx <= 26);
  assert.ok(p45ZoomedMetrics.fontSizePx > p45Metrics.fontSizePx);
  assert.ok(p45Metrics.lineHeight >= 1.85 && p45Metrics.lineHeight <= 2.25);
});

test('SEO router, dynamic metadata, Schema.org JSON-LD, sitemap.xml, robots.txt, and og-image.png satisfy full SEO standards', () => {
  // 1. Clean URL route parsing & serialization
  assert.deepEqual(parseSeoRoute('/'), { tab: 'home', section: 'home' });
  assert.deepEqual(parseSeoRoute('/quran'), { tab: 'quran', section: 'quran', quranIntent: 'hub' });
  assert.deepEqual(parseSeoRoute('/quran/surah/18'), {
    tab: 'quran',
    section: 'quran_surah',
    quranSurah: 18,
    quranIntent: 'reader',
  });
  assert.deepEqual(parseSeoRoute('/quran/page/45'), {
    tab: 'quran',
    section: 'quran_page',
    quranPage: 45,
    quranIntent: 'reader',
  });
  assert.deepEqual(parseSeoRoute('/qibla'), {
    tab: 'prayer',
    section: 'qibla',
    prayerView: 'qibla',
  });
  assert.equal(buildSeoPath({ tab: 'quran', quranMode: 'reader', quranPage: 45 }), '/quran/page/45');
  assert.equal(buildSeoPath({ tab: 'prayer', prayerView: 'qibla' }), '/qibla');

  // 2. Dynamic SEO metadata length, branding, hreflang, and Schema.org @graph across all sections & locales
  const sections: SeoSectionKey[] = [
    'home',
    'quran',
    'quran_surah',
    'quran_page',
    'quran_favorites',
    'adhkar',
    'tasbih',
    'prayer',
    'qibla',
    'settings',
  ];
  for (const locale of ['ar', 'en'] as const) {
    for (const sec of sections) {
      const meta = resolveRouteSeoMetadata(sec, locale, 'https://rouh.app', {
        surahNumber: 18,
        surahNameAr: 'سورة الكهف',
        surahNameEn: 'Al-Kahf',
        mushafPage: 293,
        cityName: locale === 'ar' ? 'مكة المكرمة' : 'Makkah',
      });
      assert.ok(
        meta.title.length >= 25 && meta.title.length <= 60,
        `Title length out of range (${meta.title.length}) for ${sec}/${locale}: ${meta.title}`
      );
      assert.ok(
        meta.description.length >= 110 && meta.description.length <= 165,
        `Description length out of range (${meta.description.length}) for ${sec}/${locale}: ${meta.description}`
      );
      assert.ok(meta.canonicalUrl.startsWith('https://rouh.app/'));
      assert.equal(meta.alternates.length, 3);
      assert.equal(meta.twitterCard, 'summary_large_image');
      assert.equal(meta.robots.startsWith(sec === 'settings' ? 'noindex' : 'index'), true);

      const graph = (meta.jsonLd['@graph'] as Record<string, unknown>[]) ?? [];
      assert.ok(graph.some((n) => n['@type'] === 'WebApplication'));
      assert.ok(graph.some((n) => n['@type'] === 'WebSite'));
      assert.ok(graph.some((n) => n['@type'] === 'BreadcrumbList'));
      if (sec === 'home') {
        assert.ok(graph.some((n) => n['@type'] === 'FAQPage'));
      }
      if (sec === 'quran_surah' || sec === 'quran_page') {
        assert.ok(graph.some((n) => n['@type'] === 'Chapter'));
      }
    }
  }

  // 3. Static SEO crawler files & OpenGraph card integrity on disk
  const robotsPath = path.resolve(process.cwd(), 'public/robots.txt');
  const sitemapPath = path.resolve(process.cwd(), 'public/sitemap.xml');
  const ogImagePath = path.resolve(process.cwd(), 'public/og-image.png');
  const indexHtmlPath = path.resolve(process.cwd(), 'index.html');

  assert.equal(fs.existsSync(robotsPath), true);
  const robotsContent = fs.readFileSync(robotsPath, 'utf8');
  assert.ok(robotsContent.includes('User-agent: *'));
  assert.ok(robotsContent.includes('Sitemap:'));
  assert.ok(robotsContent.includes('Disallow: /settings'));

  assert.equal(fs.existsSync(sitemapPath), true);
  const sitemapContent = fs.readFileSync(sitemapPath, 'utf8');
  const urlCount = (sitemapContent.match(/<url>/g) ?? []).length;
  assert.equal(urlCount, 120, `Expected 6 core + 114 Surah URLs (120), got ${urlCount}`);
  assert.ok(sitemapContent.includes('/quran/surah/18'));
  assert.ok(sitemapContent.includes('hreflang="ar"'));
  assert.ok(sitemapContent.includes('hreflang="en"'));

  assert.equal(fs.existsSync(ogImagePath), true);
  const ogBytes = fs.readFileSync(ogImagePath);
  assert.ok(ogBytes.length > 20_000, `Expected full-res og-image.png (>20KB), got ${ogBytes.length}`);
  assert.equal(ogBytes[0], 0x89);
  assert.equal(ogBytes[1], 0x50); // 'P'
  assert.equal(ogBytes[2], 0x4e); // 'N'
  assert.equal(ogBytes[3], 0x47); // 'G'

  const indexHtml = fs.readFileSync(indexHtmlPath, 'utf8');
  assert.equal(indexHtml.includes('نور —'), false, 'Stale Noor brand title must not remain in index.html');
  assert.ok(indexHtml.includes('application/ld+json'));
  assert.ok(indexHtml.includes('property="og:image"'));
  assert.ok(indexHtml.includes('name="twitter:image"'));
  assert.ok(indexHtml.includes('rel="canonical"'));
  assert.ok(indexHtml.includes('<noscript>'));
});

test('Hierarchical Back Navigation dispatches modals before selections, subscreens, and tabs (LIFO)', () => {
  const order: string[] = [];
  let unsubTab: () => void = () => {};
  let unsubSub: () => void = () => {};
  let unsubSel: () => void = () => {};
  let unsubModal1: () => void = () => {};
  let unsubModal2: () => void = () => {};

  unsubTab = registerBackHandler(BACK_PRIORITY.TAB, () => {
    order.push('tab');
    unsubTab();
  });
  unsubSub = registerBackHandler(BACK_PRIORITY.SUBSCREEN, () => {
    order.push('subscreen');
    unsubSub();
  });
  unsubSel = registerBackHandler(BACK_PRIORITY.SELECTION, () => {
    order.push('selection');
    unsubSel();
  });
  unsubModal1 = registerBackHandler(BACK_PRIORITY.MODAL, () => {
    order.push('modal1');
    unsubModal1();
  });
  unsubModal2 = registerBackHandler(BACK_PRIORITY.MODAL, () => {
    order.push('modal2');
    unsubModal2();
  });

  // Escape-style minPriority check closes modals and selection first, never tabs
  assert.equal(dispatchBackAction(BACK_PRIORITY.SELECTION), true);
  assert.equal(dispatchBackAction(BACK_PRIORITY.SELECTION), true);
  assert.equal(dispatchBackAction(BACK_PRIORITY.SELECTION), true);
  assert.equal(dispatchBackAction(BACK_PRIORITY.SELECTION), false);

  // Hardware Back unwinds subscreen -> tab -> root (false)
  assert.equal(dispatchBackAction(0), true);
  assert.equal(dispatchBackAction(0), true);
  assert.equal(dispatchBackAction(0), false);

  assert.deepEqual(order, ['modal2', 'modal1', 'selection', 'subscreen', 'tab']);
});

test('WebM and MP4 binary duration patchers inject exact duration so social apps never show 0:00', () => {
  // 1. Synthetic WebM EBML header with Segment -> Info(TimecodeScale=1_000_000) and NO Duration
  const webmBytes = new Uint8Array([
    // Segment ID (0x18538067), unknown size (0x01FFFFFFFFFFFFFF)
    0x18, 0x53, 0x80, 0x67, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff,
    // Info ID (0x1549A966), size 7
    0x15, 0x49, 0xa9, 0x66, 0x87,
    // TimecodeScale (0x2AD7B1), size 3, value 1_000_000 (0x0F4240)
    0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40,
  ]);
  const patchedWebm = new Uint8Array(patchWebmDurationBuffer(webmBytes.buffer, 12_340));
  assert.equal(patchedWebm.length, webmBytes.length + 11);
  // Check Info size updated from 7 (0x87) to 18 (0x92)
  assert.equal(patchedWebm[16], 0x92);
  // Check inserted Duration element ID (0x44 0x89), size 8 (0x88), float64 value 12340
  assert.equal(patchedWebm[24], 0x44);
  assert.equal(patchedWebm[25], 0x89);
  assert.equal(patchedWebm[26], 0x88);
  const patchedMs = new DataView(patchedWebm.buffer).getFloat64(27, false);
  assert.equal(patchedMs, 12_340);

  // 2. Synthetic MP4 moov -> mvhd (v0, timescale=1000, duration=0)
  const mp4Clean = new Uint8Array(8 + 32);
  const cleanDv = new DataView(mp4Clean.buffer);
  cleanDv.setUint32(0, mp4Clean.length, false);
  mp4Clean.set([0x6d, 0x6f, 0x6f, 0x76], 4); // 'moov'
  cleanDv.setUint32(8, 32, false);
  mp4Clean.set([0x6d, 0x76, 0x68, 0x64], 12); // 'mvhd'
  cleanDv.setUint32(16 + 12, 1000, false); // timescale = 1000
  cleanDv.setUint32(16 + 16, 0, false); // duration = 0

  const patchedMp4 = patchMp4DurationBuffer(mp4Clean.buffer, 12_500);
  assert.equal(new DataView(patchedMp4).getUint32(16 + 16, false), 12_500);
});







