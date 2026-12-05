import type { AppSettings } from '../types/domain';
import { getLocaleBundle, resolveLocalizedLocation } from '../i18n';
import {
  computeDailyPrayerSchedule,
  type PrayerId,
} from './prayerEngine';

export type IcsDurationDays = 7 | 30;
export type IcsAlarmTiming = 'on_time' | 'before_10m';

function formatIcsUtcTimestamp(date: Date): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const min = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${yyyy}${mm}${dd}T${hh}${min}${ss}Z`;
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\n/g, '\\n');
}

const OBLIGATORY_PRAYER_IDS: PrayerId[] = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];

/**
 * Generates an RFC 5545 compliant iCalendar (.ics) file string locally in the browser
 * for 7 or 30 days of exact local prayer times with localized VALARM triggers.
 * Pure deterministic function suitable for unit testing.
 */
export function generatePrayerCalendarIcs(params: {
  settings: AppSettings;
  days: IcsDurationDays;
  alarmTiming: IcsAlarmTiming;
  startDate?: Date;
}): string {
  const { settings, days, alarmTiming, startDate = new Date() } = params;
  const bundle = getLocaleBundle(settings.language);
  const dict = bundle.dictionary;
  const { cityName } = resolveLocalizedLocation(settings.location, dict);

  const dtStamp = formatIcsUtcTimestamp(new Date());
  const triggerValue = alarmTiming === 'before_10m' ? '-PT10M' : 'PT0S';
  const alarmDescSuffix =
    alarmTiming === 'before_10m'
      ? dict.prayer.icsModal.alarm10mSuffix
      : dict.prayer.icsModal.alarmNowSuffix;

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//Noor Offline Islamic PWA//Prayer Alarms ${bundle.meta.code.toUpperCase()}//EN`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(dict.prayer.icsModal.calName(cityName))}`,
    `X-WR-CALDESC:${escapeIcsText(dict.prayer.icsModal.calDesc(cityName))}`,
  ];

  for (let dayOffset = 0; dayOffset < days; dayOffset++) {
    const dayDate = new Date(
      startDate.getFullYear(),
      startDate.getMonth(),
      startDate.getDate() + dayOffset,
      12,
      0,
      0
    );

    const schedule = computeDailyPrayerSchedule(
      dayDate,
      settings.location.latitude,
      settings.location.longitude,
      settings.calculationMethod,
      settings.madhab,
      settings.prayerOffsets,
      settings.location.timeZone
    );

    const ymd = `${dayDate.getFullYear()}${String(dayDate.getMonth() + 1).padStart(2, '0')}${String(
      dayDate.getDate()
    ).padStart(2, '0')}`;

    for (const prayerId of OBLIGATORY_PRAYER_IDS) {
      const start = schedule[prayerId];
      const end = new Date(start.getTime() + 20 * 60 * 1000); // 20-minute calendar block
      const prayerName = dict.prayer.prayers[prayerId];
      const summary = dict.prayer.icsModal.eventSummary(prayerName, cityName);
      const description = dict.prayer.icsModal.eventDesc(prayerName, cityName);
      const uid = `noor-prayer-${ymd}-${prayerId}-${Math.round(settings.location.latitude * 100)}@noor.local`;

      lines.push(
        'BEGIN:VEVENT',
        `UID:${uid}`,
        `DTSTAMP:${dtStamp}`,
        `DTSTART:${formatIcsUtcTimestamp(start)}`,
        `DTEND:${formatIcsUtcTimestamp(end)}`,
        `SUMMARY:${escapeIcsText(summary)}`,
        `DESCRIPTION:${escapeIcsText(description)}`,
        `LOCATION:${escapeIcsText(cityName)}`,
        'STATUS:CONFIRMED',
        'TRANSP:TRANSPARENT',
        // Display + Sound alarm compatible across iOS Calendar & Android Calendar
        'BEGIN:VALARM',
        `TRIGGER:${triggerValue}`,
        'ACTION:DISPLAY',
        `DESCRIPTION:${escapeIcsText(`${prayerName} — ${alarmDescSuffix}`)}`,
        'END:VALARM',
        'BEGIN:VALARM',
        `TRIGGER:${triggerValue}`,
        'ACTION:AUDIO',
        'END:VALARM',
        'END:VEVENT'
      );
    }
  }

  lines.push('END:VCALENDAR');
  // RFC 5545 requires CRLF line endings
  return lines.join('\r\n') + '\r\n';
}

export function downloadIcsFile(icsContent: string, filename: string): void {
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}
