import React from 'react';
import {
  AlignJustify,
  ArrowLeftRight,
  BookOpen,
  Check,
  Minus,
  MonitorSmartphone,
  Plus,
  RotateCw,
  Settings2,
  Smartphone,
  Sun,
  Volume2,
  X,
} from 'lucide-react';
import type { AppTheme, OrientationMode, ThemePreference } from '../../types/domain';
import { useAppSettings } from '../../hooks/useAppSettings';
import { VERIFIED_RECITERS } from '../../lib/audioCache';

interface QuranDisplaySheetProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenGlobalSettings?: () => void;
}

interface MushafPreviewPalette {
  id: ThemePreference;
  bg: string;
  frameBg: string;
  border: string;
  bannerBg: string;
  text: string;
  ornament: string;
}

const MUSHAF_THEME_PREVIEWS: MushafPreviewPalette[] = [
  {
    id: 'system',
    bg: 'linear-gradient(135deg, #FAF6EE 0%, #FAF6EE 50%, #121816 50%, #121816 100%)',
    frameBg: '#FFFDF8',
    border: '#D5C7AD',
    bannerBg: 'rgba(13, 107, 82, 0.12)',
    text: '#1C1915',
    ornament: '#9E772B',
  },
  {
    id: 'cream',
    bg: '#FAF6EE',
    frameBg: '#FFFDF8',
    border: '#D5C7AD',
    bannerBg: 'rgba(158, 119, 43, 0.14)',
    text: '#1C1915',
    ornament: '#9E772B',
  },
  {
    id: 'emerald',
    bg: '#082019',
    frameBg: '#10352A',
    border: '#2B6854',
    bannerBg: 'rgba(218, 180, 99, 0.18)',
    text: '#F2FBF7',
    ornament: '#DAB463',
  },
  {
    id: 'dark',
    bg: '#121816',
    frameBg: '#1E2724',
    border: '#384A43',
    bannerBg: 'rgba(212, 175, 95, 0.15)',
    text: '#EFECE4',
    ornament: '#D4AF5F',
  },
  {
    id: 'amoled',
    bg: '#000000',
    frameBg: '#090C0B',
    border: '#2F3D37',
    bannerBg: 'rgba(219, 184, 107, 0.15)',
    text: '#F5F2EB',
    ornament: '#DBB86B',
  },
];

