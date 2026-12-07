import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  AdhkarCumulativeStats,
  AdhkarDailyRecord,
  AppSettings,
  KhatmahPlan,
  QuranBookmark,
  ReadingPosition,
  TasbihDailyRecord,
  TasbihPhrase,
} from '../types/domain';
import { formatLocalDateKey } from '../lib/dateUtils';
import { OFFLINE_CITIES } from '../lib/cities';

export const DB_NAME = 'noor-islamic-pwa-db';
export const DB_VERSION = 1;

export interface NoorDBSchema extends DBSchema {
  settings: {
    key: string;
    value: AppSettings;
  };
  readingState: {
    key: string;
    value: ReadingPosition;
  };
  bookmarks: {
    key: string;
    value: QuranBookmark;
    indexes: { 'by-page': number };
  };
  khatmah: {
    key: string;
    value: KhatmahPlan;
  };
  adhkarDaily: {
    key: string;
    value: AdhkarDailyRecord;
  };
  adhkarStats: {
    key: string;
    value: AdhkarCumulativeStats;
  };
  tasbihPhrases: {
    key: string;
    value: TasbihPhrase;
  };
  tasbihDaily: {
    key: string;
    value: TasbihDailyRecord;
  };
}

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'ar',
  languageMode: 'system',
  theme: 'cream',
  themeMode: 'system',
  orientationMode: 'auto',
  quranViewMode: 'page',
  quranFontSize: 26,
  quranFontFamily: 'amiri',
  quranBrightness: 100,
  keepScreenAwake: true,
  adhkarFontSize: 22,
  reciterId: 'ar.alafasy',
  dayBoundary: 'midnight',
  autoAdvanceAdhkar: false,
  hapticEnabled: true,
  soundClickEnabled: false,
  tasbihBeadStyle: 'emerald',
  adhanVoiceId: 'makkah',
  prayerCalendarMode: 'hijri',
  notificationsEnabled: false,
  adhanNotificationsEnabled: true,
  persistentNextPrayerNotification: true,
  persistentNextPrayerMode: 'before_1h',
  prePrayerReminderMinutes: 0,
  location: {
    cityId: 'makkah',
    cityName: 'مكة المكرمة',
    countryName: 'المملكة العربية السعودية',
    latitude: 21.4225,
    longitude: 39.8262,
    timeZone: 'Asia/Riyadh',
    isCustomGps: false,
  },
  calculationMethod: 'UmmAlQura',
  madhab: 'Shafi',
  prayerOffsets: {
    fajr: 0,
    sunrise: 0,
    dhuhr: 0,
    asr: 0,
    maghrib: 0,
    isha: 0,
  },
};

export const DEFAULT_READING_POSITION: ReadingPosition = {
  page: 1,
  surahNumber: 1,
  ayahNumber: 1,
  updatedAt: new Date(0).toISOString(),
};

export function createDefaultKhatmah(): KhatmahPlan {
  return {
    isActive: true,
    targetDays: 30,
    startDate: formatLocalDateKey(new Date()),
    currentPage: 1,
    completedPagesCount: 0,
    dailyLog: {},
    completedKhatmahs: 0,
    updatedAt: new Date().toISOString(),
  };
}

export const DEFAULT_ADHKAR_STATS: AdhkarCumulativeStats = {
  totalRepetitions: 0,
  completedDaysCount: 0,
  lastActiveDate: null,
};

export const PRESET_TASBIH_PHRASES: TasbihPhrase[] = [
  {
    id: 'preset-subhanallah-wabihamdih',
    text: 'سُبْحَانَ اللَّهِ وَبِحَمْدِهِ',
    virtue: 'من قالها في يوم مائة مرة حُطّت خطاياه وإن كانت مثل زبد البحر',
    defaultTarget: 100,
    isCustom: false,
    totalCount: 0,
    createdAt: '2025-01-01T00:00:00.000Z',
  },
  {
    id: 'preset-subhanallah',
    text: 'سُبْحَانَ اللَّهِ',
    virtue: 'التسبيح دبر الصلوات وفي كل حين',
    defaultTarget: 33,
    isCustom: false,
    totalCount: 0,
    createdAt: '2025-01-01T00:00:01.000Z',
  },
  {
    id: 'preset-alhamdulillah',
    text: 'الْحَمْدُ لِلَّهِ',
    virtue: 'والحمد لله تملأ الميزان',
    defaultTarget: 33,
    isCustom: false,
    totalCount: 0,
    createdAt: '2025-01-01T00:00:02.000Z',
  },
  {
    id: 'preset-allahuakbar',
    text: 'اللَّهُ أَكْبَرُ',
    virtue: 'تملآن ما بين السماوات والأرض',
    defaultTarget: 33,
    isCustom: false,
    totalCount: 0,
    createdAt: '2025-01-01T00:00:03.000Z',
  },
  {
    id: 'preset-astaghfirullah',
    text: 'أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ',
    virtue: 'كان النبي ﷺ يستغفر الله ويتوب إليه في اليوم أكثر من سبعين مرة',
    defaultTarget: 100,
    isCustom: false,
    totalCount: 0,
    createdAt: '2025-01-01T00:00:04.000Z',
  },
  {
    id: 'preset-hawqalah',
    text: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ',
    virtue: 'كنز من كنوز الجنة',
    defaultTarget: 33,
    isCustom: false,
    totalCount: 0,
    createdAt: '2025-01-01T00:00:05.000Z',
  },
  {
    id: 'preset-salawat',
    text: 'اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَى نَبِيِّنَا مُحَمَّدٍ',
    virtue: 'من صلى عليّ صلاة صلى الله عليه بها عشراً',
    defaultTarget: 33,
    isCustom: false,
    totalCount: 0,
    createdAt: '2025-01-01T00:00:06.000Z',
  },
];

