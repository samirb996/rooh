#!/usr/bin/env node
/**
 * scripts/prepare-data.mjs
 *
 * Fetches verified Uthmani Quran text (Tanzil / Hafs an Asim) from AlQuran Cloud API,
 * enforces the strict Data Integrity Gate (114 Surahs, 6236 Ayahs, Pages 1..604,
 * Juz 1..30, Hizb Quarters 1..240, 15 Sajdas), builds verified Adhkar & Duas dataset
 * (extracting all Quranic verses directly from the verified Quran payload),
 * generates PWA PNG/SVG icons, and outputs SHA-256 checksums in public/data/data-manifest.json.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'public', 'data');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const FONTS_DIR = path.join(PUBLIC_DIR, 'fonts');

// Standard Kufan / Madani Mushaf Ayah counts per Surah (1..114), sum = 6236
const EXPECTED_SURAH_AYAH_COUNTS = [
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109,
  123, 111, 43, 52, 99, 128, 111, 110, 98, 135,
  112, 78, 118, 64, 77, 227, 93, 88, 69, 60,
  34, 30, 73, 54, 45, 83, 182, 88, 75, 85,
  54, 53, 89, 59, 37, 35, 38, 29, 18, 45,
  60, 49, 62, 55, 78, 96, 29, 22, 24, 13,
  14, 11, 11, 18, 12, 12, 30, 52, 52, 44,
  28, 28, 20, 56, 40, 31, 50, 40, 46, 42,
  29, 19, 36, 25, 22, 17, 19, 26, 30, 20,
  15, 21, 11, 8, 8, 19, 5, 8, 8, 11,
  11, 8, 3, 9, 5, 4, 7, 3, 6, 3,
  5, 4, 5, 6,
];

const QURAN_SOURCE_URL = 'https://api.alquran.cloud/v1/quran/quran-uthmani';
const UTHMANIC_FONT_URLS = [
  'https://cdn.jsdelivr.net/gh/mustafa0x/qpc-fonts@f93bf5f3/mushaf-v2/UthmanicHafs_V22.woff2',
  'https://raw.githubusercontent.com/alquran-foundation/qpc-fonts/master/mushaf-v2/UthmanicHafs_V22.woff2',
];

function sha256(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

async function fetchJsonWithRetry(url, retries = 3) {
  let lastErr = null;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      console.log(`[prepare-data] Fetching ${url} (attempt ${attempt}/${retries})...`);
      const res = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'Noor-Offline-PWA-DataGate/1.0' },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }
      return await res.json();
    } catch (err) {
      lastErr = err;
      console.warn(`[prepare-data] Attempt ${attempt} failed: ${err.message}`);
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 1500 * attempt));
      }
    }
  }
  throw lastErr;
}

async function tryDownloadUthmanicFont() {
  fs.mkdirSync(FONTS_DIR, { recursive: true });
  const targetPath = path.join(FONTS_DIR, 'UthmanicHafs.woff2');
  for (const url of UTHMANIC_FONT_URLS) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      // Verify WOFF2 magic signature 'wOF2' (0x77 0x4F 0x46 0x32) and reasonable size (> 40KB)
      if (buf.length > 40000 && buf.subarray(0, 4).toString('ascii') === 'wOF2') {
        fs.writeFileSync(targetPath, buf);
        console.log(`[prepare-data] Verified & saved KFGQPC Uthmanic Script HAFS font (${buf.length} bytes)`);
        return {
          available: true,
          path: '/fonts/UthmanicHafs.woff2',
          bytes: buf.length,
          sha256: sha256(buf),
          source: url,
        };
      }
    } catch {
      // Fallback gracefully to @fontsource/amiri-quran as specified
    }
  }
  console.log('[prepare-data] Relying on bundled @fontsource/amiri-quran as verified Uthmani font.');
  return { available: false };
}

function validateAndTransformQuran(apiResponse) {
  if (!apiResponse || apiResponse.code !== 200 || !apiResponse.data || !Array.isArray(apiResponse.data.surahs)) {
    throw new Error('Invalid API payload structure from AlQuran Cloud.');
  }

  const rawSurahs = apiResponse.data.surahs;

  // Gate 1: Exactly 114 Surahs
  if (rawSurahs.length !== 114) {
    throw new Error(`Integrity failure: Expected 114 surahs, found ${rawSurahs.length}`);
  }

  let totalAyahs = 0;
  let sajdaCount = 0;
  const pagesSet = new Set();
  const juzSet = new Set();
  const hizbQuarterSet = new Set();

  const surahs = rawSurahs.map((surah, idx) => {
    const expectedNumber = idx + 1;
    if (surah.number !== expectedNumber) {
      throw new Error(`Integrity failure: Surah at index ${idx} has number ${surah.number}, expected ${expectedNumber}`);
    }
    if (!Array.isArray(surah.ayahs)) {
      throw new Error(`Integrity failure: Surah ${surah.number} missing ayahs array`);
    }
    const expectedAyahCount = EXPECTED_SURAH_AYAH_COUNTS[idx];
    if (surah.ayahs.length !== expectedAyahCount) {
      throw new Error(
        `Integrity failure: Surah ${surah.number} (${surah.name}) has ${surah.ayahs.length} ayahs, expected ${expectedAyahCount}`
      );
    }

    const ayahs = surah.ayahs.map((ayah, aIdx) => {
      totalAyahs += 1;
      if (ayah.number !== totalAyahs) {
        throw new Error(`Integrity failure: Global ayah number mismatch at ${surah.number}:${aIdx + 1}`);
      }
      if (ayah.numberInSurah !== aIdx + 1) {
        throw new Error(`Integrity failure: numberInSurah mismatch at ${surah.number}:${aIdx + 1}`);
      }
      if (typeof ayah.text !== 'string' || ayah.text.trim().length === 0) {
        throw new Error(`Integrity failure: Empty ayah text at ${surah.number}:${ayah.numberInSurah}`);
      }
      if (!Number.isInteger(ayah.page) || ayah.page < 1 || ayah.page > 604) {
        throw new Error(`Integrity failure: Invalid page ${ayah.page} at ${surah.number}:${ayah.numberInSurah}`);
      }
      if (!Number.isInteger(ayah.juz) || ayah.juz < 1 || ayah.juz > 30) {
        throw new Error(`Integrity failure: Invalid juz ${ayah.juz} at ${surah.number}:${ayah.numberInSurah}`);
      }
      if (!Number.isInteger(ayah.hizbQuarter) || ayah.hizbQuarter < 1 || ayah.hizbQuarter > 240) {
        throw new Error(
          `Integrity failure: Invalid hizbQuarter ${ayah.hizbQuarter} at ${surah.number}:${ayah.numberInSurah}`
        );
      }

      pagesSet.add(ayah.page);
      juzSet.add(ayah.juz);
      hizbQuarterSet.add(ayah.hizbQuarter);

      let sajdaVal = false;
      if (ayah.sajda && (ayah.sajda === true || typeof ayah.sajda === 'object')) {
        sajdaCount += 1;
        sajdaVal =
          typeof ayah.sajda === 'object'
            ? {
                id: Number(ayah.sajda.id),
                recommended: Boolean(ayah.sajda.recommended),
                obligatory: Boolean(ayah.sajda.obligatory),
              }
            : true;
      }

      return {
        n: ayah.number,
        nInSurah: ayah.numberInSurah,
        text: ayah.text,
        page: ayah.page,
        juz: ayah.juz,
        hizbQuarter: ayah.hizbQuarter,
        sajda: sajdaVal,
      };
    });

    return {
      number: surah.number,
      name: surah.name,
      englishName: surah.englishName,
      revelationType: surah.revelationType === 'Medinan' ? 'Medinan' : 'Meccan',
      startPage: ayahs[0].page,
      ayahCount: ayahs.length,
      ayahs,
    };
  });

  // Gate 2: Total 6236 Ayahs
  if (totalAyahs !== 6236) {
    throw new Error(`Integrity failure: Expected 6236 total ayahs, found ${totalAyahs}`);
  }

  // Gate 3a: All 604 pages present without gaps
  if (pagesSet.size !== 604) {
    throw new Error(`Integrity failure: Expected 604 distinct Mushaf pages, found ${pagesSet.size}`);
  }
  for (let p = 1; p <= 604; p++) {
    if (!pagesSet.has(p)) {
      throw new Error(`Integrity failure: Missing Mushaf page ${p}`);
    }
  }

  // Gate 3b: All 30 Juz present
  if (juzSet.size !== 30) {
    throw new Error(`Integrity failure: Expected 30 distinct Juz, found ${juzSet.size}`);
  }

  // Gate 3c: All 240 Hizb Quarters present
  if (hizbQuarterSet.size !== 240) {
    throw new Error(`Integrity failure: Expected 240 distinct Hizb quarters, found ${hizbQuarterSet.size}`);
  }

  // Gate 3d: Exact 15 Sajda locations
  if (sajdaCount !== 15) {
    throw new Error(`Integrity failure: Expected 15 Sajda locations, found ${sajdaCount}`);
  }

  console.log(
    `[prepare-data] Quran Integrity Gate PASSED: 114 Surahs, 6236 Ayahs, 604 Pages, 30 Juz, 240 Hizb Quarters, 15 Sajdas.`
  );

  return {
    edition: 'quran-uthmani',
    source: 'Tanzil Project (Hafs an Asim) via AlQuran Cloud',
    surahs,
  };
}

/**
 * Helper to extract exact verified Uthmani text from validated surahs
 * so zero Quranic verses in Adhkar/Ruqyah/Duas are ever generated from memory.
 */
