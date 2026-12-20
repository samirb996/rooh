import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Bell,
  BellRing,
  Bug,
  Clock,
  Code2,
  Database,
  Download,
  ExternalLink,
  Globe,
  HardDriveDownload,
  LayoutGrid,
  MonitorSmartphone,
  Palette,
  RotateCw,
  Share2,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Trash2,
  Upload,
  Vibrate,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  DataManifest,
  DayBoundaryMode,
  OrientationMode,
  PersistentPrayerMode,
  ThemePreference,
} from '../../types/domain';
import { useAppSettings } from '../../hooks/useAppSettings';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import {
  requestAndCheckPersistentStorage,
  type StoragePersistenceStatus,
} from '../../db/database';
import { exportFullBackup, restoreFullBackupFromJson } from '../../db/backup';
import { clearAllAudioCache, inspectAudioCacheStats } from '../../lib/audioCache';
import { formatLocalDateKey } from '../../lib/dateUtils';
import { applyAppUpdateReload, checkForAppUpdateNow } from '../../lib/pwaUpdater';
import {
  dismissPersistentNextPrayerNotification,
  getNotificationPermissionState,
  requestAppNotificationPermission,
  resolvePersistentPrayerMode,
  sendTestPrayerNotification,
  updatePersistentNextPrayerNotification,
  type NotificationPermissionState,
} from '../../lib/notificationEngine';
import { PWAInstallModal } from './PWAInstallModal';
import { OfflineCenterModal } from './OfflineCenterModal';
import { ShareAppModal } from '../common/ShareAppModal';
import { BACK_PRIORITY, useBackHandler } from '../../lib/backNavigation';

interface SettingsScreenProps {
  onBack?: () => void;
}

const THEME_SWATCHES: Array<{ id: ThemePreference; swatch: string }> = [
  {
    id: 'system',
    swatch: 'linear-gradient(135deg, #FAF6EE 50%, #121816 50%)',
  },
  { id: 'cream', swatch: '#FAF6EE' },
  { id: 'emerald', swatch: '#0D6B52' },
  { id: 'dark', swatch: '#1E2724' },
  { id: 'amoled', swatch: '#000000' },
];

