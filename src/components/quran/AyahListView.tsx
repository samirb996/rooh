import React from 'react';
import {
  Bookmark,
  BookOpenText,
  Copy,
  Play,
  Share2,
} from 'lucide-react';
import type { EnrichedAyah } from '../../types/domain';
import { useAppSettings } from '../../hooks/useAppSettings';
import { formatSurahName } from '../../i18n';
import { stripLeadingBasmalah } from '../../lib/arabicSearch';
import { toArabicIndicDigits } from '../../lib/dateUtils';

interface AyahListViewProps {
  page: number;
  ayahs: EnrichedAyah[];
  fontSize: number;
  playingAyahGlobalNumber: number | null;
  bookmarkedAyahNumbers: Set<number>;
  onPlayAyah: (ayah: EnrichedAyah) => void;
  onTafsirAyah?: (ayah: EnrichedAyah) => void;
  onToggleBookmark: (ayah: EnrichedAyah) => void;
  onCopyAyah: (ayah: EnrichedAyah) => void;
  onShareAyah: (ayah: EnrichedAyah) => void;
  onChangePage: (nextPage: number) => void;
}

export const AyahListView: React.FC<AyahListViewProps> = ({
  ayahs,
  fontSize,
  playingAyahGlobalNumber,
  bookmarkedAyahNumbers,
  onPlayAyah,
  onTafsirAyah,
  onToggleBookmark,
  onCopyAyah,
  onShareAyah,
}) => {
  const { locale, t, formatNum } = useAppSettings();

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="app-scroll flex-1 space-y-3 px-3 pt-[58px] pb-4">
        {ayahs.map((ayah) => {
          const isPlaying = playingAyahGlobalNumber === ayah.n;
          const isBookmarked = bookmarkedAyahNumbers.has(ayah.n);
          const cleanText = stripLeadingBasmalah(ayah.surahNumber, ayah.nInSurah, ayah.text);
          const showBasmalah =
            ayah.nInSurah === 1 && ayah.surahNumber !== 1 && ayah.surahNumber !== 9;
          const localizedSurah = formatSurahName(
            ayah.surahName,
            ayah.surahEnglishName,
            locale
          );

          return (
            <article
              key={ayah.n}
              className="rounded-2xl border p-4 transition-colors"
              style={{
                backgroundColor: isPlaying ? 'var(--accent-soft)' : 'var(--bg-surface)',
                borderColor: isPlaying ? 'var(--accent)' : 'var(--border-subtle)',
              }}
            >
              {/* Card Header: Unboxed clean metadata */}
              <div className="mb-2.5 flex items-center justify-between">
                <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {localizedSurah}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span className="tabular-nums">
                    {t.quran.ayahLabel(formatNum(ayah.nInSurah))}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span className="tabular-nums">{t.quran.juzLabel(formatNum(ayah.juz))}</span>
                  {ayah.sajda ? (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span style={{ color: 'var(--gold-ornament)' }}>{t.quran.sajdaPlace}</span>
                    </>
                  ) : null}
                </div>
              </div>

              {showBasmalah && (
                <p
                  dir="rtl"
                  className="font-quran mb-2 text-center text-base"
                  style={{ color: 'var(--gold-ornament)' }}
                >
                  بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                </p>
              )}

              {/* Selectable Uthmani Ayah Text — Strictly RTL */}
              <p
                dir="rtl"
                className="selectable-text font-quran text-right"
                style={{
                  fontSize: `${fontSize}px`,
                  lineHeight: 2.2,
                  color: 'var(--text-primary)',
                }}
              >
                {cleanText}{' '}
                <span style={{ color: 'var(--gold-ornament)' }}>
                  ﴿{toArabicIndicDigits(ayah.nInSurah)}﴾
                </span>
              </p>

              {/* Action Toolbar */}
              <div
                className="mt-3 flex items-center justify-end gap-1 border-t pt-2"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => onPlayAyah(ayah)}
                  aria-label={t.quran.ayahActions.playAria(localizedSurah, ayah.nInSurah)}
                  className="smooth-press flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl px-2.5 text-xs font-medium"
                  style={{ color: isPlaying ? 'var(--accent)' : 'var(--text-secondary)' }}
                >
                  <Play className="h-4 w-4" />
                </button>
                {onTafsirAyah && (
                  <button
                    type="button"
                    onClick={() => onTafsirAyah(ayah)}
                    aria-label={locale === 'ar' ? 'تفسير' : 'Tafsir'}
                    className="smooth-press flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl px-2.5 text-xs font-medium"
                    style={{ color: 'var(--accent)' }}
                  >
                    <BookOpenText className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onToggleBookmark(ayah)}
                  aria-label={
                    isBookmarked
                      ? t.quran.ayahActions.bookmarkRemoveAria(localizedSurah, ayah.nInSurah)
                      : t.quran.ayahActions.bookmarkAddedAria(localizedSurah, ayah.nInSurah)
                  }
                  className="smooth-press flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl px-2.5 text-xs font-medium"
                  style={{ color: isBookmarked ? 'var(--accent)' : 'var(--text-secondary)' }}
                >
                  <Bookmark className="h-4 w-4" fill={isBookmarked ? 'currentColor' : 'none'} />
                </button>
                <button
                  type="button"
                  onClick={() => onCopyAyah(ayah)}
                  aria-label={t.quran.ayahActions.copyAria(localizedSurah, ayah.nInSurah)}
                  className="smooth-press flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl px-2.5 text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Copy className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onShareAyah(ayah)}
                  aria-label={t.quran.ayahActions.shareImageAria(localizedSurah, ayah.nInSurah)}
                  className="smooth-press flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl px-2.5 text-xs font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <Share2 className="h-4 w-4" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
};
