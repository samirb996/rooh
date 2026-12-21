import { getLocaleBundle, type LocaleCode } from '../i18n';

export const AUDIO_CACHE_NAME = 'quran-audio-v1';

export interface QuranReciter {
  id: string;
  everyayahFolder: string;
  name: string;
  style: string;
  sourceNote: string;
}

export const VERIFIED_RECITERS: QuranReciter[] = [
  {
    id: 'ar.alafasy',
    everyayahFolder: 'Alafasy_128kbps',
    name: 'مشاري راشد العفاسي',
    style: 'مرتل — حفص عن عاصم',
    sourceNote: 'EveryAyah Public CDN (128kbps MP3 · CORS)',
  },
  {
    id: 'ar.saoodshuraym',
    everyayahFolder: 'Saood_ash-Shuraym_128kbps',
    name: 'سعود الشريم',
    style: 'مرتل — حفص عن عاصم',
    sourceNote: 'EveryAyah Public CDN (128kbps MP3 · CORS)',
  },
  {
    id: 'ar.sudais',
    everyayahFolder: 'Abdurrahmaan_As-Sudais_192kbps',
    name: 'عبد الرحمن السديس',
    style: 'مرتل — حفص عن عاصم',
    sourceNote: 'EveryAyah Public CDN (192kbps MP3 · CORS)',
  },
  {
    id: 'ar.mahermuaiqly',
    everyayahFolder: 'MaherAlMuaiqly128kbps',
    name: 'ماهر المعيقلي',
    style: 'مرتل — حفص عن عاصم',
    sourceNote: 'EveryAyah Public CDN (128kbps MP3 · CORS)',
  },
  {
    id: 'ar.yasserdossari',
    everyayahFolder: 'Yasser_Ad-Dussary_128kbps',
    name: 'ياسر الدوسري',
    style: 'مرتل — حفص عن عاصم',
    sourceNote: 'EveryAyah Public CDN (128kbps MP3 · CORS)',
  },
  {
    id: 'ar.nasserqatami',
    everyayahFolder: 'Nasser_Alqatami_128kbps',
    name: 'ناصر القطامي',
    style: 'مرتل — حفص عن عاصم',
    sourceNote: 'EveryAyah Public CDN (128kbps MP3 · CORS)',
  },
  {
    id: 'ar.ghamadi',
    everyayahFolder: 'Ghamadi_40kbps',
    name: 'سعد الغامدي',
    style: 'مرتل — حفص عن عاصم',
    sourceNote: 'EveryAyah Public CDN (40kbps MP3 · CORS)',
  },
  {
    id: 'ar.ajamy',
    everyayahFolder: 'Ahmed_ibn_Ali_al-Ajamy_128kbps_ketaballah.net',
    name: 'أحمد بن علي العجمي',
    style: 'مرتل — حفص عن عاصم',
    sourceNote: 'EveryAyah Public CDN (128kbps MP3 · CORS)',
  },
  {
    id: 'ar.shatri',
    everyayahFolder: 'Abu_Bakr_Ash-Shaatree_128kbps',
    name: 'أبو بكر الشاطري',
    style: 'مرتل — حفص عن عاصم',
    sourceNote: 'EveryAyah Public CDN (128kbps MP3 · CORS)',
  },
  {
    id: 'ar.hudhaify',
    everyayahFolder: 'Hudhaify_128kbps',
    name: 'علي بن عبد الرحمن الحذيفي',
    style: 'مرتل — حفص عن عاصم',
    sourceNote: 'EveryAyah Public CDN (128kbps MP3 · CORS)',
  },
  {
    id: 'ar.muhammadayyoub',
    everyayahFolder: 'Muhammad_Ayyoub_128kbps',
    name: 'محمد أيوب',
    style: 'مرتل — حفص عن عاصم',
    sourceNote: 'EveryAyah Public CDN (128kbps MP3 · CORS)',
  },
  {
    id: 'ar.muhammadjibreel',
    everyayahFolder: 'Muhammad_Jibreel_128kbps',
    name: 'محمد جبريل',
    style: 'مرتل — حفص عن عاصم',
    sourceNote: 'EveryAyah Public CDN (128kbps MP3 · CORS)',
  },
  {
    id: 'ar.faresabbad',
    everyayahFolder: 'Fares_Abbad_64kbps',
    name: 'فارس عباد',
    style: 'مرتل — حفص عن عاصم',
    sourceNote: 'EveryAyah Public CDN (64kbps MP3 · CORS)',
  },
  {
    id: 'ar.husary',
    everyayahFolder: 'Husary_128kbps',
    name: 'محمود خليل الحصري',
    style: 'المصحف المرتل — حفص عن عاصم',
    sourceNote: 'EveryAyah Public CDN (128kbps MP3 · CORS)',
  },
  {
    id: 'ar.minshawi',
    everyayahFolder: 'Minshawy_Murattal_128kbps',
    name: 'محمد صديق المنشاوي',
    style: 'المصحف المرتل — حفص عن عاصم',
    sourceNote: 'EveryAyah Public CDN (128kbps MP3 · CORS)',
  },
  {
    id: 'ar.abdulbasitmurattal',
    everyayahFolder: 'Abdul_Basit_Murattal_192kbps',
    name: 'عبد الباسط عبد الصمد',
    style: 'المصحف المرتل — حفص عن عاصم',
    sourceNote: 'EveryAyah Public CDN (192kbps MP3 · CORS)',
  },
  {
    id: 'ar.abdulbasitmujawwad',
    everyayahFolder: 'Abdul_Basit_Mujawwad_128kbps',
    name: 'عبد الباسط عبد الصمد (مجوّد)',
    style: 'المصحف المجوّد — حفص عن عاصم',
    sourceNote: 'EveryAyah Public CDN (128kbps MP3 · CORS)',
  },
  {
    id: 'ar.minshawimujawwad',
    everyayahFolder: 'Minshawy_Mujawwad_192kbps',
    name: 'محمد صديق المنشاوي (مجوّد)',
    style: 'المصحف المجوّد — حفص عن عاصم',
    sourceNote: 'EveryAyah Public CDN (192kbps MP3 · CORS)',
  },
  {
    id: 'ar.husarymujawwad',
    everyayahFolder: 'Husary_Mujawwad_64kbps',
    name: 'محمود خليل الحصري (مجوّد)',
    style: 'المصحف المجوّد — حفص عن عاصم',
    sourceNote: 'EveryAyah Public CDN (64kbps MP3 · CORS)',
  },
  {
    id: 'ar.ibrahimdosarywarsh',
    everyayahFolder: 'warsh/warsh_ibrahim_aldosary_128kbps',
    name: 'إبراهيم الدوسري (ورش)',
    style: 'رواية ورش عن نافع',
    sourceNote: 'EveryAyah Public CDN (128kbps MP3 · CORS)',
  },
  {
    id: 'ar.yassinaljazaerywarsh',
    everyayahFolder: 'warsh/warsh_yassin_al_jazaery_64kbps',
    name: 'ياسين الجزائري (ورش)',
    style: 'رواية ورش عن نافع',
    sourceNote: 'EveryAyah Public CDN (64kbps MP3 · CORS)',
  },
];

