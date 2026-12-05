import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  CloudDownload,
  Database,
  FileCheck2,
  HardDriveDownload,
  RefreshCw,
  Volume2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useAppSettings } from '../../hooks/useAppSettings';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import {
  inspectOfflineReadiness,
  loadSavedOfflineState,
  provisionOrSyncOfflineBundle,
  type OfflineBundleState,
  type OfflineProvisionProgress,
} from '../../lib/offlineEngine';
import {
  downloadSurahAudioToCache,
  isSurahAudioCached,
  VERIFIED_RECITERS,
} from '../../lib/audioCache';
import { toWesternDigits } from '../../lib/dateUtils';

interface OfflineCenterModalProps {
  isOpen: boolean;
  autoStartOnOpen?: boolean;
  onClose: () => void;
  onStateUpdated?: (state: OfflineBundleState) => void;
}

const SHORT_SURAHS_PACK: Array<{ surahNumber: number; ayahCount: number }> = [
  { surahNumber: 1, ayahCount: 7 }, // Al-Fatihah
  { surahNumber: 112, ayahCount: 4 }, // Al-Ikhlas
  { surahNumber: 113, ayahCount: 5 }, // Al-Falaq
  { surahNumber: 114, ayahCount: 6 }, // An-Nas
];

export const OfflineCenterModal: React.FC<OfflineCenterModalProps> = ({
  isOpen,
  autoStartOnOpen = false,
  onClose,
  onStateUpdated,
}) => {
  const { settings, locale, t, formatNum } = useAppSettings();
  const { isOnline } = usePWAInstall();

  const [bundleState, setBundleState] = useState<OfflineBundleState>(() =>
    loadSavedOfflineState()
  );
  const [syncing, setSyncing] = useState<boolean>(false);
  const [progress, setProgress] = useState<OfflineProvisionProgress | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  const [shortAudioReady, setShortAudioReady] = useState<boolean>(false);
  const [downloadingAudio, setDownloadingAudio] = useState<{
    done: number;
    total: number;
  } | null>(null);

  const om = t.settings.offlineModal;

  const formatSizeMb = useCallback(
    (bytes: number): string => {
      const mb = Math.max(2.1, bytes / (1024 * 1024));
      return formatNum(mb.toFixed(1));
    },
    [formatNum]
  );

  const checkShortSurahsAudio = useCallback(async () => {
    const checks = await Promise.all(
      SHORT_SURAHS_PACK.map((s) =>
        isSurahAudioCached(settings.reciterId, s.surahNumber, s.ayahCount)
      )
    );
    setShortAudioReady(checks.every(Boolean));
  }, [settings.reciterId]);

  const syncingInFlightRef = useRef(false);

  const handleProvisionOrSync = useCallback(async () => {
    if (syncingInFlightRef.current) return;
    syncingInFlightRef.current = true;
    setSyncing(true);
    setFeedbackBanner(null);
    setProgress({ stepIndex: 1, totalSteps: 4, percent: 10, stepKey: 'shell' });

    try {
      const res = await provisionOrSyncOfflineBundle((p) => {
        setProgress(p);
      });

      setBundleState(res.state);
      onStateUpdated?.(res.state);

      if (!res.ok) {
        setFeedbackBanner({
          tone: 'error',
          text: om.resultError,
        });
        return;
      }

      const sizeMb = formatSizeMb(res.state.totalCachedBytes);
      if (!isOnline) {
        setFeedbackBanner({
          tone: 'success',
          text: om.resultVerifiedOffline,
        });
      } else if (res.updatedFromNetwork) {
        setFeedbackBanner({
          tone: 'success',
          text: om.resultUpdated(formatNum(res.state.cachedAssetsCount), sizeMb),
        });
      } else {
        setFeedbackBanner({
          tone: 'success',
          text: om.resultAlreadyUpToDate(sizeMb),
        });
      }
    } finally {
      syncingInFlightRef.current = false;
      setSyncing(false);
      setProgress(null);
    }
  }, [formatNum, formatSizeMb, isOnline, om, onStateUpdated]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setFeedbackBanner(null);

    if (autoStartOnOpen) {
      handleProvisionOrSync().catch(() => {});
    } else {
      inspectOfflineReadiness()
        .then((st) => {
          if (!active) return;
          setBundleState(st);
          onStateUpdated?.(st);
        })
        .catch(() => {});
    }

    checkShortSurahsAudio().catch(() => {});

    return () => {
      active = false;
    };
  }, [isOpen, autoStartOnOpen, checkShortSurahsAudio, handleProvisionOrSync, onStateUpdated]);

  if (!isOpen) return null;

  const handleDownloadShortAudioPack = async () => {
    if (downloadingAudio || !isOnline) return;
    setDownloadingAudio({ done: 0, total: SHORT_SURAHS_PACK.length });
    let allOk = true;
    for (let i = 0; i < SHORT_SURAHS_PACK.length; i++) {
      const item = SHORT_SURAHS_PACK[i];
      setDownloadingAudio({ done: i, total: SHORT_SURAHS_PACK.length });
      const res = await downloadSurahAudioToCache({
        reciterId: settings.reciterId,
        surahNumber: item.surahNumber,
        ayahCount: item.ayahCount,
        locale,
      });
      if (!res.ok) {
        allOk = false;
        setFeedbackBanner({ tone: 'error', text: res.error });
        break;
      }
    }
    setDownloadingAudio(null);
    if (allOk) {
      setShortAudioReady(true);
      const updated = await inspectOfflineReadiness();
      setBundleState(updated);
      onStateUpdated?.(updated);
    }
  };

  const activeReciter =
    VERIFIED_RECITERS.find((r) => r.id === settings.reciterId) ?? VERIFIED_RECITERS[0];
  const localizedReciterName =
    t.quran.audio.reciters[activeReciter.id]?.name ?? activeReciter.name;

  const formattedLastSynced = bundleState.lastSyncedAt
    ? toWesternDigits(
        new Intl.DateTimeFormat(locale === 'ar' ? 'ar-SA-u-nu-latn' : 'en-US', {
          numberingSystem: 'latn',
          dateStyle: 'medium',
          timeStyle: 'short',
        }).format(new Date(bundleState.lastSyncedAt))
      )
    : null;

  const checklistRows = [
    {
      key: 'shell' as const,
      title: om.stepShell,
      sub: om.stepShellSub,
      done: bundleState.isReady || (progress ? progress.stepIndex > 1 : false),
    },
    {
      key: 'fonts' as const,
      title: om.stepFonts,
      sub: om.stepFontsSub,
      done: bundleState.isReady || (progress ? progress.stepIndex > 2 : false),
    },
    {
      key: 'datasets' as const,
      title: om.stepDatasets,
      sub: om.stepDatasetsSub,
      done: bundleState.isReady || (progress ? progress.stepIndex > 3 : false),
    },
    {
      key: 'persistence' as const,
      title: om.stepStorage,
      sub: om.stepStorageSub,
      done: bundleState.isReady && bundleState.persistedStorage,
    },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={om.dialogAria}
      className="absolute inset-0 z-50 flex flex-col"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Top Bar */}
      <div
        className="flex h-14 shrink-0 items-center justify-between border-b px-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="min-w-0">
          <h2 className="truncate text-base font-bold">{om.title}</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={om.closeAria}
          className="smooth-press flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="app-scroll flex-1 space-y-4 p-4">
        {/* Hero Status Card */}
        <section
          className="rounded-3xl p-4 text-white"
          style={{
            background: 'linear-gradient(145deg, #0A4A39 0%, #0F6A52 60%, #168366 100%)',
          }}
        >
          <div className="flex items-center justify-between gap-2 text-xs text-emerald-100">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              {isOnline ? (
                <Wifi className="h-3.5 w-3.5 text-amber-200" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-amber-200" />
              )}
              <span>{isOnline ? om.onlineBadge : om.offlineBadge}</span>
            </span>

            {bundleState.isReady && (
              <span className="tabular-nums font-bold text-amber-200">
                {formatSizeMb(bundleState.totalCachedBytes)} {t.settings.mbUnit}
              </span>
            )}
          </div>

          <h3 className="mt-2.5 text-base font-bold text-white">
            {bundleState.isReady ? om.heroReadyTitle : om.heroSetupTitle}
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-emerald-50/90">{om.heroDesc}</p>

          {formattedLastSynced && (
            <p className="mt-2 text-[11px] text-amber-200/95">
              {om.lastSyncedLabel(formattedLastSynced)}
            </p>
          )}
        </section>

        {/* Feedback Banner */}
        {feedbackBanner && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-2xl border p-3.5 text-xs font-medium leading-relaxed"
            style={{
              backgroundColor:
                feedbackBanner.tone === 'success'
                  ? 'var(--accent-soft)'
                  : 'var(--danger-soft)',
              borderColor:
                feedbackBanner.tone === 'success' ? 'var(--accent)' : 'var(--danger)',
              color: 'var(--text-primary)',
            }}
          >
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0"
              style={{
                color:
                  feedbackBanner.tone === 'success' ? 'var(--accent)' : 'var(--danger)',
              }}
            />
            <span>{feedbackBanner.text}</span>
          </div>
        )}

        {/* Primary 1-Tap Provision / Smart Sync Action */}
        <div className="space-y-2">
          <button
            type="button"
            disabled={syncing}
            onClick={handleProvisionOrSync}
            className="smooth-press flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-sm font-bold shadow-sm disabled:opacity-70"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-text)',
            }}
          >
            {syncing ? (
              <>
                <RefreshCw className="h-4 w-4 animate-spin" />
                <span>
                  {om.syncingProgress(formatNum(progress?.percent ?? 25))}
                </span>
              </>
            ) : !isOnline ? (
              <>
                <FileCheck2 className="h-4 w-4" />
                <span>{om.verifyOfflineBtn}</span>
              </>
            ) : bundleState.isReady ? (
              <>
                <RefreshCw className="h-4 w-4" />
                <span>{om.syncUpdateBtn}</span>
              </>
            ) : (
              <>
                <HardDriveDownload className="h-4 w-4" />
                <span>{om.downloadAllBtn}</span>
              </>
            )}
          </button>

          {progress && (
            <div
              className="h-2 w-full overflow-hidden rounded-full"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${progress.percent}%`,
                  backgroundColor: 'var(--accent)',
                }}
              />
            </div>
          )}
        </div>

        {/* 4-Layer Local Readiness Checklist */}
        <section
          className="space-y-2.5 rounded-2xl border p-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold">{om.checklistTitle}</h3>
            <Database className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
          </div>

          <div
            className="divide-y"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {checklistRows.map((row) => (
              <div
                key={row.key}
                className="flex items-start justify-between gap-3 py-2.5 first:pt-1 last:pb-0"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    {row.title}
                  </div>
                  <div
                    className="mt-0.5 text-[11px] leading-relaxed"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {row.sub}
                  </div>
                </div>
                <span
                  className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full"
                  style={{
                    backgroundColor: row.done ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    color: row.done ? 'var(--accent)' : 'var(--text-muted)',
                  }}
                >
                  <CheckCircle2 className="h-4 w-4" />
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Optional Quick Offline Short Surahs Audio Pack */}
        <section
          className="space-y-2.5 rounded-2xl border p-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-bold">{om.audioPackTitle}</h3>
            <Volume2 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
          </div>
          <p
            className="text-[11px] leading-relaxed"
            style={{ color: 'var(--text-secondary)' }}
          >
            {om.audioPackDesc(localizedReciterName)}
          </p>

          {shortAudioReady ? (
            <div
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>{om.audioPackReadyBadge}</span>
            </div>
          ) : (
            <button
              type="button"
              disabled={!isOnline || Boolean(downloadingAudio)}
              onClick={handleDownloadShortAudioPack}
              className="smooth-press flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border px-3 text-xs font-bold disabled:opacity-50"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <CloudDownload className="h-4 w-4" style={{ color: 'var(--accent)' }} />
              <span>
                {downloadingAudio
                  ? om.audioPackDownloading(
                      formatNum(downloadingAudio.done + 1),
                      formatNum(downloadingAudio.total)
                    )
                  : om.audioPackDownloadBtn}
              </span>
            </button>
          )}
        </section>

        <p className="pb-2 text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {om.zeroResourceNote}
        </p>
      </div>
    </div>
  );
};