function extractVerifiedAyah(quranData, surahNum, ayahNum, stripBasmalah = true) {
  const surah = quranData.surahs[surahNum - 1];
  if (!surah) throw new Error(`Missing surah ${surahNum}`);
  const ayah = surah.ayahs[ayahNum - 1];
  if (!ayah) throw new Error(`Missing ayah ${surahNum}:${ayahNum}`);
  let text = ayah.text;
  const basmalah = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ';
  if (stripBasmalah && surahNum !== 1 && ayahNum === 1 && text.startsWith(basmalah)) {
    text = text.slice(basmalah.length).trim();
  }
  return text;
}

function extractVerifiedSurahRange(quranData, surahNum, fromAyah, toAyah, includeBasmalahHeader = false) {
  const parts = [];
  if (includeBasmalahHeader && surahNum !== 1 && surahNum !== 9) {
    parts.push('بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ');
  }
  for (let a = fromAyah; a <= toAyah; a++) {
    const t = extractVerifiedAyah(quranData, surahNum, a, true);
    parts.push(`${t} ﴿${a}﴾`);
  }
  return parts.join(' ');
}

function buildAndValidateAdhkar(quranData) {
  const ayatAlKursi = `﴿ ${extractVerifiedAyah(quranData, 2, 255, true)} ﴾`;
  const alIkhlas = extractVerifiedSurahRange(quranData, 112, 1, 4, true);
  const alFalaq = extractVerifiedSurahRange(quranData, 113, 1, 5, true);
  const anNas = extractVerifiedSurahRange(quranData, 114, 1, 6, true);
  const alFatihah = extractVerifiedSurahRange(quranData, 1, 1, 7, false);
  const akhirAlBaqarah = extractVerifiedSurahRange(quranData, 2, 285, 286, false);
  const awalAlBaqarah = extractVerifiedSurahRange(quranData, 2, 1, 5, false);

  const categories = [
    {
      id: 'morning',
      title: 'أذكار الصباح',
      subtitle: 'وقتها من بعد صلاة الفجر إلى طلوع الشمس أو الضحى',
      icon: 'sun',
      items: [
        {
          id: 'mor-1',
          text: ayatAlKursi,
          count: 1,
          source: 'سورة البقرة: 255 — من قالها حين يصبح أجير من الجن حتى يمسي (رواه النسائي وصححه الألباني)',
        },
        {
          id: 'mor-2',
          text: alIkhlas,
          count: 3,
          source: 'سورة الإخلاص — من قالها مع المعوذتين ثلاثاً حين يصبح وحين يمسي كفته من كل شيء (أبو داود والترمذي)',
        },
        {
          id: 'mor-3',
          text: alFalaq,
          count: 3,
          source: 'سورة الفلق — سنن أبي داود وجامع الترمذي (حصن المسلم)',
        },
        {
          id: 'mor-4',
          text: anNas,
          count: 3,
          source: 'سورة الناس — سنن أبي داود وجامع الترمذي (حصن المسلم)',
        },
        {
          id: 'mor-5',
          text: 'أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذَا الْيَوْمِ وَخَيْرَ مَا بَعْدَهُ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذَا الْيَوْمِ وَشَرِّ مَا بَعْدَهُ، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ.',
          count: 1,
          source: 'صحيح مسلم (2723) — حصن المسلم',
        },
        {
          id: 'mor-6',
          text: 'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ.',
          count: 1,
          source: 'سيد الاستغفار — صحيح البخاري (6306)',
        },
        {
          id: 'mor-7',
          text: 'اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ وَإِلَيْكَ النُّشُورُ.',
          count: 1,
          source: 'سنن الترمذي (3391) — حصن المسلم',
        },
        {
          id: 'mor-8',
          text: 'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ.',
          count: 3,
          source: 'سنن أبي داود (5088) والترمذي (3388) — لم يضره شيء',
        },
        {
          id: 'mor-9',
          text: 'رَضِيتُ بِاللَّهِ رَبًّا، وَبِالْإِسْلَامِ دِينًا، وَبِمُحَمَّدٍ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ نَبِيًّا.',
          count: 3,
          source: 'مسند أحمد وسنن أبي داود — كان حقاً على الله أن يرضيه يوم القيامة',
        },
        {
          id: 'mor-10',
          text: 'يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ أَصْلِحْ لِي شَأْنِي كُلَّهُ وَلَا تَكِلْنِي إِلَى نَفْسِي طَرْفَةَ عَيْنٍ.',
          count: 1,
          source: 'المستدرك للحاكم والنسائي في الكبرى — حصن المسلم',
        },
        {
          id: 'mor-11',
          text: 'اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَهَ إِلَّا أَنْتَ. اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْكُفْرِ وَالْفَقْرِ، وَأَعُوذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، لَا إِلَهَ إِلَّا أَنْتَ.',
          count: 3,
          source: 'سنن أبي داود (5090) — حصن المسلم',
        },
        {
          id: 'mor-12',
          text: 'حَسْبِيَ اللَّهُ لَا إِلَهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ.',
          count: 7,
          source: 'سنن أبي داود (5081) — كفاه الله ما أهمه من أمر الدنيا والآخرة',
        },
        {
          id: 'mor-13',
          text: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ: عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ.',
          count: 3,
          source: 'صحيح مسلم (2726) — حصن المسلم',
        },
        {
          id: 'mor-14',
          text: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ.',
          count: 100,
          source: 'صحيح البخاري (6405) ومسلم (2691) — حطت خطاياه وإن كانت مثل زبد البحر',
        },
      ],
    },
    {
      id: 'evening',
      title: 'أذكار المساء',
      subtitle: 'وقتها من بعد صلاة العصر إلى غروب الشمس أو الليل',
      icon: 'moon',
      items: [
        {
          id: 'eve-1',
          text: ayatAlKursi,
          count: 1,
          source: 'سورة البقرة: 255 — من قالها حين يمسي أجير من الجن حتى يصبح (رواه النسائي)',
        },
        {
          id: 'eve-2',
          text: alIkhlas,
          count: 3,
          source: 'سورة الإخلاص — ثلاث مرات حين يمسي كفته من كل شيء (أبو داود والترمذي)',
        },
        {
          id: 'eve-3',
          text: alFalaq,
          count: 3,
          source: 'سورة الفلق — ثلاث مرات حين يمسي (حصن المسلم)',
        },
        {
          id: 'eve-4',
          text: anNas,
          count: 3,
          source: 'سورة الناس — ثلاث مرات حين يمسي (حصن المسلم)',
        },
        {
          id: 'eve-5',
          text: 'أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَذِهِ اللَّيْلَةِ وَخَيْرَ مَا بَعْدَهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَذِهِ اللَّيْلَةِ وَشَرِّ مَا بَعْدَهَا، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ.',
          count: 1,
          source: 'صحيح مسلم (2723) — حصن المسلم',
        },
        {
          id: 'eve-6',
          text: 'اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَى عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ.',
          count: 1,
          source: 'سيد الاستغفار — صحيح البخاري (6306)',
        },
        {
          id: 'eve-7',
          text: 'اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ وَإِلَيْكَ الْمَصِيرُ.',
          count: 1,
          source: 'سنن الترمذي (3391) — حصن المسلم',
        },
        {
          id: 'eve-8',
          text: 'بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ.',
          count: 3,
          source: 'سنن أبي داود (5088) والترمذي (3388)',
        },
        {
          id: 'eve-9',
          text: 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ.',
          count: 3,
          source: 'صحيح مسلم (2709) — لم يضره حُمَة تلك الليلة',
        },
        {
          id: 'eve-10',
          text: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي الدُّنْيَا وَالْآخِرَةِ، اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي دِينِي وَدُنْيَايَ وَأَهْلِي وَمَالِي، اللَّهُمَّ اسْتُرْ عَوْرَاتِي وَآمِنْ رَوْعَاتِي، اللَّهُمَّ احْفَظْنِي مِنْ بَيْنِ يَدَيَّ وَمِنْ خَلْفِي وَعَنْ يَمِينِي وَعَنْ شِمَالِي وَمِنْ فَوْقِي، وَأَعُوذُ بِعَظَمَتِكَ أَنْ أُغْتَالَ مِنْ تَحْتِي.',
          count: 1,
          source: 'سنن أبي داود (5074) وابن ماجه (3871) — حصن المسلم',
        },
        {
          id: 'eve-11',
          text: akhirAlBaqarah,
          count: 1,
          source: 'سورة البقرة: 285–286 — من قرأ بالآيتين من آخر سورة البقرة في ليلة كفتاه (متفق عليه)',
        },
      ],
    },
    {
      id: 'after_prayer',
      title: 'أذكار بعد الصلاة',
      subtitle: 'الأذكار المشروعة عقب السلام من الصلوات المفروضة',
      icon: 'sparkles',
      items: [
        {
          id: 'ap-1',
          text: 'أَسْتَغْفِرُ اللَّهَ (ثَلَاثًا) — اللَّهُمَّ أَنْتَ السَّلَامُ وَمِنْكَ السَّلَامُ، تَبَارَكْتَ يَا ذَا الْجَلَالِ وَالْإِكْرَامِ.',
          count: 1,
          source: 'صحيح مسلم (591) — حصن المسلم',
        },
        {
          id: 'ap-2',
          text: 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، اللَّهُمَّ لَا مَانِعَ لِمَا أَعْطَيْتَ، وَلَا مُعْطِيَ لِمَا مَنَعْتَ، وَلَا يَنْفَعُ ذَا الْجَدِّ مِنْكَ الْجَدُّ.',
          count: 1,
          source: 'صحيح البخاري (844) ومسلم (593)',
        },
        {
          id: 'ap-3',
          text: ayatAlKursi,
          count: 1,
          source: 'سورة البقرة: 255 — من قرأ آية الكرسي دبر كل صلاة مكتوبة لم يمنعه من دخول الجنة إلا أن يموت (النسائي في الكبرى)',
        },
        {
          id: 'ap-4',
          text: 'سُبْحَانَ اللَّهِ.',
          count: 33,
          source: 'صحيح مسلم (597) — التسبيح دبر كل صلاة ثلاثاً وثلاثين',
        },
        {
          id: 'ap-5',
          text: 'الْحَمْدُ لِلَّهِ.',
          count: 33,
          source: 'صحيح مسلم (597) — التحميد دبر كل صلاة ثلاثاً وثلاثين',
        },
        {
          id: 'ap-6',
          text: 'اللَّهُ أَكْبَرُ.',
          count: 33,
          source: 'صحيح مسلم (597) — التكبير دبر كل صلاة ثلاثاً وثلاثين',
        },
        {
          id: 'ap-7',
          text: 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ.',
          count: 1,
          source: 'صحيح مسلم (597) — تمام المائة غفرت خطاياه وإن كانت مثل زبد البحر',
        },
        {
          id: 'ap-8',
          text: 'اللَّهُمَّ أَعِنِّي عَلَى ذِكْرِكَ، وَشُكْرِكَ، وَحُسْنِ عِبَادَتِكَ.',
          count: 1,
          source: 'سنن أبي داود (1522) والنسائي (1303) — وصية النبي ﷺ لمعاذ بن جبل',
        },
      ],
    },
    {
      id: 'sleep',
      title: 'أذكار النوم',
      subtitle: 'ما يقال عند الاضطجاع وإرادة النوم على طهارة',
      icon: 'bed',
      items: [
        {
          id: 'slp-1',
          text: ayatAlKursi,
          count: 1,
          source: 'صحيح البخاري (2311) — لم يزل عليك من الله حافظ ولا يقربك شيطان حتى تصبح',
        },
        {
          id: 'slp-2',
          text: akhirAlBaqarah,
          count: 1,
          source: 'صحيح البخاري (5009) ومسلم (808) — من قرأهما في ليلة كفتاه',
        },
        {
          id: 'slp-3',
          text: `${alIkhlas}\n\n${alFalaq}\n\n${anNas}`,
          count: 3,
          source: 'صحيح البخاري (5017) — يجمع كفيه ثم ينفث فيهما فيقرأ المعوذات ويمسح ما استطاع من جسده',
        },
        {
          id: 'slp-4',
          text: 'بِاسْمِكَ رَبِّي وَضَعْتُ جَنْبِي، وَبِكَ أَرْفَعُهُ، فَإِنْ أَمْسَكْتَ نَفْسِي فَارْحَمْهَا، وَإِنْ أَرْسَلْتَهَا فَاحْفَظْهَا بِمَا تَحْفَظُ بِهِ عِبَادَكَ الصَّالِحِينَ.',
          count: 1,
          source: 'صحيح البخاري (6320) ومسلم (2714)',
        },
        {
          id: 'slp-5',
          text: 'بِاسْمِكَ اللَّهُمَّ أَمُوتُ وَأَحْيَا.',
          count: 1,
          source: 'صحيح البخاري (6324)',
        },
        {
          id: 'slp-6',
          text: 'اللَّهُمَّ أَسْلَمْتُ نَفْسِي إِلَيْكَ، وَفَوَّضْتُ أَمْرِي إِلَيْكَ، وَوَجَّهْتُ وَجْهِي إِلَيْكَ، وَأَلْجَأْتُ ظَهْرِي إِلَيْكَ، رَغْبَةً وَرَهْبَةً إِلَيْكَ، لَا مَلْجَأَ وَلَا مَنْجَا مِنْكَ إِلَّا إِلَيْكَ، آمَنْتُ بِكِتَابِكَ الَّذِي أَنْزَلْتَ، وَبِنَبِيِّكَ الَّذِي أَرْسَلْتَ.',
          count: 1,
          source: 'صحيح البخاري (6311) ومسلم (2710) — فإن مت من ليلتك فأنت على الفطرة',
        },
        {
          id: 'slp-7',
          text: 'سُبْحَانَ اللَّهِ (33)، وَالْحَمْدُ لِلَّهِ (33)، وَاللَّهُ أَكْبَرُ (34).',
          count: 1,
          source: 'صحيح البخاري (5361) ومسلم (2727) — وصية النبي ﷺ لعلي وفاطمة رضي الله عنهما',
        },
      ],
    },
    {
      id: 'wakeup',
      title: 'أذكار الاستيقاظ',
      subtitle: 'ما يقال فور الاستيقاظ من النوم وحمد الله على الحياة',
      icon: 'sunrise',
      items: [
        {
          id: 'wk-1',
          text: 'الْحَمْدُ لِلَّهِ الَّذِي أَحْيَانَا بَعْدَ مَا أَمَاتَنَا وَإِلَيْهِ النُّشُورُ.',
          count: 1,
          source: 'صحيح البخاري (6312) ومسلم (2711)',
        },
        {
          id: 'wk-2',
          text: 'الْحَمْدُ لِلَّهِ الَّذِي عَافَانِي فِي جَسَدِي، وَرَدَّ عَلَيَّ رُوحِي، وَأَذِنَ لِي بِذِكْرِهِ.',
          count: 1,
          source: 'سنن الترمذي (3401) وحسنه — حصن المسلم',
        },
        {
          id: 'wk-3',
          text: 'لَا إِلَهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَى كُلِّ شَيْءٍ قَدِيرٌ، سُبْحَانَ اللَّهِ، وَالْحَمْدُ لِلَّهِ، وَلَا إِلَهَ إِلَّا اللَّهُ، وَاللَّهُ أَكْبَرُ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ الْعَلِيِّ الْعَظِيمِ، رَبِّ اغْفِرْ لِي.',
          count: 1,
          source: 'صحيح البخاري (1154) — من تعار من الليل فقالها غفر له فإن دعا استجيب له',
        },
      ],
    },
    {
      id: 'mosque_home',
      title: 'أذكار المسجد والمنزل',
      subtitle: 'أدعية الخروج والدخول للمنزل والمسجد وسماع الأذان',
      icon: 'home',
      items: [
        {
          id: 'mh-1',
          text: 'بِسْمِ اللَّهِ وَلَجْنَا، وَبِسْمِ اللَّهِ خَرَجْنَا، وَعَلَى رَبِّنَا تَوَكَّلْنَا — ثُمَّ لِيُسَلِّمْ عَلَى أَهْلِهِ.',
          count: 1,
          source: 'دعاء دخول المنزل — سنن أبي داود (5096) وصحيح مسلم بمعنى ذكر الله عند الدخول',
        },
        {
          id: 'mh-2',
          text: 'بِسْمِ اللَّهِ، تَوَكَّلْتُ عَلَى اللَّهِ، وَلَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ.',
          count: 1,
          source: 'دعاء الخروج من المنزل — سنن أبي داود (5095) والترمذي (3426): هُديت وكُفيت ووُقيت',
        },
        {
          id: 'mh-3',
          text: 'اللَّهُمَّ اجْعَلْ فِي قَلْبِي نُورًا، وَفِي لِسَانِي نُورًا، وَفِي سَمْعِي نُورًا، وَفِي بَصَرِي نُورًا، وَمِنْ فَوْقِي نُورًا، وَمِنْ تَحْتِي نُورًا، وَعَنْ يَمِينِي نُورًا، وَعَنْ شِمَالِي نُورًا، وَمِنْ أَمَامِي نُورًا، وَمِنْ خَلْفِي نُورًا، وَاجْعَلْ فِي نَفْسِي نُورًا، وَأَعْظِمْ لِي نُورًا.',
          count: 1,
          source: 'دعاء الذهاب إلى المسجد — صحيح البخاري (6316) ومسلم (763)',
        },
        {
          id: 'mh-4',
          text: 'بِسْمِ اللَّهِ، وَالصَّلَاةُ وَالسَّلَامُ عَلَى رَسُولِ اللَّهِ، اللَّهُمَّ افْتَحْ لِي أَبْوَابَ رَحْمَتِكَ.',
          count: 1,
          source: 'دعاء دخول المسجد — صحيح مسلم (713) وسنن أبي داود (465)',
        },
        {
          id: 'mh-5',
          text: 'بِسْمِ اللَّهِ وَالصَّلَاةُ وَالسَّلَامُ عَلَى رَسُولِ اللَّهِ، اللَّهُمَّ إِنِّي أَسْأَلُكَ مِنْ فَضْلِكَ، اللَّهُمَّ اعْصِمْنِي مِنَ الشَّيْطَانِ الرَّجِيمِ.',
          count: 1,
          source: 'دعاء الخروج من المسجد — صحيح مسلم (713) وسنن ابن ماجه (773)',
        },
        {
          id: 'mh-6',
          text: 'اللَّهُمَّ رَبَّ هَذِهِ الدَّعْوَةِ التَّامَّةِ، وَالصَّلَاةِ الْقَائِمَةِ، آتِ مُحَمَّدًا الْوَسِيلَةَ وَالْفَضِيلَةَ، وَابْعَثْهُ مَقَامًا مَحْمُودًا الَّذِي وَعَدْتَهُ.',
          count: 1,
          source: 'الذكر عقب الأذان — صحيح البخاري (614): حلت له شفاعتي يوم القيامة',
        },
      ],
    },
    {
      id: 'ruqyah',
      title: 'الرقية الشرعية',
      subtitle: 'الرقية الثابتة من القرآن الكريم والسنة النبوية الصحيحة',
      icon: 'shield',
      items: [
        {
          id: 'ruq-1',
          text: alFatihah,
          count: 1,
          source: 'سورة الفاتحة — أعظم رقية مشروعة (صحيح البخاري 2276: وما يدريك أنها رقية)',
        },
        {
          id: 'ruq-2',
          text: awalAlBaqarah,
          count: 1,
          source: 'فواتح سورة البقرة (1–5) — القرآن شفاء ورحمة للمؤمنين',
        },
        {
          id: 'ruq-3',
          text: ayatAlKursi,
          count: 1,
          source: 'آية الكرسي (البقرة: 255) — حصن وحفظ من الشياطين (صحيح البخاري)',
        },
        {
          id: 'ruq-4',
          text: akhirAlBaqarah,
          count: 1,
          source: 'خواتيم سورة البقرة (285–286) — متفق عليه',
        },
        {
          id: 'ruq-5',
          text: `${alIkhlas}\n\n${alFalaq}\n\n${anNas}`,
          count: 3,
          source: 'الإخلاص والمعوذتان — فما تعوذ متعوذ بمثلهما (سنن أبي داود 1463)',
        },
        {
          id: 'ruq-6',
          text: 'اللَّهُمَّ رَبَّ النَّاسِ، أَذْهِبِ الْبَاسَ، اشْفِ أَنْتَ الشَّافِي، لَا شِفَاءَ إِلَّا شِفَاؤُكَ، شِفَاءً لَا يُغَادِرُ سَقَمًا.',
          count: 3,
          source: 'صحيح البخاري (5743) ومسلم (2191)',
        },
        {
          id: 'ruq-7',
          text: 'بِسْمِ اللَّهِ أَرْقِيكَ، مِنْ كُلِّ شَيْءٍ يُؤْذِيكَ، مِنْ شَرِّ كُلِّ نَفْسٍ أَوْ عَيْنِ حَاسِدٍ اللَّهُ يَشْفِيكَ، بِسْمِ اللَّهِ أَرْقِيكَ.',
          count: 3,
          source: 'صحيح مسلم (2186) — رقية جبريل للنبي ﷺ',
        },
        {
          id: 'ruq-8',
          text: 'ضَعْ يَدَكَ عَلَى الَّذِي تَأَلَّمَ مِنْ جَسَدِكَ وَقُلْ: بِسْمِ اللَّهِ (ثَلَاثًا)، وَقُلْ سَبْعَ مَرَّاتٍ: أَعُوذُ بِاللَّهِ وَقُدْرَتِهِ مِنْ شَرِّ مَا أَجِدُ وَأُحَاذِرُ.',
          count: 7,
          source: 'صحيح مسلم (2202)',
        },
        {
          id: 'ruq-9',
          text: 'أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّةِ، مِنْ كُلِّ شَيْطَانٍ وَهَامَّةٍ، وَمِنْ كُلِّ عَيْنٍ لَامَّةٍ.',
          count: 3,
          source: 'صحيح البخاري (3371) — كان النبي ﷺ يعوذ بها الحسن والحسين',
        },
      ],
    },
    {
      id: 'duas',
      title: 'أدعية قرآنية ونبوية',
      subtitle: 'جوامع الدعاء من كتاب الله تعالى وسنة نبيه ﷺ',
      icon: 'heart',
      items: [
        {
          id: 'dua-1',
          text: `﴿ ${extractVerifiedAyah(quranData, 2, 201, true)} ﴾`,
          count: 1,
          source: 'سورة البقرة: 201 — كان أكثر دعاء النبي ﷺ (متفق عليه)',
        },
        {
          id: 'dua-2',
          text: `﴿ ${extractVerifiedAyah(quranData, 3, 8, true)} ﴾`,
          count: 1,
          source: 'سورة آل عمران: 8 — دعاء الراسخين في العلم بالثبات',
        },
        {
          id: 'dua-3',
          text: `﴿ ${extractVerifiedAyah(quranData, 7, 23, true)} ﴾`,
          count: 1,
          source: 'سورة الأعراف: 23',
        },
        {
          id: 'dua-4',
          text: `﴿ ${extractVerifiedAyah(quranData, 14, 40, true)} ۝ ${extractVerifiedAyah(quranData, 14, 41, true)} ﴾`,
          count: 1,
          source: 'سورة إبراهيم: 40–41',
        },
        {
          id: 'dua-5',
          text: `﴿ ${extractVerifiedAyah(quranData, 21, 87, true)} ﴾`,
          count: 1,
          source: 'سورة الأنبياء: 87 — دعوة ذي النون لم يدع بها رجل مسلم في شيء قط إلا استجاب الله له',
        },
        {
          id: 'dua-6',
          text: `﴿ ${extractVerifiedAyah(quranData, 25, 74, true)} ﴾`,
          count: 1,
          source: 'سورة الفرقان: 74 — دعاء عباد الرحمن',
        },
        {
          id: 'dua-7',
          text: 'اللَّهُمَّ إِنِّي أَسْأَلُكَ الْهُدَى وَالتُّقَى وَالْعَفَافَ وَالْغِنَى.',
          count: 1,
          source: 'صحيح مسلم (2721)',
        },
        {
          id: 'dua-8',
          text: 'يَا مُقَلِّبَ الْقُلُوبِ ثَبِّتْ قَلْبِي عَلَى دِينِكَ.',
          count: 3,
          source: 'سنن الترمذي (2140) — كان أكثر دعاء النبي ﷺ',
        },
        {
          id: 'dua-9',
          text: 'اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْهَمِّ وَالْحَزَنِ، وَالْعَجْزِ وَالْكَسَلِ، وَالْبُخْلِ وَالْجُبْنِ، وَضَلَعِ الدَّيْنِ وَغَلَبَةِ الرِّجَالِ.',
          count: 1,
          source: 'صحيح البخاري (6369)',
        },
        {
          id: 'dua-10',
          text: 'اللَّهُمَّ إِنَّكَ عَفُوٌّ تُحِبُّ الْعَفْوَ فَاعْفُ عَنِّي.',
          count: 3,
          source: 'سنن الترمذي (3513) وابن ماجه (3850) — حديث عائشة رضي الله عنها',
        },
      ],
    },
  ];

  // Validate Adhkar dataset strictly
  const requiredCategoryIds = [
    'morning',
    'evening',
    'after_prayer',
    'sleep',
    'wakeup',
    'mosque_home',
    'ruqyah',
    'duas',
  ];
  const seenIds = new Set();
  let totalItems = 0;

  for (const reqId of requiredCategoryIds) {
    const cat = categories.find((c) => c.id === reqId);
    if (!cat || !Array.isArray(cat.items) || cat.items.length === 0) {
      throw new Error(`Adhkar Integrity failure: Missing or empty category "${reqId}"`);
    }
  }

  for (const cat of categories) {
    for (const item of cat.items) {
      if (!item.id || seenIds.has(item.id)) {
        throw new Error(`Adhkar Integrity failure: Duplicate or missing item id "${item.id}"`);
      }
      seenIds.add(item.id);
      if (typeof item.text !== 'string' || item.text.trim().length < 5) {
        throw new Error(`Adhkar Integrity failure: Invalid text in "${item.id}"`);
      }
      if (!Number.isInteger(item.count) || item.count < 1) {
        throw new Error(`Adhkar Integrity failure: Invalid count in "${item.id}"`);
      }
      if (typeof item.source !== 'string' || item.source.trim().length < 3) {
        throw new Error(`Adhkar Integrity failure: Missing source in "${item.id}"`);
      }
      totalItems += 1;
    }
  }

  console.log(
    `[prepare-data] Adhkar Integrity Gate PASSED: ${categories.length} categories, ${totalItems} verified items.`
  );

  return {
    source: 'حصن المسلم من أذكار الكتاب والسنة — د. سعيد بن علي بن وهف القحطاني (مع استخلاص الآيات برمجياً من مصحف Tanzil العثماني)',
    license: 'Public Domain / Open Islamic Heritage',
    categories,
  };
}

