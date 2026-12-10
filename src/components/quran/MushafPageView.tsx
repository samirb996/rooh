import React, { useEffect, useMemo, useRef } from 'react';
import type { EnrichedAyah } from '../../types/domain';
import { useAppSettings } from '../../hooks/useAppSettings';
import { formatSurahName } from '../../i18n';
import { stripLeadingBasmalah } from '../../lib/arabicSearch';
import { computeBalancedMushafMetrics } from '../../lib/quranIndex';
import { toArabicIndicDigits } from '../../lib/dateUtils';

interface MushafPageViewProps {
  page: number;
  ayahs: EnrichedAyah[];
  fontSize: number;
  controlsVisible: boolean;
  selectedAyahGlobalNumber: number | null;
  playingAyahGlobalNumber: number | null;
  bookmarkedAyahNumbers: Set<number>;
  onSelectAyah: (ayah: EnrichedAyah) => void;
  onToggleControls: () => void;
  onChangePage: (nextPage: number) => void;
}

export const MushafPageView: React.FC<MushafPageViewProps> = ({
  page,
  ayahs,
  fontSize,
  controlsVisible,
  selectedAyahGlobalNumber,
  playingAyahGlobalNumber,
  bookmarkedAyahNumbers,
  onSelectAyah,
  onToggleControls,
  onChangePage,
}) => {
  const { locale, isRtl, effectiveOrientation, t, formatNum } = useAppSettings();
  const scrollPaneRef = useRef<HTMLDivElement | null>(null);
  const ayahSpanRefs = useRef<Record<number, HTMLSpanElement | null>>({});
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const pointerDownPosRef = useRef<{ x: number; y: number; ayahN: number } | null>(null);
  const lastPointerTapTimeRef = useRef<number>(0);
  const prevPageRef = useRef<number>(page);
  const [flipDirection, setFlipDirection] = React.useState<'next' | 'prev' | null>(null);

  useEffect(() => {
    if (prevPageRef.current !== page) {
      setFlipDirection(page > prevPageRef.current ? 'next' : 'prev');
      prevPageRef.current = page;
    }
  }, [page]);

  const isLandscape = effectiveOrientation === 'landscape';
  const firstAyah = ayahs[0];
  const hizbNumber = firstAyah ? Math.ceil(firstAyah.hizbQuarter / 4) : 1;

  const metrics = useMemo(
    () => computeBalancedMushafMetrics(page, ayahs, fontSize, isLandscape),
    [page, ayahs, fontSize, isLandscape]
  );

  // Group consecutive ayahs on this page by Surah so Surah banners render cleanly mid-page (e.g. Juz Amma)
  const surahSections: {
    surahNumber: number;
    surahName: string;
    surahEnglishName?: string;
    items: EnrichedAyah[];
  }[] = [];

  for (const ayah of ayahs) {
    const lastSec = surahSections[surahSections.length - 1];
    if (lastSec && lastSec.surahNumber === ayah.surahNumber) {
      lastSec.items.push(ayah);
    } else {
      surahSections.push({
        surahNumber: ayah.surahNumber,
        surahName: ayah.surahName,
        surahEnglishName: ayah.surahEnglishName,
        items: [ayah],
      });
    }
  }

  const uniqueSurahNames = Array.from(
    new Set(
      surahSections.map((s) => formatSurahName(s.surahName, s.surahEnglishName, locale))
    )
  );

  useEffect(() => {
    if (selectedAyahGlobalNumber) {
      const targetEl = ayahSpanRefs.current[selectedAyahGlobalNumber];
      if (targetEl) {
        const timer = window.setTimeout(() => {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 40);
        return () => window.clearTimeout(timer);
      }
      return;
    }
    scrollPaneRef.current?.scrollTo({ top: 0 });
  }, [page, selectedAyahGlobalNumber]);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    const dy = e.changedTouches[0].clientY - touchStartY.current;
    touchStartX.current = null;
    touchStartY.current = null;

    // Horizontal swipe only when clearly horizontal (> 64px and > 1.5x vertical movement)
    if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.5) {
      if (isRtl) {
        if (dx > 0 && page < 604) onChangePage(page + 1);
        else if (dx < 0 && page > 1) onChangePage(page - 1);
      } else {
        if (dx < 0 && page < 604) onChangePage(page + 1);
        else if (dx > 0 && page > 1) onChangePage(page - 1);
      }
    }
  };

  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-elevated)' }}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* Quiet Pinned Top Mushaf Margin Header (Tap to reveal/hide reader buttons) */}
      <div
        className={`mx-auto w-full max-w-3xl shrink-0 px-4 transition-[padding] duration-200 sm:px-8 ${
          controlsVisible ? 'pt-[54px]' : 'pt-2'
        }`}
      >
        <button
          type="button"
          onClick={onToggleControls}
          aria-label={
            controlsVisible ? t.quran.reader.hideControlsAria : t.quran.reader.showControlsAria
          }
          className="flex min-h-[30px] w-full items-center justify-between gap-3 text-xs opacity-75 transition-opacity hover:opacity-100"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span className="tabular-nums shrink-0 font-medium">
            {t.quran.juzLabel(formatNum(firstAyah?.juz ?? 1))}،{' '}
            {t.quran.hizbLabel(formatNum(hizbNumber))}
          </span>
          <span className="truncate font-semibold" style={{ color: 'var(--text-primary)' }}>
            {uniqueSurahNames.join(' · ')}
          </span>
        </button>
      </div>

      {/* Edge-to-Edge Full-Screen Balanced Mushaf Body with Book Page-Flip Animation */}
      <div
        key={`mushaf-page-${page}`}
        ref={scrollPaneRef}
        className={`app-scroll flex min-h-0 flex-1 flex-col ${
          flipDirection === 'next'
            ? isRtl
              ? 'mushaf-flip-prev'
              : 'mushaf-flip-next'
            : flipDirection === 'prev'
              ? isRtl
                ? 'mushaf-flip-next'
                : 'mushaf-flip-prev'
              : ''
        }`}
        style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}
      >
        <article
          aria-label={t.quran.mushafPageAria(page)}
          className="mx-auto flex min-h-full w-full max-w-3xl flex-col px-4 py-1 pb-2 sm:px-8"
        >
          {/* Balanced Connected Uthmani Surah Sections — Strictly RTL */}
          <div
            className={`space-y-3 ${
              metrics.isCenteredOpeningPage ? 'my-auto py-4' : 'my-auto py-2'
            }`}
            dir="rtl"
          >
            {surahSections.map((section) => {
              const startsNewSurah = section.items[0]?.nInSurah === 1;
              const showBasmalah =
                startsNewSurah && section.surahNumber !== 1 && section.surahNumber !== 9;
              const revKey = section.items[0]?.revelationType === 'Medinan' ? 'Medinan' : 'Meccan';

              return (
                <div key={`${page}-${section.surahNumber}`}>
                  {startsNewSurah && (
                    <div className="mb-3">
                      <div
                        className="flex items-center justify-between rounded-xl border px-4 py-2 text-center"
                        style={{
                          backgroundColor: 'var(--gold-soft)',
                          borderColor: 'var(--border-strong)',
                        }}
                      >
                        <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                          {t.quran.revelation[revKey]}
                        </span>
                        <h2
                          className="font-quran text-xl font-normal"
                          style={{ color: 'var(--text-primary)', lineHeight: 1.55 }}
                        >
                          {section.surahName}
                          {locale !== 'ar' && section.surahEnglishName ? (
                            <>
                              {' '}
                              <span
                                className="ms-1.5 font-sans text-xs font-semibold"
                                style={{ color: 'var(--text-secondary)' }}
                                dir="ltr"
                              >
                                ({section.surahEnglishName})
                              </span>
                            </>
                          ) : null}
                        </h2>
                        <span
                          className="tabular-nums text-[11px]"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {t.quran.surahNumberLabel(formatNum(section.surahNumber))}
                        </span>
                      </div>

                      {showBasmalah && (
                        <p
                          className="font-quran mt-2.5 text-center"
                          style={{
                            fontSize: `${Math.max(20, metrics.fontSizePx - 1)}px`,
                            color: 'var(--text-primary)',
                            lineHeight: 1.8,
                          }}
                        >
                          بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                        </p>
                      )}
                    </div>
                  )}

                  {/* Full-Bleed Justified Mushaf Text */}
                  <div
                    className={`selectable-text font-quran ${
                      metrics.isCenteredOpeningPage ? 'text-center' : 'text-justify'
                    }`}
                    style={{
                      fontSize: `${metrics.fontSizePx}px`,
                      lineHeight: metrics.lineHeight,
                      color: 'var(--text-primary)',
                    }}
                  >
                    {section.items.map((ayah) => {
                      const isSelected = selectedAyahGlobalNumber === ayah.n;
                      const isPlaying = playingAyahGlobalNumber === ayah.n;
                      const isBookmarked = bookmarkedAyahNumbers.has(ayah.n);
                      const displayText = stripLeadingBasmalah(
                        ayah.surahNumber,
                        ayah.nInSurah,
                        ayah.text
                      );
                      const hasSajda = Boolean(ayah.sajda);
                      const localizedSurah = formatSurahName(
                        ayah.surahName,
                        ayah.surahEnglishName,
                        locale
                      );

                      return (
                        <span
                          key={ayah.n}
                          ref={(el) => {
                            ayahSpanRefs.current[ayah.n] = el;
                          }}
                          onPointerDown={(e) => {
                            if (e.button !== 0 && e.pointerType === 'mouse') return;
                            pointerDownPosRef.current = {
                              x: e.clientX,
                              y: e.clientY,
                              ayahN: ayah.n,
                            };
                          }}
                          onPointerUp={(e) => {
                            const start = pointerDownPosRef.current;
                            pointerDownPosRef.current = null;
                            if (!start || start.ayahN !== ayah.n) return;
                            const dist = Math.hypot(e.clientX - start.x, e.clientY - start.y);
                            if (dist < 12) {
                              lastPointerTapTimeRef.current = Date.now();
                              onSelectAyah(ayah);
                            }
                          }}
                          onPointerCancel={() => {
                            pointerDownPosRef.current = null;
                          }}
                          onClick={() => {
                            if (Date.now() - lastPointerTapTimeRef.current < 400) return;
                            onSelectAyah(ayah);
                          }}
                          role="button"
                          tabIndex={0}
                          aria-label={`${localizedSurah} — ${t.quran.ayahLabel(String(ayah.nInSurah))}`}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onSelectAyah(ayah);
                            }
                          }}
                          className="cursor-pointer rounded-md px-0.5 transition-colors"
                          style={{
                            touchAction: 'manipulation',
                            WebkitTapHighlightColor: 'transparent',
                            backgroundColor: isPlaying
                              ? 'var(--accent-soft)'
                              : isSelected
                                ? 'var(--gold-soft)'
                                : 'transparent',
                          }}
                        >
                          {displayText}{' '}
                          <span
                            className="inline-block whitespace-nowrap px-0.5 text-[0.78em] select-none"
                            style={{
                              color: isBookmarked ? 'var(--accent)' : 'var(--gold-ornament)',
                            }}
                          >
                            {hasSajda ? '۩ ' : ''}﴿{toArabicIndicDigits(ayah.nInSurah)}﴾
                            {isBookmarked ? '•' : ''}
                          </span>{' '}
                        </span>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </article>
      </div>

      {/* Compact Bottom Page Number (Shown only in Pure Reading mode; bottom bar already shows it when controlsVisible) */}
      {!controlsVisible && (
        <div className="mx-auto w-full max-w-3xl shrink-0 px-4 pb-1 sm:px-8">
          <button
            type="button"
            onClick={onToggleControls}
            aria-label={`${t.quran.pageLabel(formatNum(page))} — ${t.quran.reader.showControlsAria}`}
            className="flex min-h-[24px] w-full items-center justify-center text-[11px] font-semibold opacity-70 transition-opacity hover:opacity-100"
            style={{ color: 'var(--text-secondary)' }}
          >
            <span className="tabular-nums">{formatNum(page)}</span>
          </button>
        </div>
      )}
    </div>
  );
};
