import React, { useEffect, useMemo, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import type { EnrichedAyah } from '../../types/domain';
import { useAppSettings } from '../../hooks/useAppSettings';
import { useQuranData } from '../../hooks/useQuranData';
import { formatSurahName } from '../../i18n';
import { stripLeadingBasmalah } from '../../lib/arabicSearch';
import { toArabicIndicDigits } from '../../lib/dateUtils';
import { ShareIslamicCardModal, type ShareCardInput } from '../common/ShareIslamicCardModal';

interface ShareAyahModalProps {
  ayah: EnrichedAyah | null;
  onClose: () => void;
}

const MAX_MULTI_AYAHS = 10;

export const ShareAyahModal: React.FC<ShareAyahModalProps> = ({ ayah, onClose }) => {
  const { locale, t, formatNum } = useAppSettings();
  const { surahs } = useQuranData();

  const [startAyahNum, setStartAyahNum] = useState<number>(ayah?.nInSurah ?? 1);
  const [endAyahNum, setEndAyahNum] = useState<number>(ayah?.nInSurah ?? 1);

  useEffect(() => {
    if (!ayah) return;
    setStartAyahNum(ayah.nInSurah);
    setEndAyahNum(ayah.nInSurah);
  }, [ayah?.n, ayah?.nInSurah]);

  const matchedSurah = useMemo(() => {
    if (!ayah) return null;
    return surahs.find((s) => s.number === ayah.surahNumber) ?? null;
  }, [surahs, ayah?.surahNumber]);

  const maxSurahAyah = matchedSurah ? matchedSurah.ayahs.length : (ayah?.nInSurah ?? 1);

  const selectedRangeAyahs = useMemo(() => {
    if (!ayah) return [];
    if (!matchedSurah) {
      return [
        {
          nInSurah: ayah.nInSurah,
          text: ayah.text,
          page: ayah.page,
        },
      ];
    }
    const safeStart = Math.max(1, Math.min(startAyahNum, maxSurahAyah));
    const safeEnd = Math.max(
      safeStart,
      Math.min(endAyahNum, maxSurahAyah, safeStart + MAX_MULTI_AYAHS - 1)
    );
    return matchedSurah.ayahs.filter((a) => a.nInSurah >= safeStart && a.nInSurah <= safeEnd);
  }, [ayah, matchedSurah, startAyahNum, endAyahNum, maxSurahAyah]);

  const cardInput: ShareCardInput | null = useMemo(() => {
    if (!ayah || selectedRangeAyahs.length === 0) return null;

    const firstNum = selectedRangeAyahs[0].nInSurah;
    const lastNum = selectedRangeAyahs[selectedRangeAyahs.length - 1].nInSurah;
    const isRange = lastNum > firstNum;

    const bodyText = selectedRangeAyahs
      .map((a) => {
        const clean = stripLeadingBasmalah(ayah.surahNumber, a.nInSurah, a.text);
        return `${clean} ﴿${toArabicIndicDigits(a.nInSurah)}﴾`;
      })
      .join(' ');

    const localizedSurah = formatSurahName(ayah.surahName, ayah.surahEnglishName, locale);
    const headerSurah =
      locale === 'ar' || !ayah.surahEnglishName
        ? ayah.surahName
        : `${ayah.surahName} — ${ayah.surahEnglishName}`;

    const ayahRangeLabel = isRange
      ? `${formatNum(firstNum)}–${formatNum(lastNum)}`
      : formatNum(firstNum);

    const footerLabel = isRange
      ? locale === 'ar'
        ? `${localizedSurah} · الآيات ${ayahRangeLabel} · صفحة ${formatNum(ayah.page)}`
        : `${localizedSurah} · Ayahs ${ayahRangeLabel} · Page ${formatNum(ayah.page)}`
      : t.quran.shareModal.canvasFooter(
          localizedSurah,
          formatNum(firstNum),
          formatNum(ayah.page)
        );

    const allowBasmalah = ayah.surahNumber !== 1 && ayah.surahNumber !== 9;

    return {
      kind: 'ayah',
      title: headerSurah,
      bodyText,
      footerLabel,
      fileName: isRange
        ? `ayah-${ayah.surahNumber}-${firstNum}-${lastNum}`
        : `ayah-${ayah.surahNumber}-${firstNum}`,
      allowBasmalah,
      defaultShowBasmalah: allowBasmalah && firstNum === 1,
    };
  }, [ayah, selectedRangeAyahs, locale, formatNum, t.quran.shareModal]);

  if (!ayah || !cardInput) return null;

  const selectedCount = selectedRangeAyahs.length;
  const canDecrementStart = startAyahNum > 1 && endAyahNum - (startAyahNum - 1) + 1 <= MAX_MULTI_AYAHS;
  const canIncrementStart = startAyahNum < endAyahNum;
  const canDecrementEnd = endAyahNum > startAyahNum;
  const canIncrementEnd = endAyahNum < maxSurahAyah && selectedCount < MAX_MULTI_AYAHS;

  const multiAyahSelector = (
    <div
      className="rounded-xl border p-2.5"
      style={{
        backgroundColor: 'var(--bg-subtle)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
          {locale === 'ar' ? 'تحديد آيات المنشور (متعدد)' : 'Select Ayahs for Post'}
        </span>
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
      </div>

      <div className="grid grid-cols-2 gap-2">
        {/* Start Ayah Stepper */}
        <div
          className="flex items-center justify-between rounded-xl border px-2 py-1"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
            {locale === 'ar' ? 'من آية' : 'From'}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canDecrementStart}
              onClick={() => setStartAyahNum((s) => Math.max(1, s - 1))}
              aria-label={locale === 'ar' ? 'إضافة الآية السابقة' : 'Include previous ayah'}
              className="smooth-press flex h-7 w-7 items-center justify-center rounded-lg border disabled:opacity-35"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span
              className="tabular-nums min-w-[26px] text-center text-xs font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              {formatNum(startAyahNum)}
            </span>
            <button
              type="button"
              disabled={!canIncrementStart}
              onClick={() => setStartAyahNum((s) => Math.min(endAyahNum, s + 1))}
              aria-label={locale === 'ar' ? 'تقليص البداية' : 'Move start forward'}
              className="smooth-press flex h-7 w-7 items-center justify-center rounded-lg border disabled:opacity-35"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* End Ayah Stepper */}
        <div
          className="flex items-center justify-between rounded-xl border px-2 py-1"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
            {locale === 'ar' ? 'إلى آية' : 'To'}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canDecrementEnd}
              onClick={() => setEndAyahNum((e) => Math.max(startAyahNum, e - 1))}
              aria-label={locale === 'ar' ? 'إزالة الآية الأخيرة' : 'Remove last ayah'}
              className="smooth-press flex h-7 w-7 items-center justify-center rounded-lg border disabled:opacity-35"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span
              className="tabular-nums min-w-[26px] text-center text-xs font-bold"
              style={{ color: 'var(--text-primary)' }}
            >
              {formatNum(endAyahNum)}
            </span>
            <button
              type="button"
              disabled={!canIncrementEnd}
              onClick={() =>
                setEndAyahNum((e) =>
                  Math.min(maxSurahAyah, startAyahNum + MAX_MULTI_AYAHS - 1, e + 1)
                )
              }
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
          </div>
        </div>
      </div>

      {/* Quick Multi-Ayah Chips */}
      <div className="mt-1.5 flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => {
            setStartAyahNum(ayah.nInSurah);
            setEndAyahNum(ayah.nInSurah);
          }}
          className="smooth-press flex-1 rounded-lg border py-1 text-[10px] font-bold"
          style={{
            backgroundColor: selectedCount === 1 ? 'var(--accent-soft)' : 'var(--bg-surface)',
            borderColor: selectedCount === 1 ? 'var(--accent)' : 'var(--border-subtle)',
            color: selectedCount === 1 ? 'var(--accent)' : 'var(--text-secondary)',
          }}
        >
          {locale === 'ar' ? 'هذه الآية فقط' : 'Single Ayah'}
        </button>

        {ayah.nInSurah + 1 <= maxSurahAyah && (
          <button
            type="button"
            disabled={!canIncrementEnd}
            onClick={() =>
              setEndAyahNum((e) =>
                Math.min(maxSurahAyah, startAyahNum + MAX_MULTI_AYAHS - 1, e + 1)
              )
            }
            className="smooth-press flex-1 rounded-lg border py-1 text-[10px] font-bold disabled:opacity-35"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--accent)',
            }}
          >
            {locale === 'ar' ? '+ أضف الآية التالية' : '+ Add Next Ayah'}
          </button>
        )}

        {ayah.nInSurah + 2 <= maxSurahAyah && (
          <button
            type="button"
            onClick={() => {
              setStartAyahNum(ayah.nInSurah);
              setEndAyahNum(Math.min(maxSurahAyah, ayah.nInSurah + 2));
            }}
            className="smooth-press flex-1 rounded-lg border py-1 text-[10px] font-bold"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            {locale === 'ar' ? '٣ آيات متتالية' : '3 Ayahs'}
          </button>
        )}
      </div>
    </div>
  );

  return (
    <ShareIslamicCardModal card={cardInput} onClose={onClose} topAddon={multiAyahSelector} />
  );
};
