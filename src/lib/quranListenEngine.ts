import type { LocaleCode } from '../i18n/types';

export const LISTEN_AUDIO_CACHE_NAME = 'quran-surah-listen-v1';
const CATALOG_CACHE_KEY_PREFIX = 'rooh_mp3quran_catalog_v1_';
const OFFLINE_INDEX_KEY = 'rooh_listen_offline_index_v1';
const FAVORITES_KEY = 'rooh_listen_fav_reciters_v1';
const LAST_PLAYED_KEY = 'rooh_listen_last_played_v1';
const CATALOG_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days soft cache

export interface ListenMoshaf {
  id: string;
  name: string;
  server: string;
  surahList: number[];
  source: 'mp3quran' | 'quranicaudio';
}

export interface ListenReciter {
  id: string;
  name: string;
  featured?: boolean;
  isHaramSpecial?: boolean;
  moshafs: ListenMoshaf[];
}

export interface OfflineSurahEntry {
  key: string; // `${moshafId}:${surahNumber}`
  url: string;
  reciterId: string;
  reciterName: string;
  moshafId: string;
  moshafName: string;
  server: string;
  surahNumber: number;
  sizeBytes: number;
  downloadedAt: string;
}

export interface LastListenedTrack {
  reciterId: string;
  reciterName: string;
  moshafId: string;
  moshafName: string;
  server: string;
  surahNumber: number;
}

const ALL_114_SURAHS = Array.from({ length: 114 }, (_, i) => i + 1);

/**
 * Curated instant-ready collections (including multiple Saud Al-Shuraim recordings
 * & Makkah Haram Taraweeh archives + core reciters) available immediately even before API fetch.
 * All servers are verified HTTP 200 with explicit Access-Control-Allow-Origin: *.
 */
