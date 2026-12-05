import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useAppSettings } from '../../hooks/useAppSettings';
import { formatSurahName } from '../../i18n';
import {
  searchQuranIndex,
  type IndexedAyah,
} from '../../lib/arabicSearch';
import { toArabicIndicDigits } from '../../lib/dateUtils';
import type { EnrichedAyah } from '../../types/domain';

interface QuranSearchModalProps {
  isOpen: boolean;
  searchIndex: IndexedAyah[];
  onClose: () => void;
  onSelectResult: (ayah: EnrichedAyah) => void;
}

export const QuranSearchModal: React.FC<QuranSearchModalProps> = ({
  isOpen,
  searchIndex,
  onClose,
  onSelectResult,
}) => {
  const { locale, t, formatNum } = useAppSettings();
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    if (query.trim().length < 2) return [];
    return searchQuranIndex(searchIndex, query, 80);
  }, [searchIndex, query]);

  if (!isOpen) return null;

  const sampleQueries =
    locale === 'ar'
      ? ['الحمد لله رب العالمين', 'ربنا آتنا في الدنيا', 'إن مع العسر يسرا', 'ألا بذكر الله تطمئن']
      : ['2:255', 'Al-Kahf', 'Al-Mulk', 'الحمد لله رب العالمين'];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.quran.searchModal.dialogAria}
      className="absolute inset-0 z-40 flex flex-col"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Header */}
      <div
        className="flex h-14 shrink-0 items-center gap-2 border-b px-3"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2"
            style={{ color: 'var(--text-muted)' }}
          />
          <label htmlFor="quran-instant-search" className="sr-only">
            {t.quran.searchModal.inputSr}
          </label>
          <input
            id="quran-instant-search"
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.quran.searchModal.placeholder}
            className="w-full rounded-xl border py-2 ps-9 pe-3 text-base"
            style={{
              backgroundColor: 'var(--bg-canvas)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          />
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label={t.quran.searchModal.closeAria}
          className="smooth-press flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
          style={{ color: 'var(--text-secondary)' }}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Results List */}
      <div className="app-scroll flex-1 p-3">
        {query.trim().length < 2 ? (
          <div
            className="rounded-2xl border p-5 text-center"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <p className="text-sm font-semibold">{t.quran.searchModal.offlineHintTitle}</p>
            <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {t.quran.searchModal.offlineHintDesc}
            </p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {sampleQueries.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => setQuery(sample)}
                  className="smooth-press min-h-[38px] rounded-lg border px-3 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {sample}
                </button>
              ))}
            </div>
          </div>
        ) : results.length === 0 ? (
          <div
            className="rounded-2xl border p-6 text-center"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <p className="text-sm font-semibold">{t.quran.searchModal.noResultsTitle(query)}</p>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              {t.quran.searchModal.noResultsDesc}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            <p className="px-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              {t.quran.searchModal.resultsCount(formatNum(results.length), results.length >= 80)}
            </p>

            {results.map(({ ayah }) => {
              const localizedSurah = formatSurahName(
                ayah.surahName,
                ayah.surahEnglishName,
                locale
              );
              return (
                <button
                  key={ayah.n}
                  type="button"
                  onClick={() => {
                    onSelectResult(ayah);
                    onClose();
                  }}
                  className="w-full rounded-2xl border p-3.5 text-start transition-colors"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="mb-1.5 text-xs" style={{ color: 'var(--accent)' }}>
                    <span className="font-semibold">{localizedSurah}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">
                      {t.quran.ayahLabel(formatNum(ayah.nInSurah))}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span className="tabular-nums">
                      {t.quran.pageLabel(formatNum(ayah.page))}
                    </span>
                  </div>
                  <p
                    dir="rtl"
                    className="font-quran text-right text-lg"
                    style={{ color: 'var(--text-primary)', lineHeight: 2.05 }}
                  >
                    {ayah.text} ﴿{toArabicIndicDigits(ayah.nInSurah)}﴾
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