let dbPromise: Promise<IDBPDatabase<NoorDBSchema>> | null = null;

export function getDB(): Promise<IDBPDatabase<NoorDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<NoorDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings');
        }
        if (!db.objectStoreNames.contains('readingState')) {
          db.createObjectStore('readingState');
        }
        if (!db.objectStoreNames.contains('bookmarks')) {
          const store = db.createObjectStore('bookmarks', { keyPath: 'id' });
          store.createIndex('by-page', 'page');
        }
        if (!db.objectStoreNames.contains('khatmah')) {
          db.createObjectStore('khatmah');
        }
        if (!db.objectStoreNames.contains('adhkarDaily')) {
          db.createObjectStore('adhkarDaily', { keyPath: 'dateKey' });
        }
        if (!db.objectStoreNames.contains('adhkarStats')) {
          db.createObjectStore('adhkarStats');
        }
        if (!db.objectStoreNames.contains('tasbihPhrases')) {
          db.createObjectStore('tasbihPhrases', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('tasbihDaily')) {
          db.createObjectStore('tasbihDaily', { keyPath: 'dateKey' });
        }
      },
    });
  }
  return dbPromise;
}

/* ==================== Settings ==================== */

function inferInitialSettingsForDevice(): AppSettings {
  try {
    const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (localTz && localTz !== 'Asia/Riyadh') {
      // Prefer major capital / primary city for shared timezones (e.g. Dubai for Asia/Dubai, Cairo for Africa/Cairo)
      const preferredIds: Record<string, string> = {
        'Asia/Dubai': 'dubai',
        'Africa/Cairo': 'cairo',
        'Africa/Casablanca': 'casablanca',
      };
      const targetId = preferredIds[localTz];
      const matched =
        (targetId ? OFFLINE_CITIES.find((c) => c.id === targetId) : undefined) ??
        OFFLINE_CITIES.find((c) => c.timeZone === localTz);
      if (matched) {
        return {
          ...DEFAULT_SETTINGS,
          calculationMethod: matched.recommendedMethod,
          location: {
            cityId: matched.id,
            cityName: matched.name,
            countryName: matched.country,
            latitude: matched.latitude,
            longitude: matched.longitude,
            timeZone: matched.timeZone,
            isCustomGps: false,
          },
        };
      }
    }
  } catch {
    // Ignore timezone resolution errors
  }
  return DEFAULT_SETTINGS;
}

export async function loadSettings(): Promise<AppSettings> {
  const db = await getDB();
  const saved = await db.get('settings', 'app-settings');
  if (!saved) {
    const initial = inferInitialSettingsForDevice();
    await db.put('settings', initial, 'app-settings');
    return initial;
  }
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    location: { ...DEFAULT_SETTINGS.location, ...(saved.location ?? {}) },
    prayerOffsets: { ...DEFAULT_SETTINGS.prayerOffsets, ...(saved.prayerOffsets ?? {}) },
  };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await getDB();
  await db.put('settings', settings, 'app-settings');
}

/* ==================== Reading Position ==================== */

export async function loadReadingPosition(): Promise<ReadingPosition> {
  const db = await getDB();
  const pos = await db.get('readingState', 'current');
  return pos ?? DEFAULT_READING_POSITION;
}

export async function saveReadingPosition(pos: ReadingPosition): Promise<void> {
  const db = await getDB();
  await db.put('readingState', pos, 'current');
}

/* ==================== Bookmarks ==================== */