/**
 * Builds the verified CORS-enabled public MP3 URL on EveryAyah CDN (`001001.mp3`..`114006.mp3`).
 * Zero backend / zero storage cost: streams directly between user's device and EveryAyah public CDN.
 */
export function getAyahAudioUrl(
  reciterId: string,
  surahNumber: number,
  ayahNumberInSurah: number
): string {
  const reciter = VERIFIED_RECITERS.find((r) => r.id === reciterId) ?? VERIFIED_RECITERS[0];
  const sss = String(surahNumber).padStart(3, '0');
  const aaa = String(ayahNumberInSurah).padStart(3, '0');
  return `https://everyayah.com/data/${reciter.everyayahFolder}/${sss}${aaa}.mp3`;
}

/**
 * Resolves an Ayah audio source: returns an offline Blob object URL if cached in `quran-audio-v1`
 * on the user's device, otherwise returns the direct HTTPS streaming URL.
 */
export async function resolveAyahPlaybackSrc(
  reciterId: string,
  surahNumber: number,
  ayahNumberInSurah: number
): Promise<{ src: string; isFromCache: boolean; revoke?: () => void }> {
  const remoteUrl = getAyahAudioUrl(reciterId, surahNumber, ayahNumberInSurah);
  if (typeof caches === 'undefined') {
    return { src: remoteUrl, isFromCache: false };
  }
  try {
    const hasCache = await caches.has(AUDIO_CACHE_NAME);
    if (!hasCache) {
      return { src: remoteUrl, isFromCache: false };
    }
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const cached = await cache.match(remoteUrl);
    if (cached && cached.ok) {
      const blob = await cached.blob();
      const objUrl = URL.createObjectURL(blob);
      return {
        src: objUrl,
        isFromCache: true,
        revoke: () => URL.revokeObjectURL(objUrl),
      };
    }
  } catch {
    // Fallback to remote stream
  }
  return { src: remoteUrl, isFromCache: false };
}

export async function isSurahAudioCached(
  reciterId: string,
  surahNumber: number,
  ayahCount: number
): Promise<boolean> {
  if (typeof caches === 'undefined' || ayahCount <= 0) return false;
  try {
    const hasCache = await caches.has(AUDIO_CACHE_NAME);
    if (!hasCache) return false;
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const first = await cache.match(getAyahAudioUrl(reciterId, surahNumber, 1));
    const last = await cache.match(getAyahAudioUrl(reciterId, surahNumber, ayahCount));
    return Boolean(first && last);
  } catch {
    return false;
  }
}