const ToggleSwitch: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
}> = ({ checked, onChange, ariaLabel }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={ariaLabel}
    dir="ltr"
    onClick={() => onChange(!checked)}
    className="relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors"
    style={{
      backgroundColor: checked ? 'var(--accent)' : 'var(--border-strong)',
    }}
  >
    <span
      className="inline-block rounded-full bg-white shadow-sm transition-transform"
      style={{
        width: '18px',
        height: '18px',
        transform: checked ? 'translateX(22px)' : 'translateX(3px)',
      }}
    />
  </button>
);

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ onBack }) => {
  const {
    settings,
    locale,
    languageMode,
    themeMode,
    orientationMode,
    viewportTransform,
    isRtl,
    supportedLocales,
    t,
    formatNum,
    setThemeMode,
    setOrientationMode,
    flipLandscapeRotationDir,
    setLanguageMode,
    updateSettings,
    notifyBackupRestored,
  } = useAppSettings();
  const { isStandalone, isOnline } = usePWAInstall();

  const [showInstallModal, setShowInstallModal] = useState(false);
  const [showOfflineModal, setShowOfflineModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);

  // Hierarchical Back Navigation for Settings Modals
  useBackHandler(showInstallModal, () => setShowInstallModal(false), BACK_PRIORITY.MODAL);
  useBackHandler(showOfflineModal, () => setShowOfflineModal(false), BACK_PRIORITY.MODAL);
  const [storageStatus, setStorageStatus] = useState<StoragePersistenceStatus | null>(null);
  const [audioFilesCount, setAudioFilesCount] = useState<number>(0);
  const [manifest, setManifest] = useState<DataManifest | null>(null);
  const [backupMessage, setBackupMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermissionState>(() =>
    getNotificationPermissionState()
  );
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const [updateCheckStatus, setUpdateCheckStatus] = useState<string | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);

  const handleManualUpdateCheck = async () => {
    if (checkingUpdate) return;
    setCheckingUpdate(true);
    setUpdateCheckStatus(null);
    const res = await checkForAppUpdateNow(true);
    setCheckingUpdate(false);
    if (res === 'updated') {
      setUpdateCheckStatus(
        locale === 'ar'
          ? 'تم العثور على تحديث جديد! اضغط لتطبيقه الآن.'
          : 'New update found! Reloading...'
      );
      window.setTimeout(() => applyAppUpdateReload(), 900);
    } else if (res === 'offline') {
      setUpdateCheckStatus(
        locale === 'ar'
          ? 'أنت غير متصل بالإنترنت حالياً.'
          : 'You are currently offline.'
      );
    } else {
      setUpdateCheckStatus(
        locale === 'ar'
          ? 'أنت تستخدم أحدث إصدار من «رووح» (التحقق التلقائي كل 24 ساعة).'
          : 'You are on the latest version (auto-checks every 24h when online).'
      );
    }
  };

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleToggleNotifications = async (enable: boolean) => {
    setNotifFeedback(null);
    if (!enable) {
      await updateSettings({ notificationsEnabled: false });
      await dismissPersistentNextPrayerNotification();
      return;
    }
    const perm = await requestAppNotificationPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      await updateSettings({ notificationsEnabled: true });
      if (settings.persistentNextPrayerNotification) {
        await updatePersistentNextPrayerNotification(
          { ...settings, notificationsEnabled: true },
          locale
        );
      }
      setNotifFeedback(
        locale === 'ar'
          ? 'تم تفعيل صلاحية الإشعارات بنجاح.'
          : 'Notifications permission granted and enabled.'
      );
    } else if (perm === 'denied') {
      await updateSettings({ notificationsEnabled: false });
      setNotifFeedback(
        locale === 'ar'
          ? 'تم رفض الإشعارات من المتصفح. يمكنك تفعيلها من إعدادات الموقع في المتصفح.'
          : 'Notification permission was denied. Enable it in browser site settings.'
      );
    } else if (perm === 'unsupported') {
      setNotifFeedback(
        locale === 'ar'
          ? 'هذا المتصفح لا يدعم إشعارات الويب.'
          : 'Web notifications are not supported in this browser.'
      );
    }
  };

  const handleChangePersistentMode = async (mode: PersistentPrayerMode) => {
    setNotifFeedback(null);
    if (mode !== 'off' && notifPermission !== 'granted') {
      const perm = await requestAppNotificationPermission();
      setNotifPermission(perm);
      if (perm !== 'granted') {
        setNotifFeedback(
          locale === 'ar'
            ? 'يرجى السماح بصلاحية الإشعارات أولاً.'
            : 'Please allow notification permission first.'
        );
        return;
      }
      const nextSettings = {
        ...settings,
        notificationsEnabled: true,
        persistentNextPrayerNotification: true,
        persistentNextPrayerMode: mode,
      };
      await updateSettings({
        notificationsEnabled: true,
        persistentNextPrayerNotification: true,
        persistentNextPrayerMode: mode,
      });
      await updatePersistentNextPrayerNotification(nextSettings, locale);
      return;
    }

    const nextSettings = {
      ...settings,
      persistentNextPrayerNotification: mode !== 'off',
      persistentNextPrayerMode: mode,
    };
    await updateSettings({
      persistentNextPrayerNotification: mode !== 'off',
      persistentNextPrayerMode: mode,
    });
    if (mode !== 'off') {
      await updatePersistentNextPrayerNotification(nextSettings, locale);
    } else {
      await dismissPersistentNextPrayerNotification();
    }
  };

  const handleSendTestNotification = async () => {
    setNotifFeedback(null);
    let perm = getNotificationPermissionState();
    if (perm === 'default') {
      perm = await requestAppNotificationPermission();
      setNotifPermission(perm);
    }
    if (perm !== 'granted') {
      setNotifFeedback(
        locale === 'ar'
          ? 'يرجى منح صلاحية الإشعارات أولاً لتجربة التنبيه.'
          : 'Please grant notification permission first.'
      );
      return;
    }
    const ok = await sendTestPrayerNotification(settings, locale);
    setNotifFeedback(
      ok
        ? locale === 'ar'
          ? 'تم إرسال إشعار تجريبي إلى شريط إشعارات الهاتف.'
          : 'Test notification sent to your device notification shade.'
        : locale === 'ar'
          ? 'تعذر إرسال الإشعار التجريبي.'
          : 'Could not send test notification.'
    );
  };

  useEffect(() => {
    let active = true;
    requestAndCheckPersistentStorage()
      .then((st) => {
        if (active) setStorageStatus(st);
      })
      .catch(() => {});

    inspectAudioCacheStats()
      .then((stats) => {
        if (active) setAudioFilesCount(stats.cachedFilesCount);
      })
      .catch(() => {});

    fetch('/data/data-manifest.json')
      .then(async (res) => {
        if (!res.ok) return;
        const json = (await res.json()) as DataManifest;
        if (active) setManifest(json);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, []);

  const formatBytesLocalized = (bytes?: number): string => {
    if (typeof bytes !== 'number' || Number.isNaN(bytes)) return t.settings.notAvailable;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} ${t.settings.kbUnit}`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} ${t.settings.mbUnit}`;
  };

  const handleExportBackup = async () => {
    try {
      const payload = await exportFullBackup();
      const jsonStr = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rouh-backup-${formatLocalDateKey(new Date())}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 3000);
      setBackupMessage({ type: 'success', text: t.settings.exportSuccess });
    } catch {
      setBackupMessage({ type: 'error', text: t.settings.exportError });
    }
  };

  const handleImportFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const result = await restoreFullBackupFromJson(text, locale);
      if (!result.ok) {
        setBackupMessage({ type: 'error', text: result.error });
        return;
      }
      await notifyBackupRestored();
      setBackupMessage({
        type: 'success',
        text: t.settings.restoreSuccess(
          formatNum(result.summary.bookmarks),
          formatNum(result.summary.adhkarDays),
          formatNum(result.summary.tasbihPhrases)
        ),
      });
    } catch {
      setBackupMessage({ type: 'error', text: t.settings.restoreReadError });
    }
  };

  const handleClearAudioCache = async () => {
    await clearAllAudioCache();
    setAudioFilesCount(0);
    const updatedStorage = await requestAndCheckPersistentStorage();
    setStorageStatus(updatedStorage);
    setBackupMessage({ type: 'success', text: t.settings.clearAudioSuccess });
  };

  const BackIcon = isRtl ? ArrowRight : ArrowLeft;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Clean Compact Header */}
      <header
        className="flex h-[52px] shrink-0 items-center justify-between gap-2 border-b px-3"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label={t.common.back}
              className="smooth-press flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl"
              style={{ color: 'var(--text-secondary)' }}
            >
              <BackIcon className="h-5 w-5" />
            </button>
          )}
          <h1 className="truncate text-base font-bold">{t.settings.title}</h1>
        </div>

        <span
          className="flex shrink-0 items-center gap-1.5 text-xs font-medium"
          style={{ color: 'var(--text-muted)' }}
        >
          {isOnline ? (
            <Wifi className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
          ) : (
            <WifiOff className="h-3.5 w-3.5" style={{ color: 'var(--gold-ornament)' }} />
          )}
          <span>{isOnline ? t.settings.onlineReadyBadge : t.settings.offlineActiveBadge}</span>
        </span>
      </header>

      <div className="app-scroll flex-1 space-y-3 p-3.5">
        {/* 1. Language — Compact 3-Option Icon Row */}
        <section
          className="rounded-2xl border p-3.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="mb-2.5 flex items-center gap-2">
            <Globe className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-bold">{t.settings.languageSectionTitle}</h2>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => setLanguageMode('system')}
              aria-pressed={languageMode === 'system'}
              className="smooth-press min-h-[42px] truncate rounded-xl border px-2 text-xs font-bold"
              style={{
                backgroundColor:
                  languageMode === 'system' ? 'var(--accent)' : 'var(--bg-subtle)',
                borderColor:
                  languageMode === 'system' ? 'var(--accent)' : 'var(--border-subtle)',
                color: languageMode === 'system' ? 'var(--accent-text)' : 'var(--text-primary)',
              }}
            >
              {t.settings.systemDefaultLabel}
            </button>
            {supportedLocales.map((loc) => {
              const active = languageMode === loc.code;
              return (
                <button
                  key={loc.code}
                  type="button"
                  onClick={() => setLanguageMode(loc.code)}
                  aria-pressed={active}
                  className="smooth-press min-h-[42px] truncate rounded-xl border px-2 text-xs font-bold"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--bg-subtle)',
                    borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                  }}
                >
                  {loc.nativeName}
                </button>
              );
            })}
          </div>
        </section>

        {/* 2. Theme — Visual Swatch Bar */}
        <section
          className="rounded-2xl border p-3.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="mb-2.5 flex items-center gap-2">
            <Palette className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-bold">{t.settings.themeTitle}</h2>
          </div>

          <div className="grid grid-cols-5 gap-1.5">
            {THEME_SWATCHES.map(({ id, swatch }) => {
              const active = themeMode === id;
              const label =
                id === 'system' ? t.settings.systemDefaultLabel : t.settings.themes[id].label;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setThemeMode(id)}
                  aria-pressed={active}
                  className="smooth-press flex min-h-[60px] flex-col items-center justify-center gap-1.5 rounded-xl border px-1 py-1.5"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                    borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    color: active ? 'var(--accent)' : 'var(--text-primary)',
                  }}
                >
                  <span
                    className="h-5 w-5 rounded-full border"
                    style={{
                      background: swatch,
                      borderColor: active ? 'var(--accent)' : 'var(--border-strong)',
                    }}
                  />
                  <span className="max-w-full truncate text-[10.5px] font-bold">{label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. Orientation — Compact 3-Icon Grid */}
        <section
          className="rounded-2xl border p-3.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="mb-2.5 flex items-center gap-2">
            <RotateCw className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-bold">{t.settings.orientationTitle}</h2>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'auto', label: t.settings.orientAuto, Icon: RotateCw },
                { id: 'portrait', label: t.settings.orientPortrait, Icon: Smartphone },
                { id: 'landscape', label: t.settings.orientLandscape, Icon: MonitorSmartphone },
              ] as Array<{
                id: OrientationMode;
                label: string;
                Icon: React.ComponentType<{ className?: string }>;
              }>
            ).map(({ id, label, Icon }) => {
              const active = orientationMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setOrientationMode(id)}
                  aria-pressed={active}
                  className="smooth-press flex min-h-[48px] flex-col items-center justify-center gap-1 rounded-xl border px-2 py-1.5"
                  style={{
                    backgroundColor: active ? 'var(--accent)' : 'var(--bg-subtle)',
                    borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                  }}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate text-[11px] font-bold">{label}</span>
                </button>
              );
            })}
          </div>

          {viewportTransform.cssRotated && (
            <button
              type="button"
              onClick={flipLandscapeRotationDir}
              aria-label={t.settings.flipRotationAria}
              className="smooth-press mt-2 flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border px-3 text-xs font-bold"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-strong)',
                color: 'var(--accent)',
              }}
            >
              <ArrowLeftRight className="h-4 w-4 shrink-0" />
              <span>{t.settings.flipRotationBtn}</span>
            </button>
          )}
        </section>

        {/* 4. Quick Preferences — Icon-Led Toggle Switches + Day Reset */}
        <section
          className="rounded-2xl border p-3.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="mb-2 flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-bold">{t.settings.preferencesTitle}</h2>
          </div>

          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex min-h-[46px] items-center justify-between gap-2 py-1.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <Sun className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                <span className="truncate text-xs font-semibold">
                  {t.settings.keepScreenAwakeToggle}
                </span>
              </div>
              <ToggleSwitch
                checked={settings.keepScreenAwake !== false}
                onChange={(v) => updateSettings({ keepScreenAwake: v })}
                ariaLabel={t.settings.keepScreenAwakeToggle}
              />
            </div>

            <div className="flex min-h-[46px] items-center justify-between gap-2 py-1.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <Vibrate className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                <span className="truncate text-xs font-semibold">{t.settings.hapticToggle}</span>
              </div>
              <ToggleSwitch
                checked={settings.hapticEnabled}
                onChange={(v) => updateSettings({ hapticEnabled: v })}
                ariaLabel={t.settings.hapticToggle}
              />
            </div>

            <div className="flex min-h-[46px] items-center justify-between gap-2 py-1.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <Volume2 className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                <span className="truncate text-xs font-semibold">
                  {t.settings.soundClickToggle}
                </span>
              </div>
              <ToggleSwitch
                checked={settings.soundClickEnabled}
                onChange={(v) => updateSettings({ soundClickEnabled: v })}
                ariaLabel={t.settings.soundClickToggle}
              />
            </div>

            <div className="flex min-h-[46px] items-center justify-between gap-2 py-1.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <ArrowDownCircle
                  className="h-4 w-4 shrink-0"
                  style={{ color: 'var(--text-muted)' }}
                />
                <span className="truncate text-xs font-semibold">
                  {t.settings.autoAdvanceToggle}
                </span>
              </div>
              <ToggleSwitch
                checked={settings.autoAdvanceAdhkar}
                onChange={(v) => updateSettings({ autoAdvanceAdhkar: v })}
                ariaLabel={t.settings.autoAdvanceToggle}
              />
            </div>

            {/* Compact Day Reset Row */}
            <div className="flex min-h-[48px] items-center justify-between gap-2 pt-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <Clock className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                <span className="truncate text-xs font-semibold">
                  {t.settings.dayBoundaryTitle}
                </span>
              </div>
              <div
                className="grid shrink-0 grid-cols-2 gap-1 rounded-xl p-0.5"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                {(['midnight', 'fajr'] as DayBoundaryMode[]).map((bId) => {
                  const active = settings.dayBoundary === bId;
                  return (
                    <button
                      key={bId}
                      type="button"
                      onClick={() => updateSettings({ dayBoundary: bId })}
                      className="smooth-press min-h-[32px] whitespace-nowrap rounded-lg px-2.5 text-[11px] font-bold"
                      style={{
                        backgroundColor: active ? 'var(--accent)' : 'transparent',
                        color: active ? 'var(--accent-text)' : 'var(--text-secondary)',
                      }}
                    >
                      {t.settings.dayBoundaries[bId]}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* 5. App, Offline & Backup — Clean Icon Action Buttons */}
        <section
          className="space-y-2.5 rounded-2xl border p-3.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
            <h2 className="text-sm font-bold">{t.settings.backupTitle}</h2>
          </div>

          {backupMessage && (
            <div
              role="status"
              className="rounded-xl border px-3 py-2 text-xs font-medium"
              style={{
                backgroundColor:
                  backupMessage.type === 'success' ? 'var(--accent-soft)' : 'var(--danger-soft)',
                borderColor:
                  backupMessage.type === 'success' ? 'var(--accent)' : 'var(--danger)',
                color: 'var(--text-primary)',
              }}
            >
              {backupMessage.text}
            </div>
          )}

          {/* Primary Action Grid */}
          <div className="grid grid-cols-2 gap-2">
            {!isStandalone && (
              <button
                type="button"
                onClick={() => setShowInstallModal(true)}
                className="smooth-press flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <Smartphone className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                <span className="truncate">{t.settings.pwaOpenGuideBtn}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowOfflineModal(true)}
              className={`smooth-press flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-xs font-bold ${
                isStandalone ? 'col-span-2' : ''
              }`}
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-text)',
              }}
            >
              <HardDriveDownload className="h-4 w-4 shrink-0" />
              <span className="truncate">{t.settings.appAndOfflineTitle}</span>
            </button>

            <button
              type="button"
              onClick={handleExportBackup}
              className="smooth-press flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <Download className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <span className="truncate">{t.settings.exportJsonBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="smooth-press flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <Upload className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <span className="truncate">{t.settings.restoreJsonBtn}</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFileChange}
              className="hidden"
              aria-label={t.settings.chooseBackupAria}
            />
          </div>

          {/* 24-Hour Auto-Update & Manual Check Button */}
          <button
            type="button"
            disabled={checkingUpdate}
            onClick={handleManualUpdateCheck}
            className="smooth-press flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold disabled:opacity-60"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <RotateCw
              className={`h-3.5 w-3.5 shrink-0 ${checkingUpdate ? 'animate-spin' : ''}`}
              style={{ color: 'var(--accent)' }}
            />
            <span>
              {checkingUpdate
                ? locale === 'ar'
                  ? 'جارٍ التحقق من التحديثات...'
                  : 'Checking for updates...'
                : locale === 'ar'
                  ? 'التحقق من وجود تحديث (تلقائي كل 24 ساعة)'
                  : 'Check for Updates (Auto every 24h)'}
            </span>
          </button>

          {updateCheckStatus && (
            <p className="text-center text-[11px] font-medium" style={{ color: 'var(--accent)' }}>
              {updateCheckStatus}
            </p>
          )}

          {/* Single-Line Compact Storage Metadata + Optional Clear Audio */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5 text-[11px]"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
          >
            <div className="tabular-nums flex flex-wrap items-center gap-1.5">
              <span>
                {storageStatus?.persisted
                  ? t.settings.persistentActive
                  : t.settings.persistentStandard}
              </span>
              {storageStatus?.usageBytes !== undefined && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatBytesLocalized(storageStatus.usageBytes)}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>{t.settings.cachedAudioCount(formatNum(audioFilesCount))}</span>
            </div>

            {audioFilesCount > 0 && (
              <button
                type="button"
                onClick={handleClearAudioCache}
                className="smooth-press flex min-h-[30px] items-center gap-1 rounded-lg px-2 text-[11px] font-bold"
                style={{ color: 'var(--danger)' }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{t.settings.clearAudioBtn}</span>
              </button>
            )}
          </div>
        </section>

        {/* 5B. Prayer Notifications, Persistent Next-Prayer Shade & Android Shortcuts/Widgets */}
        <section
          className="space-y-3 rounded-2xl border p-3.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <h2 className="text-sm font-bold">
                {locale === 'ar' ? 'الإشعارات والتنبيهات' : 'Notifications & Alerts'}
              </h2>
            </div>
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-bold"
              style={{
                backgroundColor:
                  notifPermission === 'granted' ? 'var(--accent-soft)' : 'var(--bg-subtle)',
                color:
                  notifPermission === 'granted' ? 'var(--accent)' : 'var(--text-muted)',
              }}
            >
              {notifPermission === 'granted'
                ? locale === 'ar'
                  ? 'مسموح'
                  : 'Allowed'
                : notifPermission === 'denied'
                  ? locale === 'ar'
                    ? 'مرفوض'
                    : 'Blocked'
                  : notifPermission === 'unsupported'
                    ? locale === 'ar'
                      ? 'غير مدعوم'
                      : 'Unsupported'
                    : locale === 'ar'
                      ? 'بانتظار الإذن'
                      : 'Not requested'}
            </span>
          </div>

          {notifFeedback && (
            <div
              role="status"
              className="rounded-xl border px-3 py-2 text-xs font-medium"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              {notifFeedback}
            </div>
          )}

          {/* Master Notification Permission Switch */}
          <div className="flex items-center justify-between gap-3 py-1">
            <div className="min-w-0">
              <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                {locale === 'ar' ? 'تفعيل إشعارات التطبيق' : 'Enable App Notifications'}
              </p>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {locale === 'ar'
                  ? 'طلب صلاحية الإشعارات لتنبيهات الصلاة والأذان'
                  : 'Request permission for prayer and Adhan alerts'}
              </p>
            </div>
            <ToggleSwitch
              checked={Boolean(settings.notificationsEnabled && notifPermission === 'granted')}
              onChange={handleToggleNotifications}
              ariaLabel={locale === 'ar' ? 'تفعيل إشعارات التطبيق' : 'Enable App Notifications'}
            />
          </div>

          {/* Adhan Alert Switch */}
          <div
            className="flex items-center justify-between gap-3 border-t pt-2.5"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="min-w-0">
              <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                {locale === 'ar' ? 'تنبيه الأذان ومواقيت الصلاة' : 'Prayer Time & Adhan Alerts'}
              </p>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {locale === 'ar'
                  ? 'إرسال إشعار وتشغيل صوت الأذان المختار عند دخول الوقت'
                  : 'Send notification and play configured Adhan at prayer time'}
              </p>
            </div>
            <ToggleSwitch
              checked={Boolean(settings.adhanNotificationsEnabled)}
              onChange={(next) => updateSettings({ adhanNotificationsEnabled: next })}
              ariaLabel={locale === 'ar' ? 'تنبيه الأذان ومواقيت الصلاة' : 'Prayer Time & Adhan Alerts'}
            />
          </div>

          {/* Pre-prayer Reminder Timing */}
          <div
            className="space-y-1.5 border-t pt-2.5"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
              {locale === 'ar' ? 'توقيت التنبيه' : 'Reminder Timing'}
            </p>
            <div className="grid grid-cols-4 gap-1.5">
              {([0, 5, 10, 15] as const).map((mins) => {
                const active = (settings.prePrayerReminderMinutes ?? 0) === mins;
                return (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => updateSettings({ prePrayerReminderMinutes: mins })}
                    className="smooth-press min-h-[34px] rounded-xl border px-1.5 text-[11px] font-bold"
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'var(--bg-subtle)',
                      borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                      color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                    }}
                  >
                    {mins === 0
                      ? locale === 'ar'
                        ? 'عند الوقت'
                        : 'On time'
                      : locale === 'ar'
                        ? `-${formatNum(mins)} د`
                        : `-${formatNum(mins)}m`}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Persistent Next Prayer Notification Mode (Off / 1h Before [Default] / Always) */}
          <div
            className="space-y-1.5 border-t pt-2.5"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                {locale === 'ar'
                  ? 'الإشعار الدائم للصلاة القادمة'
                  : 'Persistent Next-Prayer Notification'}
              </p>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {locale === 'ar'
                  ? 'يظهر قبل الصلاة بساعة تلقائياً أو دائماً أو يتم إيقافه'
                  : 'Show automatically 1h before prayer (default), always, or off'}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'off', ar: 'إيقاف', en: 'Off' },
                  { id: 'before_1h', ar: 'قبل ساعة (تلقائي)', en: '1h Before' },
                  { id: 'always', ar: 'دائماً', en: 'Always' },
                ] as const
              ).map((opt) => {
                const currentMode =
                  notifPermission === 'granted' ? resolvePersistentPrayerMode(settings) : 'off';
                const active = currentMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleChangePersistentMode(opt.id)}
                    className="smooth-press min-h-[34px] truncate rounded-xl border px-1.5 text-[11px] font-bold"
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'var(--bg-subtle)',
                      borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                      color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                    }}
                  >
                    {locale === 'ar' ? opt.ar : opt.en}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Test Notification Button */}
          <button
            type="button"
            onClick={handleSendTestNotification}
            className="smooth-press flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-bold"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-strong)',
              color: 'var(--accent)',
            }}
          >
            <BellRing className="h-4 w-4 shrink-0" />
            <span>
              {locale === 'ar' ? 'إرسال إشعار تجريبي الآن' : 'Send Test Notification Now'}
            </span>
          </button>

          {/* Android Home Screen Shortcuts & Widget Capabilities Info */}
          <div
            className="rounded-xl border p-3 text-[11px] leading-relaxed"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <div className="mb-1 flex items-center gap-1.5 font-bold" style={{ color: 'var(--text-primary)' }}>
              <LayoutGrid className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
              <span>
                {locale === 'ar'
                  ? 'اختصارات الشاشة الرئيسية والودجت (Android)'
                  : 'Home Screen Shortcuts & Widgets (Android)'}
              </span>
            </div>
            <p>
              {locale === 'ar'
                ? 'بعد تثبيت التطبيق، اضغط مطولاً على أيقونة «رووح» في الشاشة الرئيسية للوصول السريع للمصحف، الأذكار، الصلاة، والقبلة. (ملاحظة: الودجت التفاعلي الثابت على الشاشة الرئيسية في أندرويد يتطلب غلاف تطبيق أصلي TWA/Android لأن متصفحات الويب لا تدعم AppWidgets مباشرة، بينما إشعار الصلاة القادمة في شريط الإشعارات يعمل مباشرة من هنا).'
                : 'After installing, long-press the Rouh icon for instant shortcuts (Quran, Adhkar, Prayer, Qibla). Note: Native Android Home Screen Widgets require a TWA/native wrapper as mobile browsers do not expose AppWidget APIs, while the notification shade countdown works directly.'}
            </p>
          </div>
        </section>

        {/* 5C. Open Source Repository & Reuse License */}
        <section
          className="space-y-2.5 rounded-2xl border p-3.5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Code2 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <h2 className="text-sm font-bold">
                {locale === 'ar' ? 'مشروع مفتوح المصدر' : 'Open Source Project'}
              </h2>
            </div>
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-bold"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent)',
              }}
            >
              MIT License
            </span>
          </div>

          <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {locale === 'ar'
              ? 'تطبيق «رووح» مفتوح المصدر بالكامل ومتاح بترخيص MIT لإعادة الاستخدام والتعديل والنشر بحرية لأي شخص كصدقة جارية ومشروع مجاني بلا إعلانات.'
              : 'Rouh is 100% open source under the MIT License — free to reuse, modify, self-host, and deploy without ads or tracking.'}
          </p>

          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            className="smooth-press flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl text-xs font-bold"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-text)',
            }}
          >
            <Share2 className="h-4 w-4 shrink-0" />
            <span>
              {locale === 'ar'
                ? 'شارك التطبيق واكسب الأجر (QR + رابط)'
                : 'Share Rouh & Earn Reward (QR + Link)'}
            </span>
          </button>

          <a
            href="https://github.com/samirb996/rooh"
            target="_blank"
            rel="noopener noreferrer"
            className="smooth-press flex min-h-[40px] w-full items-center justify-between rounded-xl border px-3 text-xs font-bold"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <span className="truncate" dir="ltr">
              github.com/samirb996/rooh
            </span>
            <ExternalLink className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
          </a>

          <a
            href="https://github.com/samirb996/rooh/issues/new?template=bug_report.md"
            target="_blank"
            rel="noopener noreferrer"
            className="smooth-press flex min-h-[40px] w-full items-center justify-between rounded-xl border px-3 text-xs font-bold"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <span className="flex items-center gap-2 truncate">
              <Bug className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <span className="truncate">
                {locale === 'ar'
                  ? 'الإبلاغ عن مشكلة أو اقتراح (مع إرفاق صورة)'
                  : 'Report a Bug or Feedback (with Screenshot)'}
              </span>
            </span>
            <ExternalLink className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
          </a>
        </section>

        {/* 6. Ultra-Compact Verified Footer */}
        <div
          className="flex flex-col items-center gap-1 py-2 text-center text-[11px]"
          style={{ color: 'var(--text-muted)' }}
        >
          <div className="flex items-center gap-1.5 font-medium" style={{ color: 'var(--accent)' }}>
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>{t.settings.privacyFooter}</span>
          </div>
          {manifest && (
            <span className="tabular-nums">
              {t.settings.integrityStats(
                formatNum(manifest.files['quran-uthmani.json'].surahCount),
                formatNum(manifest.files['quran-uthmani.json'].ayahCount),
                formatNum(manifest.files['quran-uthmani.json'].pageCount)
              )}
            </span>
          )}
        </div>
      </div>

      <PWAInstallModal
        isOpen={showInstallModal}
        onClose={() => setShowInstallModal(false)}
      />

      <OfflineCenterModal
        isOpen={showOfflineModal}
        onClose={() => setShowOfflineModal(false)}
      />

      <ShareAppModal isOpen={showShareModal} onClose={() => setShowShareModal(false)} />
    </div>
  );
};
