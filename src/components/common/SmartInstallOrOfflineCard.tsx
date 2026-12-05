import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  HardDriveDownload,
  Smartphone,
  WifiOff,
} from 'lucide-react';
import { useAppSettings } from '../../hooks/useAppSettings';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import {
  inspectOfflineReadiness,
  loadSavedOfflineState,
  provisionOrSyncOfflineBundle,
  type OfflineBundleState,
} from '../../lib/offlineEngine';
import { PWAInstallModal } from '../settings/PWAInstallModal';
import { OfflineCenterModal } from '../settings/OfflineCenterModal';

export const SmartInstallOrOfflineCard: React.FC = () => {
  const { t, formatNum } = useAppSettings();
  const { canPromptDirectly, isStandalone, isIOS, isOnline, promptInstall } =
    usePWAInstall();

  const [offlineState, setOfflineState] = useState<OfflineBundleState>(() =>
    loadSavedOfflineState()
  );
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [showOfflineModal, setShowOfflineModal] = useState(false);
  const [autoRunOfflineDownload, setAutoRunOfflineDownload] = useState(false);

  const silentSyncRanRef = useRef(false);

  const formatSizeMb = useCallback(
    (bytes: number): string => {
      const mb = Math.max(2.1, bytes / (1024 * 1024));
      return formatNum(mb.toFixed(1));
    },
    [formatNum]
  );

  // Inspect local offline cache state and run silent differential sync when online in standalone mode
  useEffect(() => {
    let active = true;
    inspectOfflineReadiness()
      .then((st) => {
        if (!active) return;
        setOfflineState(st);

        // When installed (or already enabled) and online, silently verify & update via 1.1 KB SHA-256 manifest
        if (isStandalone && isOnline && st.isReady && !silentSyncRanRef.current) {
          silentSyncRanRef.current = true;
          provisionOrSyncOfflineBundle()
            .then((res) => {
              if (active && res.ok) {
                setOfflineState(res.state);
              }
            })
            .catch(() => {});
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [isStandalone, isOnline]);

  const handleInstallClick = async () => {
    if (canPromptDirectly) {
      const accepted = await promptInstall();
      if (!accepted) {
        // User dismissed native sheet — do nothing intrusive
      }
      return;
    }
    setShowInstallModal(true);
  };

  const handleOfflineClick = () => {
    // If not yet downloaded and online, auto-trigger full offline download immediately when modal opens
    setAutoRunOfflineDownload(!offlineState.isReady && isOnline);
    setShowOfflineModal(true);
  };

  const sa = t.home.smartAction;

  return (
    <>
      {!isStandalone ? (
        /* STATE A: App NOT Installed -> Prominent Install App Button */
        <button
          type="button"
          onClick={handleInstallClick}
          className="smooth-press flex min-h-[62px] w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-start"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--accent)',
          }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              {isIOS ? (
                <Smartphone className="h-5 w-5" />
              ) : (
                <Download className="h-5 w-5" />
              )}
            </span>
            <div className="min-w-0">
              <div className="truncate text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                {sa.installTitle}
              </div>
              <div
                className="mt-0.5 line-clamp-2 text-[11px] leading-snug"
                style={{ color: 'var(--text-secondary)' }}
              >
                {canPromptDirectly
                  ? sa.installDirectSub
                  : isIOS
                    ? sa.installIosSub
                    : sa.installManualSub}
              </div>
            </div>
          </div>

          <span
            className="shrink-0 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-text)',
            }}
          >
            {sa.installBtn}
          </span>
        </button>
      ) : (
        /* STATE B: App IS Installed -> Install Button Disappears & Offline Mode Button Appears in Its Exact Slot */
        <button
          type="button"
          onClick={handleOfflineClick}
          className="smooth-press flex min-h-[62px] w-full items-center justify-between gap-3 rounded-2xl border p-3.5 text-start"
          style={{
            backgroundColor: offlineState.isReady ? 'var(--bg-surface)' : 'var(--accent-soft)',
            borderColor: offlineState.isReady ? 'var(--border-strong)' : 'var(--accent)',
          }}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: offlineState.isReady ? 'var(--accent-soft)' : 'var(--bg-surface)',
                color: 'var(--accent)',
              }}
            >
              {!isOnline ? (
                <WifiOff className="h-5 w-5" />
              ) : offlineState.isReady ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <HardDriveDownload className="h-5 w-5" />
              )}
            </span>

            <div className="min-w-0">
              <div className="truncate text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                {offlineState.isReady ? sa.offlineReadyTitle : sa.offlineSetupTitle}
              </div>
              <div
                className="mt-0.5 line-clamp-2 text-[11px] leading-snug"
                style={{ color: 'var(--text-secondary)' }}
              >
                {!isOnline
                  ? sa.offlineActiveSub
                  : offlineState.isReady
                    ? sa.offlineSyncedSub(formatSizeMb(offlineState.totalCachedBytes))
                    : sa.offlinePromptSub}
              </div>
            </div>
          </div>

          <span
            className="shrink-0 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold"
            style={{
              backgroundColor: offlineState.isReady ? 'var(--bg-subtle)' : 'var(--accent)',
              color: offlineState.isReady ? 'var(--accent)' : 'var(--accent-text)',
            }}
          >
            {offlineState.isReady ? sa.offlineManageBtn : sa.offlineDownloadBtn}
          </span>
        </button>
      )}

      <PWAInstallModal
        isOpen={showInstallModal}
        onClose={() => setShowInstallModal(false)}
      />

      <OfflineCenterAutoRunnerModal
        isOpen={showOfflineModal}
        autoStart={autoRunOfflineDownload}
        onClose={() => {
          setShowOfflineModal(false);
          setAutoRunOfflineDownload(false);
        }}
        onStateUpdated={setOfflineState}
      />
    </>
  );
};

interface AutoRunnerProps {
  isOpen: boolean;
  autoStart: boolean;
  onClose: () => void;
  onStateUpdated: (st: OfflineBundleState) => void;
}

const OfflineCenterAutoRunnerModal: React.FC<AutoRunnerProps> = ({
  isOpen,
  autoStart,
  onClose,
  onStateUpdated,
}) => {
  return (
    <OfflineCenterModal
      isOpen={isOpen}
      autoStartOnOpen={autoStart}
      onClose={onClose}
      onStateUpdated={onStateUpdated}
    />
  );
};
