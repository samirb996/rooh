import type { CalculationMethodId } from '../types/domain';

export interface OfflineCityEntry {
  id: string;
  name: string;
  country: string;
  latitude: number;
  longitude: number;
  timeZone: string;
  recommendedMethod: CalculationMethodId;
}

export const OFFLINE_CITIES: OfflineCityEntry[] = [
  { id: 'makkah', name: 'مكة المكرمة', country: 'المملكة العربية السعودية', latitude: 21.4225, longitude: 39.8262, timeZone: 'Asia/Riyadh', recommendedMethod: 'UmmAlQura' },
  { id: 'madinah', name: 'المدينة المنورة', country: 'المملكة العربية السعودية', latitude: 24.4672, longitude: 39.6111, timeZone: 'Asia/Riyadh', recommendedMethod: 'UmmAlQura' },
  { id: 'riyadh', name: 'الرياض', country: 'المملكة العربية السعودية', latitude: 24.7136, longitude: 46.6753, timeZone: 'Asia/Riyadh', recommendedMethod: 'UmmAlQura' },
  { id: 'jeddah', name: 'جدة', country: 'المملكة العربية السعودية', latitude: 21.5433, longitude: 39.1728, timeZone: 'Asia/Riyadh', recommendedMethod: 'UmmAlQura' },
  { id: 'dammam', name: 'الدمام', country: 'المملكة العربية السعودية', latitude: 26.4207, longitude: 50.0888, timeZone: 'Asia/Riyadh', recommendedMethod: 'UmmAlQura' },
  { id: 'abha', name: 'أبها', country: 'المملكة العربية السعودية', latitude: 18.2164, longitude: 42.5053, timeZone: 'Asia/Riyadh', recommendedMethod: 'UmmAlQura' },
  { id: 'cairo', name: 'القاهرة', country: 'مصر', latitude: 30.0444, longitude: 31.2357, timeZone: 'Africa/Cairo', recommendedMethod: 'Egyptian' },
  { id: 'alexandria', name: 'الإسكندرية', country: 'مصر', latitude: 31.2001, longitude: 29.9187, timeZone: 'Africa/Cairo', recommendedMethod: 'Egyptian' },
  { id: 'alquds', name: 'القدس', country: 'فلسطين', latitude: 31.7767, longitude: 35.2345, timeZone: 'Asia/Jerusalem', recommendedMethod: 'MuslimWorldLeague' },
  { id: 'gaza', name: 'غزة', country: 'فلسطين', latitude: 31.5017, longitude: 34.4668, timeZone: 'Asia/Gaza', recommendedMethod: 'Egyptian' },
  { id: 'amman', name: 'عمّان', country: 'الأردن', latitude: 31.9539, longitude: 35.9106, timeZone: 'Asia/Amman', recommendedMethod: 'MuslimWorldLeague' },
  { id: 'damascus', name: 'دمشق', country: 'سوريا', latitude: 33.5138, longitude: 36.2765, timeZone: 'Asia/Damascus', recommendedMethod: 'MuslimWorldLeague' },
  { id: 'beirut', name: 'بيروت', country: 'لبنان', latitude: 33.8938, longitude: 35.5018, timeZone: 'Asia/Beirut', recommendedMethod: 'MuslimWorldLeague' },
  { id: 'baghdad', name: 'بغداد', country: 'العراق', latitude: 33.3152, longitude: 44.3661, timeZone: 'Asia/Baghdad', recommendedMethod: 'MuslimWorldLeague' },
  { id: 'kuwait', name: 'الكويت', country: 'الكويت', latitude: 29.3759, longitude: 47.9774, timeZone: 'Asia/Kuwait', recommendedMethod: 'Kuwait' },
  { id: 'doha', name: 'الدوحة', country: 'قطر', latitude: 25.2854, longitude: 51.531, timeZone: 'Asia/Qatar', recommendedMethod: 'Qatar' },
  { id: 'manama', name: 'المنامة', country: 'البحرين', latitude: 26.2285, longitude: 50.586, timeZone: 'Asia/Bahrain', recommendedMethod: 'UmmAlQura' },
  { id: 'abudhabi', name: 'أبوظبي', country: 'الإمارات العربية المتحدة', latitude: 24.4539, longitude: 54.3773, timeZone: 'Asia/Dubai', recommendedMethod: 'Dubai' },
  { id: 'dubai', name: 'دبي', country: 'الإمارات العربية المتحدة', latitude: 25.2048, longitude: 55.2708, timeZone: 'Asia/Dubai', recommendedMethod: 'Dubai' },
  { id: 'muscat', name: 'مسقط', country: 'سلطنة عُمان', latitude: 23.588, longitude: 58.3829, timeZone: 'Asia/Muscat', recommendedMethod: 'Dubai' },
  { id: 'sanaa', name: 'صنعاء', country: 'اليمن', latitude: 15.3694, longitude: 44.191, timeZone: 'Asia/Aden', recommendedMethod: 'UmmAlQura' },
  { id: 'khartoum', name: 'الخرطوم', country: 'السودان', latitude: 15.5007, longitude: 32.5599, timeZone: 'Africa/Khartoum', recommendedMethod: 'Egyptian' },
  { id: 'tripoli', name: 'طرابلس', country: 'ليبيا', latitude: 32.8872, longitude: 13.1913, timeZone: 'Africa/Tripoli', recommendedMethod: 'Egyptian' },
  { id: 'tunis', name: 'تونس', country: 'تونس', latitude: 36.8065, longitude: 10.1815, timeZone: 'Africa/Tunis', recommendedMethod: 'MuslimWorldLeague' },
  { id: 'algiers', name: 'الجزائر', country: 'الجزائر', latitude: 36.7538, longitude: 3.0588, timeZone: 'Africa/Algiers', recommendedMethod: 'MuslimWorldLeague' },
  { id: 'rabat', name: 'الرباط', country: 'المملكة المغربية', latitude: 34.0209, longitude: -6.8416, timeZone: 'Africa/Casablanca', recommendedMethod: 'MuslimWorldLeague' },
  { id: 'casablanca', name: 'الدار البيضاء', country: 'المملكة المغربية', latitude: 33.5731, longitude: -7.5898, timeZone: 'Africa/Casablanca', recommendedMethod: 'MuslimWorldLeague' },
  { id: 'nouakchott', name: 'نواكشوط', country: 'موريتانيا', latitude: 18.0735, longitude: -15.9582, timeZone: 'Africa/Nouakchott', recommendedMethod: 'MuslimWorldLeague' },
  { id: 'istanbul', name: 'إسطنبول', country: 'تركيا', latitude: 41.0082, longitude: 28.9784, timeZone: 'Europe/Istanbul', recommendedMethod: 'MuslimWorldLeague' },
  { id: 'karachi', name: 'كراتشي', country: 'باكستان', latitude: 24.8607, longitude: 67.0011, timeZone: 'Asia/Karachi', recommendedMethod: 'Karachi' },
  { id: 'jakarta', name: 'جاكرتا', country: 'إندونيسيا', latitude: -6.2088, longitude: 106.8456, timeZone: 'Asia/Jakarta', recommendedMethod: 'MuslimWorldLeague' },
  { id: 'kualalumpur', name: 'كوالالمبور', country: 'ماليزيا', latitude: 3.139, longitude: 101.6869, timeZone: 'Asia/Kuala_Lumpur', recommendedMethod: 'MuslimWorldLeague' },
  { id: 'london', name: 'لندن', country: 'المملكة المتحدة', latitude: 51.5074, longitude: -0.1278, timeZone: 'Europe/London', recommendedMethod: 'MuslimWorldLeague' },
  { id: 'paris', name: 'باريس', country: 'فرنسا', latitude: 48.8566, longitude: 2.3522, timeZone: 'Europe/Paris', recommendedMethod: 'MuslimWorldLeague' },
  { id: 'berlin', name: 'برلين', country: 'ألمانيا', latitude: 52.52, longitude: 13.405, timeZone: 'Europe/Berlin', recommendedMethod: 'MuslimWorldLeague' },
  { id: 'newyork', name: 'نيويورك', country: 'الولايات المتحدة', latitude: 40.7128, longitude: -74.006, timeZone: 'America/New_York', recommendedMethod: 'NorthAmerica' },
  { id: 'toronto', name: 'تورونتو', country: 'كندا', latitude: 43.6532, longitude: -79.3832, timeZone: 'America/Toronto', recommendedMethod: 'NorthAmerica' },
];