export const QuranDisplaySheet: React.FC<QuranDisplaySheetProps> = ({
  isOpen,
  onClose,
  onOpenGlobalSettings,
}) => {
  const {
    settings,
    t,
    formatNum,
    themeMode,
    setThemeMode,
    orientationMode,
    viewportTransform,
    setOrientationMode,
    flipLandscapeRotationDir,
    updateSettings,
  } = useAppSettings();

  if (!isOpen) return null;

  const ds = t.quran.displaySheet;
  const brightness = settings.quranBrightness ?? 100;
  const keepAwake = settings.keepScreenAwake !== false;

  const getCardLabelAndSub = (id: ThemePreference): { label: string; sub: string } => {
    if (id === 'system') {
      return { label: ds.systemThemeLabel, sub: ds.systemThemeSub };
    }
    const info = t.settings.themes[id as AppTheme];
    return { label: info.label, sub: info.sub };
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ds.dialogAria}
      className="absolute inset-0 z-40 flex flex-col justify-end bg-black/50 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex max-h-[88%] flex-col overflow-hidden rounded-t-3xl border-t shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderColor: 'var(--border-strong)',
        }}
      >
        {/* Top Handle + Sheet Title */}
        <div
          className="shrink-0 border-b px-4 pt-2.5 pb-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div
            className="mx-auto mb-2.5 h-1.5 w-10 rounded-full"
            style={{ backgroundColor: 'var(--border-strong)' }}
          />
          <div className="flex items-center justify-between gap-2">
            <h2 className="truncate text-base font-bold" style={{ color: 'var(--text-primary)' }}>
              {ds.title}
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={ds.closeAria}
              className="smooth-press flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl"
              style={{ color: 'var(--text-secondary)' }}
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Customization Controls */}
        <div className="app-scroll flex-1 space-y-4 p-4">
          {/* 1. Visual Mushaf Paper & Theme Cards (100% Free, Device System Default First) */}
          <section>
            <h3 className="mb-2.5 text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
              {ds.appearanceSection}
            </h3>

            <div className="flex gap-2.5 overflow-x-auto pb-1.5">
              {MUSHAF_THEME_PREVIEWS.map((card) => {
                const isSelected = themeMode === card.id;
                const { label, sub } = getCardLabelAndSub(card.id);

                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => setThemeMode(card.id)}
                    aria-pressed={isSelected}
                    className="smooth-press flex w-[118px] shrink-0 flex-col justify-between rounded-2xl border p-2 text-center transition-colors"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: isSelected ? 'var(--accent)' : 'var(--border-subtle)',
                    }}
                  >
                    {/* Miniature Mushaf Page Preview */}
                    <div
                      className="flex h-[116px] w-full items-center justify-center rounded-xl p-2"
                      style={{ background: card.bg }}
                    >
                      <div
                        dir="rtl"
                        className="flex h-full w-full flex-col justify-between rounded-lg border px-1.5 py-1.5"
                        style={{
                          backgroundColor: card.frameBg,
                          borderColor: card.border,
                        }}
                      >
                        <div
                          className="rounded px-1 py-0.5 font-quran text-[9.5px]"
                          style={{
                            backgroundColor: card.bannerBg,
                            color: card.text,
                          }}
                        >
                          سُورَةُ ٱلْفَاتِحَةِ
                        </div>
                        <p
                          className="font-quran text-[8.5px] leading-[1.65]"
                          style={{ color: card.text }}
                        >
                          بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ{' '}
                          <span style={{ color: card.ornament }}>﴿1﴾</span> ٱلْحَمْدُ لِلَّهِ رَبِّ
                          ٱلْعَٰلَمِينَ <span style={{ color: card.ornament }}>﴿2﴾</span>
                        </p>
                        <div
                          className="text-[7.5px] font-semibold"
                          style={{ color: card.ornament }}
                        >
                          1
                        </div>
                      </div>
                    </div>

                    <div className="mt-2">
                      <div
                        className="truncate text-[11.5px] font-bold"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {label}
                      </div>
                      <div
                        className="truncate text-[9.5px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {sub}
                      </div>
                    </div>

                    <span
                      className="mt-2 flex min-h-[30px] w-full items-center justify-center gap-1 rounded-lg px-2 text-[10.5px] font-bold"
                      style={{
                        backgroundColor: isSelected ? 'var(--accent)' : 'var(--bg-subtle)',
                        color: isSelected ? 'var(--accent-text)' : 'var(--text-secondary)',
                      }}
                    >
                      {isSelected && <Check className="h-3 w-3 shrink-0" />}
                      <span className="truncate">
                        {isSelected ? ds.inUseBadge : ds.useThemeBtn}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 2. Orientation Mode (Auto from Device | Portrait | Landscape + 1-Tap Flip) */}
          <section
            className="rounded-2xl border p-3.5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <h3 className="mb-2.5 text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
              {ds.orientationSection}
            </h3>

            <button
              type="button"
              onClick={() => setOrientationMode('auto')}
              aria-pressed={orientationMode === 'auto'}
              className="smooth-press flex min-h-[44px] w-full items-center justify-between rounded-xl border px-3 py-2 text-start"
              style={{
                backgroundColor: orientationMode === 'auto' ? 'var(--accent)' : 'var(--bg-subtle)',
                borderColor: orientationMode === 'auto' ? 'var(--accent)' : 'var(--border-subtle)',
                color: orientationMode === 'auto' ? 'var(--accent-text)' : 'var(--text-primary)',
              }}
            >
              <span className="flex items-center gap-2 text-xs font-bold">
                <RotateCw className="h-4 w-4 shrink-0" />
                <span>{t.settings.orientAuto}</span>
              </span>
              <span className="text-[10.5px] opacity-85">{t.settings.orientAutoSub}</span>
            </button>

            <div className="mt-2 grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'portrait', label: ds.orientPortrait, Icon: Smartphone },
                  { id: 'landscape', label: ds.orientLandscape, Icon: MonitorSmartphone },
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
                    className="smooth-press flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 text-xs font-bold"
                    style={{
                      backgroundColor: active ? 'var(--accent)' : 'var(--bg-subtle)',
                      borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                      color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                    }}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="whitespace-nowrap">{label}</span>
                  </button>
                );
              })}
            </div>

            {viewportTransform.cssRotated && (
              <button
                type="button"
                onClick={flipLandscapeRotationDir}
                aria-label={t.settings.flipRotationAria}
                className="smooth-press mt-2 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border px-3 text-xs font-bold"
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

          {/* 3. Reading Flow (Page Flip vs Continuous Ayah List) */}
          <section
            className="rounded-2xl border p-3.5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <h3 className="mb-2.5 text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
              {ds.readingFlowSection}
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => updateSettings({ quranViewMode: 'page' })}
                aria-pressed={settings.quranViewMode === 'page'}
                className="smooth-press flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 text-xs font-bold"
                style={{
                  backgroundColor:
                    settings.quranViewMode === 'page' ? 'var(--accent)' : 'var(--bg-subtle)',
                  borderColor:
                    settings.quranViewMode === 'page' ? 'var(--accent)' : 'var(--border-subtle)',
                  color:
                    settings.quranViewMode === 'page'
                      ? 'var(--accent-text)'
                      : 'var(--text-primary)',
                }}
              >
                <BookOpen className="h-4 w-4 shrink-0" />
                <span className="truncate">{ds.pageFlowLabel}</span>
              </button>

              <button
                type="button"
                onClick={() => updateSettings({ quranViewMode: 'list' })}
                aria-pressed={settings.quranViewMode === 'list'}
                className="smooth-press flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 text-xs font-bold"
                style={{
                  backgroundColor:
                    settings.quranViewMode === 'list' ? 'var(--accent)' : 'var(--bg-subtle)',
                  borderColor:
                    settings.quranViewMode === 'list' ? 'var(--accent)' : 'var(--border-subtle)',
                  color:
                    settings.quranViewMode === 'list'
                      ? 'var(--accent-text)'
                      : 'var(--text-primary)',
                }}
              >
                <AlignJustify className="h-4 w-4 shrink-0" />
                <span className="truncate">{ds.listFlowLabel}</span>
              </button>
            </div>
          </section>

          {/* 4. Font Size & Eye-Comfort Brightness Sliders */}
          <section
            className="space-y-3.5 rounded-2xl border p-3.5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <h3 className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
              {ds.fontAndComfortSection}
            </h3>

            {/* Font Size Control */}
            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {ds.fontSizeLabel}
                </span>
                <span className="tabular-nums font-bold" style={{ color: 'var(--accent)' }}>
                  {formatNum(settings.quranFontSize)}
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({ quranFontSize: Math.max(20, settings.quranFontSize - 2) })
                  }
                  aria-label={t.quran.decreaseFontAria}
                  className="smooth-press flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  <Minus className="h-4 w-4" />
                </button>
                <input
                  type="range"
                  min={20}
                  max={42}
                  step={1}
                  value={settings.quranFontSize}
                  aria-label={ds.fontSizeLabel}
                  onChange={(e) => updateSettings({ quranFontSize: Number(e.target.value) })}
                  className="h-2 flex-1 cursor-pointer accent-[var(--accent)]"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateSettings({ quranFontSize: Math.min(42, settings.quranFontSize + 2) })
                  }
                  aria-label={t.quran.increaseFontAria}
                  className="smooth-press flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border"
                  style={{
                    backgroundColor: 'var(--bg-subtle)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Reading Comfort Brightness Slider */}
            <div className="border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {ds.brightnessLabel}
                </span>
                <span className="tabular-nums font-bold" style={{ color: 'var(--accent)' }}>
                  {formatNum(brightness)}%
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Sun className="h-4 w-4 shrink-0 opacity-50" />
                <input
                  type="range"
                  min={55}
                  max={100}
                  step={5}
                  value={brightness}
                  aria-label={ds.brightnessLabel}
                  onChange={(e) => updateSettings({ quranBrightness: Number(e.target.value) })}
                  className="h-2 flex-1 cursor-pointer accent-[var(--accent)]"
                />
                <Sun className="h-4 w-4 shrink-0" style={{ color: 'var(--gold-ornament)' }} />
              </div>
            </div>
          </section>

          {/* 5. Reciter Picker & Keep Screen Awake */}
          <section
            className="space-y-3 rounded-2xl border p-3.5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div>
              <label
                htmlFor="quran-display-reciter"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-bold"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Volume2 className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                <span>{ds.reciterSection}</span>
              </label>
              <select
                id="quran-display-reciter"
                value={settings.reciterId}
                onChange={(e) => updateSettings({ reciterId: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border px-3 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                {VERIFIED_RECITERS.map((r) => {
                  const locReciter = t.quran.audio.reciters[r.id];
                  return (
                    <option key={r.id} value={r.id}>
                      {locReciter ? `${locReciter.name} — ${locReciter.style}` : r.name}
                    </option>
                  );
                })}
              </select>
            </div>

            <label
              className="flex min-h-[44px] cursor-pointer items-center justify-between gap-3 border-t pt-3"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="min-w-0">
                <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  {ds.keepAwakeLabel}
                </div>
                <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {ds.keepAwakeSub}
                </div>
              </div>
              <input
                type="checkbox"
                checked={keepAwake}
                onChange={(e) => updateSettings({ keepScreenAwake: e.target.checked })}
                className="h-4 w-4 shrink-0 accent-[var(--accent)]"
              />
            </label>
          </section>

          {/* 6. Link to Full Settings & Backup */}
          {onOpenGlobalSettings && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenGlobalSettings();
              }}
              className="smooth-press flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl border px-4 text-xs font-bold"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <Settings2 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
              <span className="truncate">{ds.moreSettingsBtn}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