export function getBuiltInSpecialReciters(locale: LocaleCode): ListenReciter[] {
  const isAr = locale === 'ar';
  return [
    {
      id: 'special-shuraim',
      name: isAr ? 'سعود الشريم' : 'Saud Al-Shuraim',
      featured: true,
      isHaramSpecial: true,
      moshafs: [
        {
          id: 'shuraim-murattal',
          name: isAr ? 'حفص عن عاصم — المصحف المرتل الكامل' : 'Hafs — Complete Murattal',
          server: 'https://cdn.mp3quran.net/audio/saud-shuraim/r1/',
          surahList: ALL_114_SURAHS,
          source: 'mp3quran',
        },
        {
          id: 'shuraim-older',
          name: isAr ? 'التسجيل القديم النادر — الحرم المكي' : 'Rare Older Recitation (Makkah)',
          server: 'https://download.quranicaudio.com/quran/sa3ood_al-shuraym/older/',
          surahList: ALL_114_SURAHS,
          source: 'quranicaudio',
        },
        {
          id: 'shuraim-sudais',
          name: isAr ? 'المصحف المشترك — السديس والشريم' : 'Sudais & Shuraim Joint Mushaf',
          server: 'https://download.quranicaudio.com/quran/sodais_and_shuraim/',
          surahList: ALL_114_SURAHS,
          source: 'quranicaudio',
        },
        {
          id: 'shuraim-sudais-older',
          name: isAr ? 'السديس والشريم — التسجيل القديم' : 'Sudais & Shuraim (Older)',
          server: 'https://download.quranicaudio.com/quran/sodais_and_shuraim/older/',
          surahList: ALL_114_SURAHS,
          source: 'quranicaudio',
        },
      ],
    },
    {
      id: 'special-makkah-taraweeh',
      name: isAr
        ? 'تراويح الحرم المكي (الشريم والسديس وأئمة الحرم)'
        : 'Makkah Haram Taraweeh Archive',
      featured: true,
      isHaramSpecial: true,
      moshafs: [
        {
          id: 'makkah-1443',
          name: isAr ? 'تراويح الحرم المكي 1443هـ' : 'Makkah Taraweeh 1443H',
          server: 'https://download.quranicaudio.com/quran/makkah_1443/mp3/',
          surahList: ALL_114_SURAHS,
          source: 'quranicaudio',
        },
        {
          id: 'makkah-1440',
          name: isAr ? 'تراويح الحرم المكي 1440هـ' : 'Makkah Taraweeh 1440H',
          server: 'https://download.quranicaudio.com/quran/makkah_1440/',
          surahList: ALL_114_SURAHS,
          source: 'quranicaudio',
        },
        {
          id: 'makkah-1435',
          name: isAr ? 'تراويح الحرم المكي 1435هـ' : 'Makkah Taraweeh 1435H',
          server: 'https://download.quranicaudio.com/quran/makkah_1435/',
          surahList: ALL_114_SURAHS,
          source: 'quranicaudio',
        },
        {
          id: 'makkah-1430',
          name: isAr ? 'تراويح الحرم المكي 1430هـ' : 'Makkah Taraweeh 1430H',
          server: 'https://download.quranicaudio.com/quran/makkah_1430/',
          surahList: ALL_114_SURAHS,
          source: 'quranicaudio',
        },
        {
          id: 'makkah-1427',
          name: isAr ? 'تراويح الحرم المكي 1427هـ (الشريم والسديس)' : 'Makkah Taraweeh 1427H',
          server: 'https://download.quranicaudio.com/quran/makkah_1427/',
          surahList: ALL_114_SURAHS,
          source: 'quranicaudio',
        },
        {
          id: 'makkah-1425',
          name: isAr ? 'تراويح الحرم المكي 1425هـ (الشريم والسديس)' : 'Makkah Taraweeh 1425H',
          server: 'https://download.quranicaudio.com/quran/makkah_1425/',
          surahList: ALL_114_SURAHS,
          source: 'quranicaudio',
        },
      ],
    },
    {
      id: 'fallback-alafasy',
      name: isAr ? 'مشاري العفاسي' : 'Mishary Alafasy',
      featured: true,
      moshafs: [
        {
          id: 'mp3q-alafasy-hafs',
          name: isAr ? 'حفص عن عاصم - مرتل' : 'Hafs An Asim - Murattal',
          server: 'https://cdn.mp3quran.net/audio/mishary-alafasy/r1/',
          surahList: ALL_114_SURAHS,
          source: 'mp3quran',
        },
      ],
    },
    {
      id: 'fallback-dosari',
      name: isAr ? 'ياسر الدوسري' : 'Yasser Al-Dosari',
      featured: true,
      moshafs: [
        {
          id: 'mp3q-dosari-hafs',
          name: isAr ? 'حفص عن عاصم - مرتل' : 'Hafs An Asim - Murattal',
          server: 'https://cdn.mp3quran.net/audio/yasser-dosari/r1/',
          surahList: ALL_114_SURAHS,
          source: 'mp3quran',
        },
      ],
    },
    {
      id: 'fallback-sudais',
      name: isAr ? 'عبدالرحمن السديس' : 'Abdurrahman As-Sudais',
      featured: true,
      moshafs: [
        {
          id: 'mp3q-sudais-hafs',
          name: isAr ? 'حفص عن عاصم - مرتل' : 'Hafs An Asim - Murattal',
          server: 'https://cdn.mp3quran.net/audio/abdulrahman-sudais/r1/',
          surahList: ALL_114_SURAHS,
          source: 'mp3quran',
        },
      ],
    },
    {
      id: 'fallback-husary',
      name: isAr ? 'محمود خليل الحصري' : 'Mahmoud Khalil Al-Husary',
      featured: true,
      moshafs: [
        {
          id: 'mp3q-husary-hafs',
          name: isAr ? 'حفص عن عاصم - مرتل' : 'Hafs An Asim - Murattal',
          server: 'https://cdn.mp3quran.net/audio/mahmoud-husary/r1/',
          surahList: ALL_114_SURAHS,
          source: 'mp3quran',
        },
      ],
    },
  ];
}

export function buildFullSurahAudioUrl(server: string, surahNumber: number): string {
  const normalizedServer = server.endsWith('/') ? server : `${server}/`;
  const sss = String(surahNumber).padStart(3, '0');
  return `${normalizedServer}${sss}.mp3`;
}

export function makeOfflineSurahKey(moshafId: string, surahNumber: number): string {
  return `${moshafId}:${surahNumber}`;
}

