import type { FullBackupPayload } from '../types/domain';
import {
  createDefaultKhatmah,
  DEFAULT_ADHKAR_STATS,
  DEFAULT_READING_POSITION,
  DEFAULT_SETTINGS,
  getDB,
  listAllAdhkarDaily,
  listAllTasbihDaily,
  listBookmarks,
  loadAdhkarStats,
  loadKhatmah,
  loadReadingPosition,
  loadSettings,
  loadTasbihPhrases,
} from './database';

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

const VALID_DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validates an untrusted parsed JSON backup object strictly before touching IndexedDB.
 * Pure function so it can also be unit-tested deterministically.
 */
export function validateBackupPayload(
  raw: unknown,
  locale: 'ar' | 'en' = 'ar'
):
  | {
      valid: true;
      data: FullBackupPayload;
    }
  | {
      valid: false;
      error: string;
    } {
  const isEn = locale === 'en';
  if (!isPlainObject(raw)) {
    return {
      valid: false,
      error: isEn
        ? 'Backup file is not a valid JSON object.'
        : 'ملف النسخة الاحتياطية ليس كائن JSON صالحاً.',
    };
  }
  if (raw.appName !== 'noor-islamic-pwa' || raw.schemaVersion !== 1) {
    return {
      valid: false,
      error: isEn
        ? 'This file does not match the Noor backup schema (v1).'
        : 'هذا الملف لا يطابق صيغة النسخة الاحتياطية المعتمدة لتطبيق نور (الإصدار 1).',
    };
  }
  if (!isPlainObject(raw.settings)) {
    return {
      valid: false,
      error: isEn
        ? 'Settings data is missing or corrupted in this backup.'
        : 'بيانات الإعدادات مفقودة أو تالفة في النسخة الاحتياطية.',
    };
  }
  if (!['cream', 'emerald', 'dark', 'amoled'].includes(String(raw.settings.theme))) {
    return {
      valid: false,
      error: isEn
        ? 'Invalid theme value in backup file.'
        : 'قيمة السمة اللونية في النسخة الاحتياطية غير صالحة.',
    };
  }
  if (!isPlainObject(raw.readingPosition)) {
    return {
      valid: false,
      error: isEn
        ? 'Reading position is missing in backup file.'
        : 'بيانات موضع القراءة مفقودة في النسخة الاحتياطية.',
    };
  }
  const page = Number(raw.readingPosition.page);
  if (!Number.isInteger(page) || page < 1 || page > 604) {
    return {
      valid: false,
      error: isEn
        ? 'Mushaf page number in reading position is out of range (1–604).'
        : 'رقم صفحة المصحف في موضع القراءة خارج النطاق (1–604).',
    };
  }
  if (!Array.isArray(raw.bookmarks)) {
    return {
      valid: false,
      error: isEn ? 'Bookmarks array is corrupted.' : 'قائمة العلامات المرجعية تالفة.',
    };
  }
  for (const bm of raw.bookmarks) {
    if (
      !isPlainObject(bm) ||
      typeof bm.id !== 'string' ||
      typeof bm.page !== 'number' ||
      bm.page < 1 ||
      bm.page > 604
    ) {
      return {
        valid: false,
        error: isEn
          ? 'One of the bookmarks in the backup contains invalid data.'
          : 'إحدى العلامات المرجعية في الملف تحتوي على بيانات غير صالحة.',
      };
    }
  }
  if (!isPlainObject(raw.khatmah)) {
    return {
      valid: false,
      error: isEn ? 'Khatmah plan data is missing or corrupted.' : 'بيانات خطة الختمة مفقودة أو تالفة.',
    };
  }
  if (
    !Array.isArray(raw.adhkarDaily) ||
    !Array.isArray(raw.tasbihPhrases) ||
    !Array.isArray(raw.tasbihDaily)
  ) {
    return {
      valid: false,
      error: isEn
        ? 'Adhkar or Tasbih records are incomplete in this backup.'
        : 'سجلات الأذكار أو المسبحة غير مكتملة في الملف.',
    };
  }
  for (const rec of raw.adhkarDaily) {
    if (!isPlainObject(rec) || typeof rec.dateKey !== 'string' || !VALID_DATE_KEY.test(rec.dateKey)) {
      return {
        valid: false,
        error: isEn
          ? 'An Adhkar daily record has an invalid date key.'
          : 'أحد سجلات الأذكار اليومية يحمل تاريخاً غير صالح.',
      };
    }
  }
  for (const rec of raw.tasbihDaily) {
    if (!isPlainObject(rec) || typeof rec.dateKey !== 'string' || !VALID_DATE_KEY.test(rec.dateKey)) {
      return {
        valid: false,
        error: isEn
          ? 'A Tasbih daily record has an invalid date key.'
          : 'أحد سجلات المسبحة اليومية يحمل تاريخاً غير صالح.',
      };
    }
  }

  return { valid: true, data: raw as unknown as FullBackupPayload };
}