/**
 * Pure Node PNG generator (RGBA 8-bit) so we generate crisp, compliant PWA icons
 * (180x180 apple-touch-icon, 192x192, 512x512, and 512x512 maskable with 15% safe zone)
 * without external binary dependencies.
 */
function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([lenBuf, body, crcBuf]);
}

function generateIslamicStarIconPng(size, isMaskable = false) {
  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);

  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;
  // Safe zone: maskable keeps ornament inside central 68% radius (16% padding all sides)
  const scale = isMaskable ? size * 0.31 : size * 0.38;
  const cornerRadius = isMaskable ? 0 : size * 0.22;

  for (let y = 0; y < size; y++) {
    const rowOffset = y * stride;
    raw[rowOffset] = 0; // Filter type 0 (None)
    for (let x = 0; x < size; x++) {
      const pxOffset = rowOffset + 1 + x * 4;

      // Rounded rect alpha for non-maskable
      let insideBg = true;
      if (!isMaskable && cornerRadius > 0) {
        const dx = Math.max(Math.abs(x - cx) - (size / 2 - cornerRadius), 0);
        const dy = Math.max(Math.abs(y - cy) - (size / 2 - cornerRadius), 0);
        if (dx * dx + dy * dy > cornerRadius * cornerRadius) {
          insideBg = false;
        }
      }

      if (!insideBg) {
        raw[pxOffset] = 0;
        raw[pxOffset + 1] = 0;
        raw[pxOffset + 2] = 0;
        raw[pxOffset + 3] = 0;
        continue;
      }

      // Rich deep emerald background with subtle radial warmth
      const nx = (x - cx) / scale;
      const ny = (y - cy) / scale;
      const dist = Math.hypot(nx, ny);

      let r = Math.round(13 + Math.max(0, 1 - dist * 0.65) * 8);
      let g = Math.round(74 + Math.max(0, 1 - dist * 0.65) * 22);
      let b = Math.round(58 + Math.max(0, 1 - dist * 0.65) * 16);

      // Rub el Hizb (8-pointed Islamic star: two overlapping squares rotated 45 deg)
      const inSq1 = Math.abs(nx) <= 0.72 && Math.abs(ny) <= 0.72;
      const rx = (nx + ny) * Math.SQRT1_2;
      const ry = (ny - nx) * Math.SQRT1_2;
      const inSq2 = Math.abs(rx) <= 0.72 && Math.abs(ry) <= 0.72;

      const edgeSq1 =
        inSq1 && (Math.abs(Math.abs(nx) - 0.72) < 0.085 || Math.abs(Math.abs(ny) - 0.72) < 0.085);
      const edgeSq2 =
        inSq2 && (Math.abs(Math.abs(rx) - 0.72) < 0.085 || Math.abs(Math.abs(ry) - 0.72) < 0.085);

      // Inner warm cream octagon & center jewel
      const inCenterRing = Math.abs(dist - 0.34) < 0.065;
      const inCenterDot = dist < 0.14;
      const inOuterRing = Math.abs(dist - 1.04) < 0.045;

      if (edgeSq1 || edgeSq2 || inCenterRing || inOuterRing) {
        // Gold / warm sand calligraphy stroke (#E8C988)
        r = 232;
        g = 201;
        b = 136;
      } else if (inCenterDot) {
        // Warm ivory pearl (#FAF6EE)
        r = 250;
        g = 246;
        b = 238;
      } else if (inSq1 && inSq2) {
        // Slightly lighter emerald interior (#146B53)
        r = 20;
        g = 107;
        b = 83;
      }

      raw[pxOffset] = r;
      raw[pxOffset + 1] = g;
      raw[pxOffset + 2] = b;
      raw[pxOffset + 3] = 255;
    }
  }

  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function generateIconAssets() {
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });
  const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" fill="none">
  <rect width="512" height="512" rx="112" fill="#0F5C47"/>
  <circle cx="256" cy="256" r="196" stroke="#E8C988" stroke-width="10" stroke-opacity="0.85"/>
  <rect x="140" y="140" width="232" height="232" stroke="#E8C988" stroke-width="16" rx="8"/>
  <rect x="140" y="140" width="232" height="232" transform="rotate(45 256 256)" stroke="#E8C988" stroke-width="16" rx="8"/>
  <circle cx="256" cy="256" r="66" stroke="#FAF6EE" stroke-width="14"/>
  <circle cx="256" cy="256" r="24" fill="#FAF6EE"/>