interface RawMp3QuranReciter {
  id: number;
  name: string;
  moshaf?: Array<{
    id: number;
    name: string;
    server: string;
    surah_list?: string;
  }>;
}

function parseMp3QuranCatalog(rawList: RawMp3QuranReciter[]): ListenReciter[] {
  const result: ListenReciter[] = [];
  for (const r of rawList) {
    if (!r.name || !Array.isArray(r.moshaf) || r.moshaf.length === 0) continue;
    // Skip duplicate Saud Al-Shuraim (already merged with 4 recordings in special-shuraim)
    if (r.id === 31 || /سعود الشريم|saud al-shuraim|saood.*shuraym/i.test(r.name)) continue;

    const moshafs: ListenMoshaf[] = [];
    for (const m of r.moshaf) {
      if (!m.server) continue;
      const surahList = (m.surah_list || '')
        .split(',')
        .map((n) => Number(n.trim()))
        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 114);
      if (surahList.length === 0) continue;
      moshafs.push({
        id: `mp3q-${m.id}`,
        name: m.name || 'حفص عن عاصم',
        server: m.server.endsWith('/') ? m.server : `${m.server}/`,
        surahList,
        source: 'mp3quran',
      });
    }

    if (moshafs.length > 0) {
      result.push({
        id: `mp3q-r-${r.id}`,
        name: r.name.trim(),
        moshafs,
      });
    }
  }
  return result;
}

/**
 * Loads the full 246+ reciters catalog directly from MP3Quran v3 API (client-side, 0 server cost),
 * cached in localStorage for instant offline startup, merged with our special Shuraim & Haram archives.
 */
export async function loadListenRecitersCatalog(locale: LocaleCode): Promise<{
  reciters: ListenReciter[];
  fromCache: boolean;
}> {
  const builtIn = getBuiltInSpecialReciters(locale);
  const specialHeader = builtIn.slice(0, 2); // Shuraim (4 mushafs) + Makkah Taraweeh (6 years)
  const cacheKey = `${CATALOG_CACHE_KEY_PREFIX}${locale}`;

  // 1. Check localStorage cache first
  let cachedList: ListenReciter[] | null = null;
  let cacheFresh = false;
  try {
    const raw = window.localStorage.getItem(cacheKey);
    if (raw) {
      const parsed = JSON.parse(raw) as { savedAt: number; items: ListenReciter[] };
      if (Array.isArray(parsed.items) && parsed.items.length > 10) {
        cachedList = parsed.items;
        cacheFresh = Date.now() - parsed.savedAt < CATALOG_TTL_MS;
      }
    }
  } catch {
    // Ignore storage errors
  }

  if (cachedList && (cacheFresh || (typeof navigator !== 'undefined' && !navigator.onLine))) {
    return {
      reciters: [...specialHeader, ...cachedList],
      fromCache: true,
    };
  }

  // 2. Fetch live catalog from MP3Quran v3 API
  try {
    const apiLang = locale === 'ar' ? 'ar' : 'eng';
    const res = await fetch(`https://mp3quran.net/api/v3/reciters?language=${apiLang}`, {
      mode: 'cors',
    });
    if (!res.ok) throw new Error(`HTTP_${res.status}`);
    const json = (await res.json()) as { reciters?: RawMp3QuranReciter[] };
    const parsed = parseMp3QuranCatalog(json.reciters ?? []);
    if (parsed.length > 0) {
      try {
        window.localStorage.setItem(
          cacheKey,
          JSON.stringify({ savedAt: Date.now(), items: parsed })
        );
      } catch {
        // Ignore quota errors
      }
      return {
        reciters: [...specialHeader, ...parsed],
        fromCache: false,
      };
    }
  } catch {
    // Offline or network hiccup -> fall back gracefully
  }

  if (cachedList) {
    return {
      reciters: [...specialHeader, ...cachedList],
      fromCache: true,
    };
  }

  return {
    reciters: builtIn,
    fromCache: true,
  };
}

/* ==================== Offline Surah Storage (CacheStorage) ==================== */

