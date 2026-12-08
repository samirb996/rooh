import React, { useEffect, useState } from 'react';
import {
  BellOff,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  HardDriveDownload,
  Pause,
  Play,
  Volume2,
} from 'lucide-react';
import type { AdhanSoundId, AdhanVoiceId } from '../../types/domain';
import { useAppSettings } from '../../hooks/useAppSettings';
import type { PrayerId } from '../../lib/prayerEngine';
import {
  ADHAN_VOICES,
  cacheAdhanVoiceOffline,
  formatAudioTimeMMSS,
  getAdhanPlaybackSnapshot,
  listCachedAdhanVoices,
  resolvePrayerSoundId,
  startAdhanPlayback,
  stopAdhanPlayback,
  subscribeAdhanPlayback,
  toggleAdhanPause,
  type AdhanPlaybackSnapshot,
} from '../../lib/adhanAudio';

const ALL_PRAYER_IDS: readonly PrayerId[] = [
  'fajr',
  'sunrise',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
] as const;

const SOUND_CHOICES: readonly AdhanSoundId[] = [
  'silent',
  'makkah',
  'madinah',
  'aqsa',
  'alafasy-fajr',
  'qatami',
  'abdulbasit',
  'ali-mulla',
  'cairo',
  'makkah-takbir',
  'madinah-takbir',
  'aqsa-takbir',
  'qatami-takbir',
] as const;

export interface AdhanSoundModalProps {
  isOpen: boolean;
  initialPrayerId: PrayerId;
  onClose: () => void;
  onPreviewFullOverlay: (prayerId: PrayerId) => void;
}

