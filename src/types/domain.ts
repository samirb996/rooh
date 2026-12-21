import type { LocaleCode } from '../i18n/types';

export type AppTheme = 'cream' | 'emerald' | 'dark' | 'amoled';
export type ThemePreference = 'system' | AppTheme;
export type OrientationMode = 'auto' | 'portrait' | 'landscape';
export type LandscapeRotationDir = 'cw' | 'ccw';
export type LanguagePreference = 'system' | LocaleCode;
export type MainTab = 'home' | 'quran' | 'listen' | 'adhkar' | 'tasbih' | 'prayer' | 'settings';
export type TasbihBeadStyle = 'emerald' | 'pearl' | 'amber' | 'onyx';
export type MushafViewMode = 'page' | 'list';
export type QuranFontFamily = 'amiri' | 'uthmanic';
export type DayBoundaryMode = 'midnight' | 'fajr';

export type AdhkarCategoryId =
  | 'morning'
  | 'evening'
  | 'after_prayer'
  | 'sleep'
  | 'wakeup'
  | 'mosque_home'
  | 'ruqyah'
  | 'duas'
  | 'sunnah_surahs';

export type CalculationMethodId =
  | 'UmmAlQura'
  | 'MuslimWorldLeague'
  | 'Dubai'
  | 'Egyptian'
  | 'Qatar'
  | 'Kuwait'
  | 'Karachi'
  | 'NorthAmerica';

export type MadhabId = 'Shafi' | 'Hanafi';

export type AdhanVoiceId =
  | 'makkah'
  | 'madinah'
  | 'aqsa'
  | 'alafasy-fajr'
  | 'qatami'
  | 'abdulbasit'
  | 'ali-mulla'
  | 'cairo'
  | 'makkah-takbir'
  | 'madinah-takbir'
  | 'aqsa-takbir'
  | 'qatami-takbir';

export type AdhanSoundId = 'silent' | AdhanVoiceId;

export type PrayerCalendarMode = 'hijri' | 'gregorian';
export type PersistentPrayerMode = 'off' | 'before_1h' | 'always';

export type PrayerSoundSettings = Partial<
  Record<'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha', AdhanSoundId>
>;

export interface PrayerMinuteOffsets {
  fajr: number;
  sunrise: number;
  dhuhr: number;
  asr: number;
  maghrib: number;
  isha: number;
}

export interface UserLocationConfig {
  cityId: string;
  cityName: string;
  countryName: string;
  latitude: number;
  longitude: number;
  timeZone?: string;
  isCustomGps: boolean;
}

export interface AppSettings {
  language: LocaleCode;
  languageMode?: LanguagePreference;
  theme: AppTheme;
  themeMode?: ThemePreference;
  orientationMode?: OrientationMode;
  landscapeRotationDir?: LandscapeRotationDir;
  quranViewMode: MushafViewMode;
  quranFontSize: number; // 20..42 px
  quranFontFamily: QuranFontFamily;
  quranBrightness?: number; // 55..100 (% comfort brightness, default 100 = device brightness)
  keepScreenAwake?: boolean; // Screen Wake Lock during Quran reading/audio, default true
  adhkarFontSize: number; // 18..34 px
  reciterId: string;
  dayBoundary: DayBoundaryMode;
  autoAdvanceAdhkar: boolean;
  hapticEnabled: boolean;
  soundClickEnabled: boolean;
  tasbihBeadStyle?: TasbihBeadStyle;
  adhanVoiceId?: AdhanVoiceId;
  prayerSounds?: PrayerSoundSettings;
  prayerCalendarMode?: PrayerCalendarMode;
  notificationsEnabled?: boolean;
  adhanNotificationsEnabled?: boolean;
  persistentNextPrayerNotification?: boolean;
  persistentNextPrayerMode?: PersistentPrayerMode;
  prePrayerReminderMinutes?: 0 | 5 | 10 | 15;
  location: UserLocationConfig;
  calculationMethod: CalculationMethodId;
  madhab: MadhabId;
  prayerOffsets: PrayerMinuteOffsets;
}

