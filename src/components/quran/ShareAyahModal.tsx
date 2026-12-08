import React from 'react';
import type { EnrichedAyah } from '../../types/domain';
import { useAppSettings } from '../../hooks/useAppSettings';
import { formatSurahName } from '../../i18n';
import { stripLeadingBasmalah } from '../../lib/arabicSearch';
import { toArabicIndicDigits } from '../../lib/dateUtils';
import { ShareIslamicCardModal } from '../common/ShareIslamicCardModal';

interface ShareAyahModalProps {
  ayah: EnrichedAyah | null;
  onClose: () => void;
}

export const ShareAyahModal: React.FC<ShareAyahModalProps> = ({ ayah, onClose }) => {
  const { locale, t, formatNum } = useAppSettings();

  if (!ayah) return null;

  const cleanText = stripLeadingBasmalah(ayah.surahNumber, ayah.nInSurah, ayah.text);
  const localizedSurah = formatSurahName(ayah.surahName, ayah.surahEnglishName, locale);
  const headerSurah =
    locale === 'ar' || !ayah.surahEnglishName
      ? ayah.surahName
      : `${ayah.surahName} — ${ayah.surahEnglishName}`;

  return (
    <ShareIslamicCardModal
      card={{
        kind: 'ayah',
        title: headerSurah,
        bodyText: `${cleanText} ﴿${toArabicIndicDigits(ayah.nInSurah)}﴾`,
        footerLabel: t.quran.shareModal.canvasFooter(
          localizedSurah,
          formatNum(ayah.nInSurah),
          formatNum(ayah.page)
        ),
        fileName: `ayah-${ayah.surahNumber}-${ayah.nInSurah}`,
      }}
      onClose={onClose}
    />
  );
};
