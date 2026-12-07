import React, { useEffect, useState } from 'react';
import { BookOpenText, Check, ChevronLeft, ChevronRight, Copy, X } from 'lucide-react';
import type { EnrichedAyah } from '../../types/domain';
import { useAppSettings } from '../../hooks/useAppSettings';
import { formatSurahName } from '../../i18n';
import { stripLeadingBasmalah } from '../../lib/arabicSearch';
import { getTafsirText, loadTafsirDataset, type TafsirDataset } from '../../lib/tafsirStore';

interface TafsirModalProps {
  ayah: EnrichedAyah | null;
  onClose: () => void;
  onStepAyah: (delta: number) => void;
}

export const TafsirModal: React.FC<TafsirModalProps> = ({ ayah, onClose, onStepAyah }) => {
  const { locale, isRtl, formatNum } = useAppSettings();
  const [dataset, setDataset] = useState<TafsirDataset | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!ayah) return;
    let active = true;
    setLoading(true);
    setError(false);
    loadTafsirDataset()
      .then((d) => {
        if (active) {
          setDataset(d);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) {
          setError(true);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [ayah]);

  if (!ayah) return null;

  const tafsirText = getTafsirText(dataset, ayah.n);
  const cleanAyah = stripLeadingBasmalah(ayah.surahNumber, ayah.nInSurah, ayah.text);
  const surahTitle = formatSurahName(ayah.surahName, ayah.surahEnglishName, locale);
  const PrevIcon = isRtl ? ChevronRight : ChevronLeft;
  const NextIcon = isRtl ? ChevronLeft : ChevronRight;

  const handleCopyTafsir = async () => {
    if (!tafsirText) return;
    const payload = `${cleanAyah}\n[${ayah.surahName} : ${ayah.nInSurah}]\n\nالتفسير الميسر:\n${tafsirText}`;
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={locale === 'ar' ? 'التفسير الميسر' : 'Tafsir Al-Muyassar'}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[82dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:rounded-3xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="flex shrink-0 items-center justify-between gap-2 border-b px-4 py-3"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex min-w-0 items-center gap-2">
            <BookOpenText className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                {surahTitle} · {locale === 'ar' ? `الآية ${formatNum(ayah.nInSurah)}` : `Ayah ${formatNum(ayah.nInSurah)}`}
              </h2>
              <p className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {locale === 'ar'
                  ? 'التفسير الميسر — مجمع الملك فهد'
                  : 'Tafsir Al-Muyassar (Arabic) — King Fahd Complex'}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {tafsirText && (
              <button
                type="button"
                onClick={handleCopyTafsir}
                aria-label={locale === 'ar' ? 'نسخ التفسير' : 'Copy Tafsir'}
                className="smooth-press flex h-8 w-8 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: copied ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                  color: copied ? 'var(--accent)' : 'var(--text-secondary)',
                }}
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={locale === 'ar' ? 'إغلاق' : 'Close'}
              className="smooth-press flex h-8 w-8 items-center justify-center rounded-xl"
              style={{ color: 'var(--text-muted)' }}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="app-scroll flex-1 space-y-3.5 p-4">
          {/* Ayah Box */}
          <div
            dir="rtl"
            className="selectable-text rounded-2xl border p-3.5 text-right font-quran text-xl leading-[2.05]"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            {cleanAyah}
          </div>

          {/* Tafsir Body */}
          {loading ? (
            <div className="py-6 text-center text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              {locale === 'ar' ? 'جارٍ تحميل التفسير الميسر...' : 'Loading Tafsir Al-Muyassar...'}
            </div>
          ) : error || !tafsirText ? (
            <div className="py-6 text-center text-xs font-medium" style={{ color: 'var(--danger)' }}>
              {locale === 'ar'
                ? 'تعذر تحميل التفسير. تأكد من الاتصال بالإنترنت في المرة الأولى لحفظه محلياً.'
                : 'Could not load Tafsir. Connect once to cache it offline.'}
            </div>
          ) : (
            <div
              dir="rtl"
              className="selectable-text text-right text-[15px] leading-[1.95]"
              style={{ color: 'var(--text-primary)' }}
            >
              {tafsirText}
            </div>
          )}
        </div>

        {/* Footer Prev / Next Ayah Navigation */}
        <div
          className="pb-safe flex shrink-0 items-center justify-between gap-2 border-t px-4 py-2.5"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            disabled={ayah.n <= 1}
            onClick={() => onStepAyah(-1)}
            className="smooth-press flex min-h-[38px] items-center gap-1 rounded-xl border px-3 text-xs font-bold disabled:opacity-35"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <PrevIcon className="h-4 w-4" />
            <span>{locale === 'ar' ? 'الآية السابقة' : 'Previous'}</span>
          </button>

          <span className="tabular-nums text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            {formatNum(ayah.nInSurah)}
          </span>

          <button
            type="button"
            disabled={ayah.n >= 6236}
            onClick={() => onStepAyah(1)}
            className="smooth-press flex min-h-[38px] items-center gap-1 rounded-xl border px-3 text-xs font-bold disabled:opacity-35"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <span>{locale === 'ar' ? 'الآية التالية' : 'Next'}</span>
            <NextIcon className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