export interface SajdaInfo {
  id: number;
  recommended: boolean;
  obligatory: boolean;
}

export interface QuranAyah {
  n: number; // 1..6236
  nInSurah: number;
  text: string;
  page: number; // 1..604
  juz: number; // 1..30
  hizbQuarter: number; // 1..240
  sajda: boolean | SajdaInfo;
}

export interface QuranSurah {
  number: number; // 1..114
  name: string;
  englishName: string;
  revelationType: 'Meccan' | 'Medinan';
  startPage: number;
  ayahCount: number;
  ayahs: QuranAyah[];
}

export interface QuranDataset {
  edition: string;
  source: string;
  surahs: QuranSurah[];
}

export interface EnrichedAyah extends QuranAyah {
  surahNumber: number;
  surahName: string;
  surahEnglishName: string;
  revelationType: 'Meccan' | 'Medinan';
}

export interface ReadingPosition {
  page: number;
  surahNumber: number;
  ayahNumber: number;
  updatedAt: string;
}

export interface QuranBookmark {
  id: string;
  page: number;
  surahNumber: number;
  surahName: string;
  surahEnglishName?: string;
  ayahNumber: number;
  globalAyahNumber: number;
  ayahSnippet: string;
  note: string;
  createdAt: string;
}

export interface KhatmahPlan {
  isActive: boolean;
  targetDays: number;
  startDate: string; // YYYY-MM-DD
  currentPage: number; // 1..604 (pages completed up to currentPage - 1, or 0..604 completedCount)
  completedPagesCount: number; // 0..604
  dailyLog: Record<string, number>; // YYYY-MM-DD -> pages read that day
  completedKhatmahs: number;
  updatedAt: string;
}

export interface AdhkarItem {
  id: string;
  text: string;
  count: number;
  source: string;
  surahNumber?: number;
  timing?: string;
  virtue?: string;
}

export interface AdhkarCategory {
  id: AdhkarCategoryId | string;
  title: string;
  subtitle: string;
  icon: string;
  items: AdhkarItem[];
}

export interface AdhkarDataset {
  source: string;
  license: string;
  categories: AdhkarCategory[];
}

export interface AdhkarDailyRecord {
  dateKey: string; // YYYY-MM-DD
  counts: Record<string, number>; // itemId -> completed repetitions today
  completedCategories: string[];
  updatedAt: string;
}

export interface AdhkarCumulativeStats {
  totalRepetitions: number;
  completedDaysCount: number;
  lastActiveDate: string | null;
}

export interface TasbihPhrase {
  id: string;
  text: string;
  virtue?: string;
  defaultTarget: number; // 33 | 99 | 100 | 0 (open)
  isCustom: boolean;
  totalCount: number;
  createdAt: string;
}

export interface TasbihDailyRecord {
  dateKey: string; // YYYY-MM-DD
  count: number;
  byPhrase: Record<string, number>;
  updatedAt: string;
}

export interface DataManifest {
  generatedAt: string;
  integrityVerified: boolean;
  files: {
    'quran-uthmani.json': {
      source: string;
      license: string;
      surahCount: number;
      ayahCount: number;
      pageCount: number;
      juzCount: number;
      hizbQuarterCount: number;
      sajdaCount: number;
      bytes: number;
      sha256: string;
    };
    'adhkar.json': {
      source: string;
      license: string;
      categoryCount: number;
      itemCount: number;
      bytes: number;
      sha256: string;
    };
  };
  optionalFont?: {
    available: boolean;
    path?: string;
    bytes?: number;
    sha256?: string;
    source?: string;
  };
}

export interface FullBackupPayload {
  schemaVersion: 1;
  appName: 'noor-islamic-pwa';
  exportedAt: string;
  settings: AppSettings;
  readingPosition: ReadingPosition;
  bookmarks: QuranBookmark[];
  khatmah: KhatmahPlan;
  adhkarDaily: AdhkarDailyRecord[];
  adhkarStats: AdhkarCumulativeStats;
  tasbihPhrases: TasbihPhrase[];
  tasbihDaily: TasbihDailyRecord[];
}