export interface DownloadSurahProgress {
  completed: number;
  total: number;
}

/**
 * Downloads all ayahs of a specific Surah into the user's local browser Cache Storage (`quran-audio-v1`)
 * on explicit user request:
 * 1. Checks available device storage quota via navigator.storage.estimate()
 * 2. Enforces explicit CORS mode (`access-control-allow-origin: *` on EveryAyah CDN) and rejects opaque responses
 */
export async function downloadSurahAudioToCache(params: {
  reciterId: string;
  surahNumber: number;
  ayahCount: number;
  locale?: LocaleCode;
  onProgress?: (p: DownloadSurahProgress) => void;
  signal?: AbortSignal;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const { reciterId, surahNumber, ayahCount, locale = 'ar', onProgress, signal } = params;
  const dict = getLocaleBundle(locale).dictionary.quran.audio;

  if (typeof caches === 'undefined') {
    return { ok: false, error: dict.cacheUnsupportedError };
  }

  // Estimate roughly ~95KB per ayah
  const estimatedNeededBytes = ayahCount * 95 * 1024;
  if (
    typeof navigator !== 'undefined' &&
    navigator.storage &&
    typeof navigator.storage.estimate === 'function'
  ) {
    try {
      const est = await navigator.storage.estimate();
      if (typeof est.quota === 'number' && typeof est.usage === 'number') {
        const available = est.quota - est.usage;
        if (available < estimatedNeededBytes + 5 * 1024 * 1024) {
          return {
            ok: false,
            error: dict.insufficientQuotaError,
          };
        }
      }
    } catch {
      // Proceed if estimate unavailable
    }
  }

  try {
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const total = ayahCount;
    let completed = 0;

    for (let ayahInSurah = 1; ayahInSurah <= ayahCount; ayahInSurah++) {
      if (signal?.aborted) {
        return { ok: false, error: dict.cancelledError };
      }
      const url = getAyahAudioUrl(reciterId, surahNumber, ayahInSurah);
      const existing = await cache.match(url);
      if (existing && existing.ok && existing.type === 'cors') {
        completed += 1;
        onProgress?.({ completed, total });
        continue;
      }

      const response = await fetch(url, { mode: 'cors', credentials: 'omit', signal });
      if (!response.ok) {
        return {
          ok: false,
          error: dict.httpFetchError(ayahInSurah, response.status),
        };
      }
      if (response.type !== 'cors') {
        return {
          ok: false,
          error: dict.opaqueRejectedError(response.type),
        };
      }

      await cache.put(url, response.clone());
      completed += 1;
      onProgress?.({ completed, total });
    }

    return { ok: true };
  } catch (err) {
    const msg = err instanceof Error ? err.message : dict.serverConnError;
    return { ok: false, error: msg };
  }
}

export async function removeSurahAudioFromCache(
  reciterId: string,
  surahNumber: number,
  ayahCount: number
): Promise<void> {
  if (typeof caches === 'undefined') return;
  const cache = await caches.open(AUDIO_CACHE_NAME);
  const deletions: Promise<boolean>[] = [];
  for (let i = 1; i <= ayahCount; i++) {
    deletions.push(cache.delete(getAyahAudioUrl(reciterId, surahNumber, i)));
  }
  await Promise.all(deletions);
}

export async function clearAllAudioCache(): Promise<void> {
  if (typeof caches === 'undefined') return;
  await caches.delete(AUDIO_CACHE_NAME);
}

export interface AudioCacheStats {
  cachedFilesCount: number;
  reciterBreakdown: Record<string, number>;
}

export async function inspectAudioCacheStats(): Promise<AudioCacheStats> {
  if (typeof caches === 'undefined') {
    return { cachedFilesCount: 0, reciterBreakdown: {} };
  }
  try {
    const hasCache = await caches.has(AUDIO_CACHE_NAME);
    if (!hasCache) return { cachedFilesCount: 0, reciterBreakdown: {} };
    const cache = await caches.open(AUDIO_CACHE_NAME);
    const keys = await cache.keys();
    const folderToId = new Map(VERIFIED_RECITERS.map((r) => [r.everyayahFolder, r.id]));
    const reciterBreakdown: Record<string, number> = {};
    for (const req of keys) {
      const match = req.url.match(/\/data\/([^/]+)\/(\d{6})\.mp3/);
      if (match && match[1]) {
        const folder = decodeURIComponent(match[1]);
        const reciterKey = folderToId.get(folder) ?? folder;
        reciterBreakdown[reciterKey] = (reciterBreakdown[reciterKey] ?? 0) + 1;
      }
    }
    return {
      cachedFilesCount: keys.length,
      reciterBreakdown,
    };
  } catch {
    return { cachedFilesCount: 0, reciterBreakdown: {} };
  }
}