export async function exportFullBackup(): Promise<FullBackupPayload> {
  const [
    settings,
    readingPosition,
    bookmarks,
    khatmah,
    adhkarDaily,
    adhkarStats,
    tasbihPhrases,
    tasbihDaily,
  ] = await Promise.all([
    loadSettings(),
    loadReadingPosition(),
    listBookmarks(),
    loadKhatmah(),
    listAllAdhkarDaily(),
    loadAdhkarStats(),
    loadTasbihPhrases(),
    listAllTasbihDaily(),
  ]);

  return {
    schemaVersion: 1,
    appName: 'noor-islamic-pwa',
    exportedAt: new Date().toISOString(),
    settings,
    readingPosition,
    bookmarks,
    khatmah,
    adhkarDaily,
    adhkarStats,
    tasbihPhrases,
    tasbihDaily,
  };
}

export async function restoreFullBackupFromJson(
  jsonText: string,
  locale: 'ar' | 'en' = 'ar'
): Promise<
  | {
      ok: true;
      summary: { bookmarks: number; adhkarDays: number; tasbihPhrases: number };
    }
  | {
      ok: false;
      error: string;
    }
> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return {
      ok: false,
      error:
        locale === 'en'
          ? 'Could not parse file: invalid JSON syntax.'
          : 'تعذر قراءة الملف: صيغة JSON غير سليمة.',
    };
  }

  const check = validateBackupPayload(parsed, locale);
  if (!check.valid) {
    return { ok: false, error: check.error };
  }

  const payload = check.data;
  const db = await getDB();

  const tx = db.transaction(
    [
      'settings',
      'readingState',
      'bookmarks',
      'khatmah',
      'adhkarDaily',
      'adhkarStats',
      'tasbihPhrases',
      'tasbihDaily',
    ],
    'readwrite'
  );

  await tx.objectStore('settings').put({ ...DEFAULT_SETTINGS, ...payload.settings }, 'app-settings');
  await tx
    .objectStore('readingState')
    .put({ ...DEFAULT_READING_POSITION, ...payload.readingPosition }, 'current');

  await tx.objectStore('bookmarks').clear();
  for (const bm of payload.bookmarks) {
    await tx.objectStore('bookmarks').put(bm);
  }

  await tx.objectStore('khatmah').put({ ...createDefaultKhatmah(), ...payload.khatmah }, 'active');

  await tx.objectStore('adhkarDaily').clear();
  for (const rec of payload.adhkarDaily) {
    await tx.objectStore('adhkarDaily').put(rec);
  }

  await tx.objectStore('adhkarStats').put({ ...DEFAULT_ADHKAR_STATS, ...payload.adhkarStats }, 'totals');

  await tx.objectStore('tasbihPhrases').clear();
  for (const phrase of payload.tasbihPhrases) {
    await tx.objectStore('tasbihPhrases').put(phrase);
  }

  await tx.objectStore('tasbihDaily').clear();
  for (const rec of payload.tasbihDaily) {
    await tx.objectStore('tasbihDaily').put(rec);
  }

  await tx.done;

  return {
    ok: true,
    summary: {
      bookmarks: payload.bookmarks.length,
      adhkarDays: payload.adhkarDaily.length,
      tasbihPhrases: payload.tasbihPhrases.length,
    },
  };
}
