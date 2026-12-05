import { toWesternDigits } from '../lib/dateUtils';
import type { UserLocationConfig } from '../types/domain';
import {
  DEFAULT_LOCALE,
  getLocaleBundle,
  isSupportedLocale,
  LOCALE_REGISTRY,
  resolveUrlLocaleOverride,
  SUPPORTED_LOCALES,
  type RegisteredLocale,
} from './registry';
import type { LocaleCode, LocaleDefinition, TextDirection, TranslationDictionary } from './types';

export {
  DEFAULT_LOCALE,
  getLocaleBundle,
  isSupportedLocale,
  LOCALE_REGISTRY,
  resolveUrlLocaleOverride,
  SUPPORTED_LOCALES,
};
export type {
  LocaleCode,
  LocaleDefinition,
  RegisteredLocale,
  TextDirection,
  TranslationDictionary,
};

/**
 * Formats UI numbers strictly into unified Western numerals (`0123456789`) across ALL locales
 * so Arabic and English never mix numeral systems.
 */
export function formatLocaleDigits(value: number | string, _locale?: LocaleCode): string {
  return toWesternDigits(value);
}

/**
 * Formats a Surah display name according to the active UI language.
 */
export function formatSurahName(
  surahNameAr: string,
  surahEnglishName: string | undefined,
  locale: LocaleCode
): string {
  if (locale === 'ar' || !surahEnglishName) {
    return surahNameAr;
  }
  return `Surah ${surahEnglishName}`;
}

/**
 * Resolves the localized city & country display names for built-in offline cities,
 * falling back to the user's custom GPS / manual name.
 */
export function resolveLocalizedLocation(
  location: UserLocationConfig,
  dict: TranslationDictionary
): { cityName: string; countryName: string } {
  const builtIn = dict.prayer.cities[location.cityId];
  if (builtIn) {
    return {
      cityName: builtIn.name,
      countryName: builtIn.country,
    };
  }
  if (location.cityId === 'gps') {
    return {
      cityName: dict.prayer.cityModal.gpsLocationName,
      countryName: location.countryName,
    };
  }
  return {
    cityName: location.cityName,
    countryName: location.countryName,
  };
}