export async function listBookmarks(): Promise<QuranBookmark[]> {
  const db = await getDB();
  const all = await db.getAll('bookmarks');
  return all.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function putBookmark(bookmark: QuranBookmark): Promise<void> {
  const db = await getDB();
  await db.put('bookmarks', bookmark);
}

export async function removeBookmark(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('bookmarks', id);
}

/* ==================== Khatmah ==================== */

export async function loadKhatmah(): Promise<KhatmahPlan> {
  const db = await getDB();
  const plan = await db.get('khatmah', 'active');
  if (!plan) {
    const def = createDefaultKhatmah();
    await db.put('khatmah', def, 'active');
    return def;
  }
  return plan;
}

export async function saveKhatmah(plan: KhatmahPlan): Promise<void> {
  const db = await getDB();
  await db.put('khatmah', plan, 'active');
}

/* ==================== Adhkar Daily & Stats ==================== */

export async function loadAdhkarDaily(dateKey: string): Promise<AdhkarDailyRecord> {
  const db = await getDB();
  const rec = await db.get('adhkarDaily', dateKey);
  return (
    rec ?? {
      dateKey,
      counts: {},
      completedCategories: [],
      updatedAt: new Date().toISOString(),
    }
  );
}

export async function listAllAdhkarDaily(): Promise<AdhkarDailyRecord[]> {
  const db = await getDB();
  const all = await db.getAll('adhkarDaily');
  return all.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

export async function saveAdhkarDaily(record: AdhkarDailyRecord): Promise<void> {
  const db = await getDB();
  await db.put('adhkarDaily', record);
}

export async function loadAdhkarStats(): Promise<AdhkarCumulativeStats> {
  const db = await getDB();
  const stats = await db.get('adhkarStats', 'totals');
  return stats ?? DEFAULT_ADHKAR_STATS;
}

export async function saveAdhkarStats(stats: AdhkarCumulativeStats): Promise<void> {
  const db = await getDB();
  await db.put('adhkarStats', stats, 'totals');
}

/* ==================== Tasbih Phrases & Daily ==================== */

export async function loadTasbihPhrases(): Promise<TasbihPhrase[]> {
  const db = await getDB();
  const existing = await db.getAll('tasbihPhrases');
  if (existing.length === 0) {
    const tx = db.transaction('tasbihPhrases', 'readwrite');
    for (const p of PRESET_TASBIH_PHRASES) {
      await tx.store.put(p);
    }
    await tx.done;
    return PRESET_TASBIH_PHRASES;
  }
  return existing.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function saveTasbihPhrase(phrase: TasbihPhrase): Promise<void> {
  const db = await getDB();
  await db.put('tasbihPhrases', phrase);
}

export async function deleteTasbihPhrase(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('tasbihPhrases', id);
}

export async function loadTasbihDaily(dateKey: string): Promise<TasbihDailyRecord> {
  const db = await getDB();
  const rec = await db.get('tasbihDaily', dateKey);
  return (
    rec ?? {
      dateKey,
      count: 0,
      byPhrase: {},
      updatedAt: new Date().toISOString(),
    }
  );
}

export async function listAllTasbihDaily(): Promise<TasbihDailyRecord[]> {
  const db = await getDB();
  const all = await db.getAll('tasbihDaily');
  return all.sort((a, b) => b.dateKey.localeCompare(a.dateKey));
}

export async function saveTasbihDaily(record: TasbihDailyRecord): Promise<void> {
  const db = await getDB();
  await db.put('tasbihDaily', record);
}

/* ==================== Persistent Storage Helper ==================== */

export interface StoragePersistenceStatus {
  supported: boolean;
  persisted: boolean;
  usageBytes?: number;
  quotaBytes?: number;
}

export async function requestAndCheckPersistentStorage(): Promise<StoragePersistenceStatus> {
  if (typeof navigator === 'undefined' || !navigator.storage) {
    return { supported: false, persisted: false };
  }
  let persisted = false;
  try {
    if (typeof navigator.storage.persisted === 'function') {
      persisted = await navigator.storage.persisted();
    }
    if (!persisted && typeof navigator.storage.persist === 'function') {
      persisted = await navigator.storage.persist();
    }
  } catch {
    // Ignore permission prompt blocks in iframes
  }

  let usageBytes: number | undefined;
  let quotaBytes: number | undefined;
  try {
    if (typeof navigator.storage.estimate === 'function') {
      const est = await navigator.storage.estimate();
      usageBytes = est.usage;
      quotaBytes = est.quota;
    }
  } catch {
    // Ignore estimate errors
  }

  return {
    supported: true,
    persisted,
    usageBytes,
    quotaBytes,
  };
}