export function loadOfflineSurahsIndex(): OfflineSurahEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_INDEX_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as OfflineSurahEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveOfflineSurahsIndex(list: OfflineSurahEntry[]): void {
  try {
    window.localStorage.setItem(OFFLINE_INDEX_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage quota errors
  }
}

export async function downloadFullSurahOffline(params: {
  reciterId: string;
  reciterName: string;
  moshafId: string;
  moshafName: string;
  server: string;
  surahNumber: number;
}): Promise<OfflineSurahEntry> {
  if (typeof caches === 'undefined') {
    throw new Error('CACHE_STORAGE_UNSUPPORTED');
  }
  const url = buildFullSurahAudioUrl(params.server, params.surahNumber);
  const res = await fetch(url, { mode: 'cors' });
  if (!res.ok) {
    throw new Error(`DOWNLOAD_HTTP_${res.status}`);
  }
  const blob = await res.blob();
  const cache = await caches.open(LISTEN_AUDIO_CACHE_NAME);
  await cache.put(
    url,
    new Response(blob, {
      status: 200,
      headers: { 'Content-Type': blob.type || 'audio/mpeg' },
    })
  );

  const key = makeOfflineSurahKey(params.moshafId, params.surahNumber);
  const entry: OfflineSurahEntry = {
    key,
    url,
    reciterId: params.reciterId,
    reciterName: params.reciterName,
    moshafId: params.moshafId,
    moshafName: params.moshafName,
    server: params.server,
    surahNumber: params.surahNumber,
    sizeBytes: blob.size,
    downloadedAt: new Date().toISOString(),
  };

  const existing = loadOfflineSurahsIndex().filter((item) => item.key !== key);
  saveOfflineSurahsIndex([entry, ...existing]);
  return entry;
}

export async function removeOfflineSurah(key: string): Promise<OfflineSurahEntry[]> {
  const list = loadOfflineSurahsIndex();
  const target = list.find((item) => item.key === key);
  if (target && typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(LISTEN_AUDIO_CACHE_NAME);
      await cache.delete(target.url);
    } catch {
      // Ignore cache delete failure
    }
  }
  const next = list.filter((item) => item.key !== key);
  saveOfflineSurahsIndex(next);
  return next;
}

export async function clearAllOfflineSurahs(): Promise<void> {
  if (typeof caches !== 'undefined') {
    try {
      await caches.delete(LISTEN_AUDIO_CACHE_NAME);
    } catch {
      // Ignore
    }
  }
  saveOfflineSurahsIndex([]);
}

export async function resolveFullSurahPlaybackSrc(
  server: string,
  surahNumber: number
): Promise<{ src: string; isFromCache: boolean; revoke?: () => void }> {
  const url = buildFullSurahAudioUrl(server, surahNumber);
  if (typeof caches !== 'undefined') {
    try {
      const hasCache = await caches.has(LISTEN_AUDIO_CACHE_NAME);
      if (hasCache) {
        const cache = await caches.open(LISTEN_AUDIO_CACHE_NAME);
        const match = await cache.match(url);
        if (match && match.ok) {
          const blob = await match.blob();
          const objUrl = URL.createObjectURL(blob);
          return {
            src: objUrl,
            isFromCache: true,
            revoke: () => URL.revokeObjectURL(objUrl),
          };
        }
      }
    } catch {
      // Fall back to direct streaming
    }
  }
  return { src: url, isFromCache: false };
}

/* ==================== Favorite Reciters & Last Played ==================== */

export function loadFavoriteReciterIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FAVORITES_KEY);
    const parsed = raw ? (JSON.parse(raw) as string[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function toggleFavoriteReciterId(reciterId: string): string[] {
  const current = loadFavoriteReciterIds();
  const next = current.includes(reciterId)
    ? current.filter((id) => id !== reciterId)
    : [reciterId, ...current];
  try {
    window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function loadLastListenedTrack(): LastListenedTrack | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LAST_PLAYED_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as LastListenedTrack;
  } catch {
    return null;
  }
}

export function saveLastListenedTrack(track: LastListenedTrack): void {
  try {
    window.localStorage.setItem(LAST_PLAYED_KEY, JSON.stringify(track));
  } catch {
    // Ignore
  }
}

export function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

export function formatFileSizeMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  return mb >= 10 ? `${mb.toFixed(1)} MB` : `${mb.toFixed(2)} MB`;
}
