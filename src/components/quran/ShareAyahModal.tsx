import React, { useEffect, useMemo, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import type { EnrichedAyah } from '../../types/domain';
import { useAppSettings } from '../../hooks/useAppSettings';
import { useQuranData } from '../../hooks/useQuranData';
import { formatSurahName } from '../../i18n';
import { stripLeadingBasmalah } from '../../lib/arabicSearch';
import { toArabicIndicDigits } from '../../lib/dateUtils';
import { ShareIslamicCardModal, type ShareCardInput } from '../common/ShareIslamicCardModal';
import type { VideoExportAyah } from '../../lib/shareVideo';

interface ShareAyahModalProps {
  ayah: EnrichedAyah | null;
  /** Optional pre-selected list of multiple ayahs from Mushaf Multi-Select mode */
  initialAyahs?: EnrichedAyah[];
  onClose: () => void;
}

const MAX_MULTI_AYAHS = 20;

export const ShareAyahModal: React.FC<ShareAyahModalProps> = ({
  ayah,
  initialAyahs,
  onClose,
}) => {
  const { locale, t, formatNum } = useAppSettings();
  const { surahs } = useQuranData();

  const [startAyahNum, setStartAyahNum] = useState<number>(ayah?.nInSurah ?? 1);
  const [endAyahNum, setEndAyahNum] = useState<number>(ayah?.nInSurah ?? 1);
  const [customAyahs, setCustomAyahs] = useState<EnrichedAyah[] | null>(null);

  const initialKey = useMemo(
    () => (initialAyahs && initialAyahs.length > 0 ? initialAyahs.map((a) => a.n).join(',') : ''),
    [initialAyahs]
  );

  useEffect(() => {
    if (!ayah) return;
    if (initialAyahs && initialAyahs.length > 1) {
      const sorted = [...initialAyahs].sort((a, b) => a.n - b.n);
      const sameSurah = sorted.every((a) => a.surahNumber === sorted[0].surahNumber);
      const contiguous =
        sameSurah &&
        sorted.every((a, idx) => idx === 0 || a.nInSurah === sorted[idx - 1].nInSurah + 1);

      if (contiguous) {
        setCustomAyahs(null);
        setStartAyahNum(sorted[0].nInSurah);
        setEndAyahNum(sorted[sorted.length - 1].nInSurah);
      } else {
        setCustomAyahs(sorted);
        setStartAyahNum(sorted[0].nInSurah);
        setEndAyahNum(sorted[sorted.length - 1].nInSurah);
      }
      return;
    }

    setCustomAyahs(null);
    setStartAyahNum(ayah.nInSurah);
    setEndAyahNum(ayah.nInSurah);
  }, [ayah?.n, ayah?.nInSurah, initialKey]);

  const matchedSurah = useMemo(() => {
    if (!ayah) return null;
    return surahs.find((s) => s.number === ayah.surahNumber) ?? null;
  }, [surahs, ayah?.surahNumber]);

  const maxSurahAyah = matchedSurah ? matchedSurah.ayahs.length : (ayah?.nInSurah ?? 1);

  const selectedRangeAyahs = useMemo(() => {
    if (!ayah) return [];
    if (customAyahs && customAyahs.length > 0) {
      return customAyahs;
    }
    if (!matchedSurah) {
      return [
        {
          nInSurah: ayah.nInSurah,
          text: ayah.text,
          page: ayah.page,
          surahNumber: ayah.surahNumber,
          surahName: ayah.surahName,
          surahEnglishName: ayah.surahEnglishName,
        },
      ];
    }
    const safeStart = Math.max(1, Math.min(startAyahNum, maxSurahAyah));
    const safeEnd = Math.max(
      safeStart,
      Math.min(endAyahNum, maxSurahAyah, safeStart + MAX_MULTI_AYAHS - 1)
    );
    return matchedSurah.ayahs
      .filter((a) => a.nInSurah >= safeStart && a.nInSurah <= safeEnd)
      .map((a) => ({
        ...a,
        surahNumber: matchedSurah.number,
        surahName: matchedSurah.name,
        surahEnglishName: matchedSurah.englishName,
      }));
  }, [ayah, customAyahs, matchedSurah, startAyahNum, endAyahNum, maxSurahAyah]);

  const cardInput: ShareCardInput | null = useMemo(() => {
    if (!ayah || selectedRangeAyahs.length === 0) return null;

    const firstItem = selectedRangeAyahs[0];
    const lastItem = selectedRangeAyahs[selectedRangeAyahs.length - 1];
    const firstNum = firstItem.nInSurah;
    const lastNum = lastItem.nInSurah;
    const isMulti = selectedRangeAyahs.length > 1;
    const sameSurah = firstItem.surahNumber === lastItem.surahNumber;

    const bodyText = selectedRangeAyahs
      .map((a) => {
        const clean = stripLeadingBasmalah(a.surahNumber, a.nInSurah, a.text);
        return `${clean} ﴿${toArabicIndicDigits(a.nInSurah)}﴾`;
      })
      .join(' ');

    const localizedSurah = formatSurahName(
      firstItem.surahName,
      firstItem.surahEnglishName,
      locale
    );
    const headerSurah = sameSurah
      ? locale === 'ar' || !firstItem.surahEnglishName
        ? firstItem.surahName
        : `${firstItem.surahName} — ${firstItem.surahEnglishName}`
      : `${firstItem.surahName} – ${lastItem.surahName}`;

    const ayahRangeLabel = customAyahs
      ? selectedRangeAyahs.map((a) => formatNum(a.nInSurah)).join('، ')
      : isMulti
        ? `${formatNum(firstNum)}–${formatNum(lastNum)}`
        : formatNum(firstNum);

    const footerLabel = isMulti
      ? locale === 'ar'
        ? `${localizedSurah} · الآيات ${ayahRangeLabel} · صفحة ${formatNum(firstItem.page)}`
        : `${localizedSurah} · Ayahs ${ayahRangeLabel} · Page ${formatNum(firstItem.page)}`
      : t.quran.shareModal.canvasFooter(
          localizedSurah,
          formatNum(firstNum),
          formatNum(firstItem.page)
        );

    const allowBasmalah = sameSurah && firstItem.surahNumber !== 1 && firstItem.surahNumber !== 9;

    return {
      kind: 'ayah',
      title: headerSurah,
      bodyText,
      footerLabel,
      fileName: isMulti
        ? `ayah-${firstItem.surahNumber}-${firstNum}-${lastNum}`
        : `ayah-${firstItem.surahNumber}-${firstNum}`,
      allowBasmalah,
      defaultShowBasmalah: allowBasmalah && firstNum === 1,
    };
  }, [ayah, customAyahs, selectedRangeAyahs, locale, formatNum, t.quran.shareModal]);

  const videoAyahs: VideoExportAyah[] = useMemo(
    () =>
      selectedRangeAyahs.map((a) => ({
        surahNumber: a.surahNumber,
        nInSurah: a.nInSurah,
        formattedText: `${stripLeadingBasmalah(a.surahNumber, a.nInSurah, a.text)} ﴿${toArabicIndicDigits(a.nInSurah)}﴾`,
      })),
    [selectedRangeAyahs]
  );

  if (!ayah || !cardInput) return null;

  const selectedCount = selectedRangeAyahs.length;
  const canDecrementStart =
    startAyahNum > 1 && endAyahNum - (startAyahNum - 1) + 1 <= MAX_MULTI_AYAHS;
  const canIncrementEnd = endAyahNum < maxSurahAyah && selectedCount < MAX_MULTI_AYAHS;
  const canDecrementEnd = endAyahNum > startAyahNum;

  const startOptionsEnd = Math.min(maxSurahAyah, endAyahNum);
  const endOptionsMax = Math.min(maxSurahAyah, startAyahNum + MAX_MULTI_AYAHS - 1);

  const handleSelectStart = (nextStart: number) => {
    setCustomAyahs(null);
    const clampedStart = Math.max(1, Math.min(nextStart, maxSurahAyah));
    setStartAyahNum(clampedStart);
    if (endAyahNum < clampedStart) {
      setEndAyahNum(clampedStart);
    } else if (endAyahNum - clampedStart + 1 > MAX_MULTI_AYAHS) {
      setEndAyahNum(clampedStart + MAX_MULTI_AYAHS - 1);
    }
  };

  const handleSelectEnd = (nextEnd: number) => {
    setCustomAyahs(null);
    const clampedEnd = Math.max(
      startAyahNum,
      Math.min(nextEnd, maxSurahAyah, startAyahNum + MAX_MULTI_AYAHS - 1)
    );
    setEndAyahNum(clampedEnd);
  };

  const multiAyahSelector = (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
          {locale === 'ar' ? 'نطاق الآيات في الصورة' : 'Ayahs in Image'}
        </span>

        <div className="flex items-center gap-1.5">
          <span
            className="rounded-full px-2 py-0.5 text-[10px] font-bold"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
            }}
          >
            {locale === 'ar'
              ? selectedCount === 1
                ? `آية واحدة (${formatNum(startAyahNum)})`
                : `${formatNum(selectedCount)} آيات (${formatNum(startAyahNum)} – ${formatNum(endAyahNum)})`
              : selectedCount === 1
                ? `1 Ayah (${startAyahNum})`
                : `${selectedCount} Ayahs (${startAyahNum}–${endAyahNum})`}
          </span>

          {canIncrementEnd && (
            <button
              type="button"
              onClick={() => handleSelectEnd(endAyahNum + 1)}
              className="smooth-press flex h-6 items-center gap-0.5 rounded-lg border px-2 text-[10px] font-bold"
              style={{
                backgroundColor: 'var(--accent)',
                borderColor: 'var(--accent)',
                color: 'var(--accent-text)',
              }}
            >
              <Plus className="h-3 w-3" />
              <span>{locale === 'ar' ? 'أضف الآية التالية' : 'Add Next'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Fast Range Bar: From [Dropdown] - To [Dropdown] + Quick Stepper */}
      <div className="grid grid-cols-2 gap-1.5">
        <div
          className="flex items-center justify-between gap-1 rounded-xl border px-2 py-1"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <label
            htmlFor="share-ayah-from"
            className="shrink-0 text-[11px] font-semibold"
            style={{ color: 'var(--text-secondary)' }}
          >
            {locale === 'ar' ? 'من آية' : 'From'}
          </label>

          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canDecrementStart}
              onClick={() => handleSelectStart(startAyahNum - 1)}
              aria-label={locale === 'ar' ? 'إضافة الآية السابقة' : 'Include previous ayah'}
              className="smooth-press flex h-7 w-7 items-center justify-center rounded-lg border disabled:opacity-35"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <Minus className="h-3.5 w-3.5" />
            </button>

            <select
              id="share-ayah-from"
              value={startAyahNum}
              onChange={(e) => handleSelectStart(Number(e.target.value))}
              aria-label={locale === 'ar' ? 'من آية' : 'From ayah'}
              className="h-7 rounded-lg border px-1.5 text-center text-xs font-bold"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
                fontSize: '13px',
              }}
            >
              {Array.from({ length: startOptionsEnd }, (_, idx) => idx + 1).map((n) => (
                <option key={n} value={n}>
                  {formatNum(n)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div
          className="flex items-center justify-between gap-1 rounded-xl border px-2 py-1"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <label
            htmlFor="share-ayah-to"
            className="shrink-0 text-[11px] font-semibold"
            style={{ color: 'var(--text-secondary)' }}
          >
            {locale === 'ar' ? 'إلى آية' : 'To'}
          </label>

          <div className="flex items-center gap-1">
            <select
              id="share-ayah-to"
              value={endAyahNum}
              onChange={(e) => handleSelectEnd(Number(e.target.value))}
              aria-label={locale === 'ar' ? 'إلى آية' : 'To ayah'}
              className="h-7 rounded-lg border px-1.5 text-center text-xs font-bold"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
                fontSize: '13px',
              }}
            >
              {Array.from(
                { length: Math.max(1, endOptionsMax - startAyahNum + 1) },
                (_, idx) => startAyahNum + idx
              ).map((n) => (
                <option key={n} value={n}>
                  {formatNum(n)}
                </option>
              ))}
            </select>

            <button
              type="button"
              disabled={!canIncrementEnd}
              onClick={() => handleSelectEnd(endAyahNum + 1)}
              aria-label={locale === 'ar' ? 'إضافة الآية التالية' : 'Add next ayah'}
              className="smooth-press flex h-7 w-7 items-center justify-center rounded-lg border disabled:opacity-35"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent)',
                color: 'var(--accent)',
              }}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>

            {canDecrementEnd && (
              <button
                type="button"
                onClick={() => handleSelectEnd(endAyahNum - 1)}
                aria-label={locale === 'ar' ? 'إزالة الآية الأخيرة' : 'Remove last ayah'}
                className="smooth-press flex h-7 w-7 items-center justify-center rounded-lg border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <ShareIslamicCardModal
      card={cardInput}
      onClose={onClose}
      topAddon={multiAyahSelector}
      videoAyahs={videoAyahs}
    />
  );
};
