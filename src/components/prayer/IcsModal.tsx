import React, { useMemo, useState } from 'react';
import { CalendarPlus, CheckCircle2, X } from 'lucide-react';
import type { AppSettings } from '../../types/domain';
import { useAppSettings } from '../../hooks/useAppSettings';
import { resolveLocalizedLocation } from '../../i18n';
import {
  downloadIcsFile,
  generatePrayerCalendarIcs,
  type IcsAlarmTiming,
  type IcsDurationDays,
} from '../../lib/icsGenerator';

interface IcsModalProps {
  isOpen: boolean;
  settings: AppSettings;
  onClose: () => void;
}

export const IcsModal: React.FC<IcsModalProps> = ({ isOpen, settings, onClose }) => {
  const { t, formatNum } = useAppSettings();
  const [days, setDays] = useState<IcsDurationDays>(7);
  const [alarmTiming, setAlarmTiming] = useState<IcsAlarmTiming>('on_time');
  const [generatedNotice, setGeneratedNotice] = useState(false);

  const localizedLocation = useMemo(
    () => resolveLocalizedLocation(settings.location, t),
    [settings.location, t]
  );

  if (!isOpen) return null;

  const handleGenerateAndDownload = () => {
    const icsText = generatePrayerCalendarIcs({
      settings,
      days,
      alarmTiming,
    });
    const filename = `noor-prayers-${settings.location.cityId}-${days}d.ics`;
    downloadIcsFile(icsText, filename);
    setGeneratedNotice(true);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.prayer.icsModal.dialogAria}
      className="absolute inset-0 z-50 flex flex-col"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      <div
        className="flex h-14 shrink-0 items-center justify-between border-b px-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <h2 className="text-base font-bold">{t.prayer.icsModal.title}</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.prayer.icsModal.closeAria}
          className="smooth-press flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="app-scroll flex-1 space-y-4 p-4">
        <div
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <h3 className="text-sm font-bold">{t.prayer.icsModal.whyTitle}</h3>
          <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {t.prayer.icsModal.whyDesc(localizedLocation.cityName)}
          </p>
        </div>

        {/* Duration Selection */}
        <div
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <span className="block text-sm font-bold">{t.prayer.icsModal.step1Duration}</span>
          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            {([7, 30] as const).map((d) => {
              const active = days === d;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => {
                    setDays(d);
                    setGeneratedNotice(false);
                  }}
                  className="smooth-press min-h-[46px] rounded-xl border px-2 text-xs font-semibold"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--bg-subtle)',
                    borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                  }}
                >
                  {t.prayer.icsModal.durationOption(formatNum(d), formatNum(d * 5))}
                </button>
              );
            })}
          </div>
        </div>

        {/* Alarm Timing Selection */}
        <div
          className="rounded-2xl border p-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <span className="block text-sm font-bold">{t.prayer.icsModal.step2Timing}</span>
          <div className="mt-2.5 grid grid-cols-2 gap-2.5">
            {(
              [
                { id: 'on_time', label: t.prayer.icsModal.onTimeOption },
                { id: 'before_10m', label: t.prayer.icsModal.before10mOption },
              ] as const
            ).map((opt) => {
              const active = alarmTiming === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setAlarmTiming(opt.id);
                    setGeneratedNotice(false);
                  }}
                  className="smooth-press min-h-[46px] rounded-xl border px-2 text-xs font-semibold"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--bg-subtle)',
                    borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={handleGenerateAndDownload}
          className="smooth-press flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-text)',
          }}
        >
          <CalendarPlus className="h-5 w-5 shrink-0" />
          <span className="truncate">{t.prayer.icsModal.generateDownloadBtn}</span>
        </button>

        {generatedNotice && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-2xl border p-3.5 text-xs leading-relaxed"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent)',
              color: 'var(--text-primary)',
            }}
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <span>{t.prayer.icsModal.generatedSuccessNotice}</span>
          </div>
        )}
      </div>
    </div>
  );
};