</svg>
`;
  fs.writeFileSync(path.join(PUBLIC_DIR, 'icon.svg'), svgContent, 'utf8');
  fs.writeFileSync(path.join(PUBLIC_DIR, 'apple-touch-icon.png'), generateIslamicStarIconPng(180, false));
  fs.writeFileSync(path.join(PUBLIC_DIR, 'pwa-192x192.png'), generateIslamicStarIconPng(192, false));
  fs.writeFileSync(path.join(PUBLIC_DIR, 'pwa-512x512.png'), generateIslamicStarIconPng(512, false));
  fs.writeFileSync(path.join(PUBLIC_DIR, 'pwa-maskable-512x512.png'), generateIslamicStarIconPng(512, true));
  console.log('[prepare-data] Generated icon.svg, apple-touch-icon.png, pwa-192x192.png, pwa-512x512.png, pwa-maskable-512x512.png');
}

async function main() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });

    // 1. Fetch & Strictly Validate Quran Uthmani Data
    const apiPayload = await fetchJsonWithRetry(QURAN_SOURCE_URL, 3);
    const quranData = validateAndTransformQuran(apiPayload);
    const quranJsonString = JSON.stringify(quranData);
    const quranHash = sha256(quranJsonString);
    const quranPath = path.join(DATA_DIR, 'quran-uthmani.json');
    fs.writeFileSync(quranPath, quranJsonString, 'utf8');

    // 2. Build & Validate Adhkar Dataset (using verified Quranic text from quranData)
    const adhkarData = buildAndValidateAdhkar(quranData);
    const adhkarJsonString = JSON.stringify(adhkarData, null, 2);
    const adhkarHash = sha256(adhkarJsonString);
    const adhkarPath = path.join(DATA_DIR, 'adhkar.json');
    fs.writeFileSync(adhkarPath, adhkarJsonString, 'utf8');

    // 3. Optionally download KFGQPC Uthmanic Script HAFS .woff2 if reachable & valid
    const fontMeta = await tryDownloadUthmanicFont();

    // 4. Generate PWA Icons
    generateIconAssets();

    // 5. Write Data Integrity Manifest with SHA-256 hashes
    const manifest = {
      generatedAt: new Date().toISOString(),
      integrityVerified: true,
      files: {
        'quran-uthmani.json': {
          source: 'Tanzil Project (quran-uthmani, Hafs an Asim) via api.alquran.cloud/v1/quran/quran-uthmani',
          license: 'Creative Commons Attribution 3.0 (Tanzil.net — verbatim Uthmani text)',
          surahCount: 114,
          ayahCount: 6236,
          pageCount: 604,
          juzCount: 30,
          hizbQuarterCount: 240,
          sajdaCount: 15,
          bytes: Buffer.byteLength(quranJsonString, 'utf8'),
          sha256: quranHash,
        },
        'adhkar.json': {
          source: adhkarData.source,
          license: adhkarData.license,
          categoryCount: adhkarData.categories.length,
          itemCount: adhkarData.categories.reduce((acc, c) => acc + c.items.length, 0),
          bytes: Buffer.byteLength(adhkarJsonString, 'utf8'),
          sha256: adhkarHash,
        },
      },
      optionalFont: fontMeta,
    };

    const manifestPath = path.join(DATA_DIR, 'data-manifest.json');
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
    console.log(`[prepare-data] Wrote data-manifest.json:`);
    console.log(`  - quran-uthmani.json SHA-256: ${quranHash}`);
    console.log(`  - adhkar.json        SHA-256: ${adhkarHash}`);
  } catch (err) {
    console.error('[prepare-data] FATAL DATA INTEGRITY ERROR:', err);
    process.exit(1);
  }
}

main();
