import { arDictionary } from './locales/ar';
import { enDictionary } from './locales/en';
import type { LocaleCode, LocaleDefinition, TranslationDictionary } from './types';

export interface RegisteredLocale {
  meta: LocaleDefinition;
  dictionary: TranslationDictionary;
}

/**
 * Central Language Registry.
 * Adding a new language in the future requires ONLY:
 * 1. Creating `src/i18n/locales/<code.ts>` implementing `TranslationDictionary`
 * 2. Adding an entry to `LOCALE_REGISTRY` below.
 * UI selectors, `<html lang/dir>`, date/clock formatters, and unit tests discover all locales automatically!
 */
export const LOCALE_REGISTRY: Record<LocaleCode, RegisteredLocale> = {
  ar: {
    meta: {
      code: 'ar',
      nativeName: 'العربية',
      englishName: 'Arabic',
      dir: 'rtl',
      bcp47: 'ar-EG-u-nu-latn',
      hijriBcp47: 'ar-SA-u-ca-islamic-umalqura-nu-latn',
      clockBcp47: 'ar-EG-u-nu-latn',
      useArabicIndicDigits: false,
    },
    dictionary: arDictionary,
  },
  en: {
    meta: {
      code: 'en',
      nativeName: 'English',
      englishName: 'English',
      dir: 'ltr',
      bcp47: 'en-US',
      hijriBcp47: 'en-u-ca-islamic-umalqura-nu-latn',
      clockBcp47: 'en-US',
      useArabicIndicDigits: false,
    },
    dictionary: enDictionary,
  },
};

export const SUPPORTED_LOCALES: LocaleDefinition[] = Object.values(LOCALE_REGISTRY).map(
  (entry) => entry.meta
);

export const DEFAULT_LOCALE: LocaleCode = 'ar';

export function isSupportedLocale(value: unknown): value is LocaleCode {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(LOCALE_REGISTRY, value);
}

export function getLocaleBundle(code?: string | null): RegisteredLocale {
  if (code && isSupportedLocale(code)) {
    return LOCALE_REGISTRY[code];
  }
  return LOCALE_REGISTRY[DEFAULT_LOCALE];
}

/**
 * Resolves initial locale if `?lang=` URL parameter is passed (e.g. `?lang=en` or `?lang=ar`).
 */
export function resolveUrlLocaleOverride(): LocaleCode | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('lang')?.trim().toLowerCase();
    if (q && isSupportedLocale(q)) {
      return q;
    }
  } catch {
    // Ignore URL parse errors
  }
  return null;
}