export const AdhanSoundModal: React.FC<AdhanSoundModalProps> = ({
  isOpen,
  initialPrayerId,
  onClose,
  onPreviewFullOverlay,
}) => {
  const { settings, locale, isRtl, t, updateSettings } = useAppSettings();
  const [selectedPrayerId, setSelectedPrayerId] = useState<PrayerId>(initialPrayerId);
  const [soundFilter, setSoundFilter] = useState<'all' | 'full' | 'takbir'>('all');
  const [playback, setPlayback] = useState<AdhanPlaybackSnapshot>(() =>
    getAdhanPlaybackSnapshot()
  );
  const [appliedToast, setAppliedToast] = useState(false);
  const [cachedVoices, setCachedVoices] = useState<Set<AdhanVoiceId>>(() => new Set());
  const [cachingVoiceId, setCachingVoiceId] = useState<AdhanVoiceId | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedPrayerId(initialPrayerId);
      setAppliedToast(false);
      listCachedAdhanVoices().then(setCachedVoices).catch(() => {});
      // Ensure the currently active sound for this prayer is downloaded offline automatically
      const currentSound = resolvePrayerSoundId(settings, initialPrayerId);
      if (currentSound !== 'silent') {
        cacheAdhanVoiceOffline(currentSound)
          .then((ok) => {
            if (ok) {
              setCachedVoices((prev) => new Set([...prev, currentSound]));
            }
          })
          .catch(() => {});
      }
    }
  }, [isOpen, initialPrayerId, settings]);

  useEffect(() => {
    if (!isOpen) return;
    return subscribeAdhanPlayback(setPlayback);
  }, [isOpen]);

  if (!isOpen) return null;

  const activeSoundId = resolvePrayerSoundId(settings, selectedPrayerId);
  const BackIcon = isRtl ? ChevronRight : ChevronLeft;

  const handleClose = () => {
    stopAdhanPlayback();
    onClose();
  };

  const handleSelectSound = (soundId: AdhanSoundId) => {
    const nextPrayerSounds = {
      ...(settings.prayerSounds ?? {}),
      [selectedPrayerId]: soundId,
    };

    if (soundId !== 'silent' && selectedPrayerId !== 'sunrise') {
      updateSettings({
        adhanVoiceId: soundId,
        prayerSounds: nextPrayerSounds,
      });
    } else {
      updateSettings({
        prayerSounds: nextPrayerSounds,
      });
    }

    // Automatically download and persist selected Adhan voice locally for offline playback
    if (soundId !== 'silent') {
      setCachingVoiceId(soundId);
      cacheAdhanVoiceOffline(soundId)
        .then((ok) => {
          if (ok) {
            setCachedVoices((prev) => new Set([...prev, soundId]));
          }
        })
        .catch(() => {})
        .finally(() => {
          setCachingVoiceId((prev) => (prev === soundId ? null : prev));
        });
    }
    setAppliedToast(false);
  };

  const handleApplyToAllObligatory = () => {
    const nextPrayerSounds = {
      ...(settings.prayerSounds ?? {}),
      fajr: activeSoundId,
      dhuhr: activeSoundId,
      asr: activeSoundId,
      maghrib: activeSoundId,
      isha: activeSoundId,
    };
    updateSettings({
      adhanVoiceId: activeSoundId !== 'silent' ? activeSoundId : (settings.adhanVoiceId ?? 'makkah'),
      prayerSounds: nextPrayerSounds,
    });
    setAppliedToast(true);
  };

  const handleTogglePreviewVoice = (voiceId: AdhanVoiceId, e: React.MouseEvent) => {
    e.stopPropagation();
    if (playback.voiceId === voiceId) {
      if (playback.isPlaying) {
        toggleAdhanPause(voiceId);
      } else {
        startAdhanPlayback(voiceId);
      }
    } else {
      startAdhanPlayback(voiceId);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.prayer.soundModal.dialogAria}
      className="absolute inset-0 z-40 flex flex-col overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Top Bar with Back Arrow, Prayer Selector Dropdown (الظهر ▾), and Apply-to-All */}
      <header
        className="flex h-14 shrink-0 items-center justify-between gap-2 border-b px-3"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <button
          type="button"
          onClick={handleClose}
          aria-label={t.prayer.soundModal.closeAria}
          className="smooth-press flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
          style={{ color: 'var(--text-primary)' }}
        >
          <BackIcon className="h-5 w-5" />
        </button>

        {/* Center Prayer Selector (الظهر ▾) */}
        <div className="relative flex items-center justify-center">
          <label htmlFor="adhan-prayer-select" className="sr-only">
            {t.prayer.soundModal.selectPrayerAria}
          </label>
          <select
            id="adhan-prayer-select"
            aria-label={t.prayer.soundModal.selectPrayerAria}
            value={selectedPrayerId}
            onChange={(e) => {
              setSelectedPrayerId(e.target.value as PrayerId);
              setAppliedToast(false);
            }}
            className="min-h-[42px] cursor-pointer appearance-none rounded-xl bg-transparent pe-7 ps-3 text-center text-base font-bold focus:outline-none"
            style={{ color: 'var(--text-primary)' }}
          >
            {ALL_PRAYER_IDS.map((pid) => (
              <option
                key={pid}
                value={pid}
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              >
                {t.prayer.prayers[pid]}
              </option>
            ))}
          </select>
          <ChevronDown
            className="pointer-events-none absolute end-1.5 h-4 w-4"
            style={{ color: 'var(--text-secondary)' }}
          />
        </div>

        {/* Apply current sound to all 5 obligatory prayers */}
        <button
          type="button"
          onClick={handleApplyToAllObligatory}
          aria-label={t.prayer.soundModal.applyToAllObligatoryBtn}
          title={t.prayer.soundModal.applyToAllObligatoryBtn}
          className="smooth-press flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
          style={{ color: 'var(--accent)' }}
        >
          <CheckCheck className="h-5 w-5" />
        </button>
      </header>

      {/* Section Header */}
      <div
        className="flex shrink-0 items-center justify-between border-b px-4 py-2.5 text-xs font-bold"
        style={{
          backgroundColor: 'var(--bg-subtle)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-secondary)',
        }}
      >
        <span>{t.prayer.soundModal.sectionHeader}</span>
        <button
          type="button"
          onClick={handleApplyToAllObligatory}
          className="font-semibold underline"
          style={{ color: 'var(--accent)' }}
        >
          {t.prayer.soundModal.applyToAllObligatoryBtn}
        </button>
      </div>

      {appliedToast && (
        <div
          className="shrink-0 border-b px-4 py-2 text-xs font-semibold"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--accent)',
          }}
        >
          {t.prayer.soundModal.appliedToAllToast}
        </div>
      )}

      {selectedPrayerId === 'sunrise' && (
        <div
          className="shrink-0 border-b px-4 py-2 text-xs"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
        >
          {t.prayer.soundModal.sunriseQuietHint}
        </div>
      )}

      {/* Filter Tabs: All / Full Adhan / Short Takbirat Only */}
      <div
        className="grid shrink-0 grid-cols-3 gap-1.5 border-b px-3 py-2"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {(
          [
            { id: 'all', ar: 'الكل', en: 'All' },
            { id: 'full', ar: 'أذان كامل', en: 'Full Adhan' },
            { id: 'takbir', ar: 'تكبيرات فقط', en: 'Takbirat Only' },
          ] as const
        ).map((tab) => {
          const active = soundFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSoundFilter(tab.id)}
              className="smooth-press min-h-[34px] rounded-xl border px-2 text-xs font-bold"
              style={{
                backgroundColor: active ? 'var(--accent)' : 'var(--bg-subtle)',
                borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
              }}
            >
              {locale === 'ar' ? tab.ar : tab.en}
            </button>
          );
        })}
      </div>

      {/* Scrollable Sound Choices List */}
      <div className="app-scroll flex-1 divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
        {SOUND_CHOICES.filter((soundId) => {
          if (soundFilter === 'all') return true;
          if (soundId === 'silent') return false;
          const meta = ADHAN_VOICES.find((v) => v.id === soundId);
          if (!meta) return true;
          return soundFilter === 'takbir' ? Boolean(meta.isShortTakbir) : !meta.isShortTakbir;
        }).map((soundId) => {
          const isSelected = activeSoundId === soundId;
          const locVoice = t.prayer.adhanVoices[soundId];
          const voiceMeta =
            soundId === 'silent' ? null : ADHAN_VOICES.find((v) => v.id === soundId) ?? null;
          const isThisPlaying =
            voiceMeta !== null && playback.voiceId === voiceMeta.id && playback.isPlaying;
          const isThisActiveTrack = voiceMeta !== null && playback.voiceId === voiceMeta.id;

          return (
            <div
              key={soundId}
              className="flex min-h-[68px] items-center justify-between gap-2 px-3.5 py-2.5 transition-colors"
              style={{
                backgroundColor: isSelected ? 'var(--accent-soft)' : 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {/* Main Selection Button (Start Side: Icon + Voice Title & Origin) */}
              <button
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => handleSelectSound(soundId)}
                className="flex min-h-[48px] min-w-0 flex-1 items-center gap-3 text-start"
              >
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                  style={{
                    backgroundColor: isSelected ? 'var(--accent)' : 'var(--bg-subtle)',
                    color: isSelected
                      ? 'var(--accent-text)'
                      : soundId === 'silent'
                        ? 'var(--text-muted)'
                        : 'var(--accent)',
                  }}
                >
                  {soundId === 'silent' ? (
                    <BellOff className="h-5 w-5" />
                  ) : (
                    <Volume2 className="h-5 w-5" />
                  )}
                </span>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="truncate text-sm font-bold"
                      style={{
                        color: isSelected ? 'var(--accent)' : 'var(--text-primary)',
                      }}
                    >
                      {locVoice.title}
                    </span>
                    {isSelected && (
                      <Check
                        className="h-4 w-4 shrink-0"
                        style={{ color: 'var(--accent)' }}
                        strokeWidth={3}
                      />
                    )}
                  </div>

                  <div
                    className="mt-0.5 flex flex-wrap items-center gap-1 text-xs"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <span>{locVoice.subtitle}</span>
                    <span aria-hidden="true"> · </span>
                    <span style={{ color: 'var(--text-muted)' }}>{locVoice.origin}</span>
                    {voiceMeta && cachingVoiceId === voiceMeta.id && (
                      <span
                        className="rounded-full px-1.5 py-0.5 text-[10px] font-bold"
                        style={{
                          backgroundColor: 'var(--gold-soft)',
                          color: 'var(--gold-ornament)',
                        }}
                      >
                        {locale === 'ar' ? 'جارٍ التنزيل...' : 'Saving...'}
                      </span>
                    )}
                    {voiceMeta && cachedVoices.has(voiceMeta.id) && (
                      <span
                        className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent)',
                        }}
                      >
                        <HardDriveDownload className="h-2.5 w-2.5" />
                        <span>{locale === 'ar' ? 'أوفلاين' : 'Offline'}</span>
                      </span>
                    )}
                  </div>

                  {isThisActiveTrack && voiceMeta && (
                    <div className="mt-1.5 flex items-center gap-2">
                      <div
                        className="h-1 flex-1 overflow-hidden rounded-full"
                        style={{ backgroundColor: 'var(--border-subtle)' }}
                      >
                        <div
                          className="h-full rounded-full transition-transform duration-150"
                          style={{
                            width: `${Math.min(
                              100,
                              Math.max(
                                2,
                                ((playback.currentTimeSec || 0) /
                                  Math.max(1, playback.durationSec || voiceMeta.durationSec)) *
                                  100
                              )
                            )}%`,
                            backgroundColor: 'var(--accent)',
                          }}
                        />
                      </div>
                      <span
                        className="tabular-nums shrink-0 text-[11px] font-semibold"
                        style={{ color: 'var(--accent)' }}
                        dir="ltr"
                      >
                        {formatAudioTimeMMSS(playback.currentTimeSec)} /{' '}
                        {formatAudioTimeMMSS(playback.durationSec || voiceMeta.durationSec)}
                      </span>
                    </div>
                  )}
                </div>
              </button>

              {/* End Side: Dedicated Play / Pause Real Muezzin Audio Sample Button */}
              {voiceMeta ? (
                <button
                  type="button"
                  onClick={(e) => handleTogglePreviewVoice(voiceMeta.id, e)}
                  aria-label={
                    isThisPlaying
                      ? t.prayer.soundModal.stopPreviewAria(locVoice.title)
                      : t.prayer.soundModal.playPreviewAria(locVoice.title)
                  }
                  className="smooth-press flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border"
                  style={{
                    backgroundColor: isThisPlaying ? 'var(--accent)' : 'var(--bg-subtle)',
                    borderColor: isThisPlaying ? 'var(--accent)' : 'var(--border-subtle)',
                    color: isThisPlaying ? 'var(--accent-text)' : 'var(--accent)',
                  }}
                >
                  {isThisPlaying ? (
                    <Pause className="h-4 w-4" fill="currentColor" />
                  ) : (
                    <Play className="h-4 w-4" fill="currentColor" />
                  )}
                </button>
              ) : (
                <div className="min-h-[44px] min-w-[44px] shrink-0" aria-hidden="true" />
              )}
            </div>
          );
        })}
      </div>

      {/* Bottom Sticky CTA: Preview Full Adhan Alert Effect */}
      <footer
        className="shrink-0 border-t p-3.5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <button
          type="button"
          onClick={() => {
            onClose();
            onPreviewFullOverlay(selectedPrayerId === 'sunrise' ? 'fajr' : selectedPrayerId);
          }}
          className="smooth-press flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl text-sm font-bold"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-text)',
          }}
        >
          <Volume2 className="h-4 w-4 shrink-0" />
          <span>{t.prayer.soundModal.previewEffectBtn}</span>
        </button>
      </footer>
    </div>
  );
};
