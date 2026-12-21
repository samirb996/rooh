import React from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Compass,
  Disc,
  Headphones,
  HeartHandshake,
  Home,
  Smartphone,
} from 'lucide-react';
import type { MainTab } from '../../types/domain';
import { useAppSettings } from '../../hooks/useAppSettings';

interface AppShellProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  hideNavigation?: boolean;
  children: React.ReactNode;
}

interface NavItemConfig {
  id: MainTab;
  Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
}

const NAV_ITEMS: NavItemConfig[] = [
  { id: 'home', Icon: Home },
  { id: 'quran', Icon: BookOpen },
  { id: 'listen', Icon: Headphones },
  { id: 'adhkar', Icon: HeartHandshake },
  { id: 'tasbih', Icon: Disc },
  { id: 'prayer', Icon: Compass },
];

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  hideNavigation = false,
  children,
}) => {
  const {
    t,
    isMobileDevice,
    viewportTransform,
    flipLandscapeRotationDir,
    setOrientationMode,
  } = useAppSettings();

  const isLandscape = viewportTransform.layout === 'landscape';
  const { cssRotated, angleDeg, logicalWidth, logicalHeight } = viewportTransform;

  const outerStyle: React.CSSProperties = cssRotated
    ? {
        position: 'fixed',
        top: '50%',
        left: '50%',
        width: `${logicalWidth}px`,
        height: `${logicalHeight}px`,
        transform: `translate(-50%, -50%) rotate(${angleDeg}deg)`,
        transformOrigin: 'center center',
        backgroundColor: 'var(--bg-desktop)',
        zIndex: 10,
      }
    : {
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100%',
        backgroundColor: 'var(--bg-desktop)',
      };

  return (
    <div
      data-device-class={isMobileDevice ? 'mobile' : 'desktop'}
      data-layout-orientation={isLandscape ? 'landscape' : 'portrait'}
      data-css-rotated={cssRotated ? String(angleDeg) : '0'}
      className="overflow-hidden select-none"
      style={outerStyle}
    >
      {/* Unified Responsive Frame — Never Unmounts Children on Portrait/Landscape Toggle */}
      <div
        className={`mx-auto flex h-full w-full overflow-hidden ${
          isLandscape
            ? 'max-w-5xl flex-row lg:border-x'
            : 'max-w-[430px] flex-col sm:border-x'
        }`}
        style={{
          backgroundColor: 'var(--bg-canvas)',
          borderColor: 'var(--border-subtle)',
          boxShadow: '0 0 48px rgba(0, 0, 0, 0.12)',
        }}
      >
        {/* Stable Inner Viewport (Preserves Quran Reader, Audio, and Scroll State Across Rotation) */}
        <div className="@container order-2 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {!cssRotated && (
            <div
              className="pt-safe shrink-0"
              style={{
                backgroundColor: hideNavigation ? 'var(--bg-elevated)' : 'var(--bg-surface)',
              }}
            />
          )}
          <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
            {children}
          </main>
        </div>

        {/* Adaptive Navigation: Vertical Side Rail in Landscape (order-1), Bottom Bar in Portrait (order-3) */}
        {!hideNavigation &&
          (isLandscape ? (
            <nav
              aria-label={t.nav.mainNavAria}
              className="order-1 flex h-full w-[72px] shrink-0 flex-col justify-between border-e px-1 py-1.5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div
                role="tablist"
                aria-orientation="vertical"
                className="flex flex-1 flex-col items-center justify-center gap-1"
              >
                {NAV_ITEMS.map(({ id, Icon }) => {
                  const isActive = activeTab === id;
                  const label = t.nav.tabs[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={label}
                      onClick={() => onSelectTab(id)}
                      className="smooth-press flex min-h-[44px] w-full flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-0.5"
                      style={{
                        color: isActive ? 'var(--accent)' : 'var(--text-muted)',
                      }}
                    >
                      <span
                        className="flex h-6 w-10 items-center justify-center rounded-full transition-colors"
                        style={{
                          backgroundColor: isActive ? 'var(--accent-soft)' : 'transparent',
                        }}
                      >
                        <Icon className="h-[17px] w-[17px]" strokeWidth={isActive ? 2.35 : 1.85} />
                      </span>
                      <span
                        className={`max-w-full truncate whitespace-nowrap text-[9.5px] leading-tight ${
                          isActive ? 'font-semibold' : 'font-medium'
                        }`}
                      >
                        {label}
                      </span>
                    </button>
                  );
                })}
              </div>

              {cssRotated && (
                <div
                  className="flex shrink-0 items-center justify-center gap-1 border-t pt-1.5"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <button
                    type="button"
                    onClick={() => flipLandscapeRotationDir()}
                    aria-label={t.settings.flipRotationAria}
                    title={t.settings.flipRotationAria}
                    className="smooth-press flex h-8 w-8 items-center justify-center rounded-lg border"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <ArrowLeftRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrientationMode('auto')}
                    aria-label={t.settings.exitForcedLandscapeAria}
                    title={t.settings.exitForcedLandscapeAria}
                    className="smooth-press flex h-8 w-8 items-center justify-center rounded-lg border"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      borderColor: 'var(--accent)',
                      color: 'var(--accent)',
                    }}
                  >
                    <Smartphone className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </nav>
          ) : (
            <nav
              aria-label={t.nav.mainNavAria}
              className={`order-3 ${cssRotated ? '' : 'pb-safe'} shrink-0 border-t`}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div role="tablist" className="grid h-[60px] grid-cols-6 items-center px-1">
                {NAV_ITEMS.map(({ id, Icon }) => {
                  const isActive = activeTab === id;
                  const label = t.nav.tabs[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      aria-label={label}
                      onClick={() => onSelectTab(id)}
                      className="smooth-press flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1"
                      style={{
                        color: isActive ? 'var(--accent)' : 'var(--text-muted)',
                      }}
                    >
                      <span
                        className="flex h-7 w-11 items-center justify-center rounded-full transition-colors"
                        style={{
                          backgroundColor: isActive ? 'var(--accent-soft)' : 'transparent',
                        }}
                      >
                        <Icon className="h-[19px] w-[19px]" strokeWidth={isActive ? 2.35 : 1.85} />
                      </span>
                      <span
                        className={`max-w-full truncate whitespace-nowrap text-[10.5px] leading-tight ${
                          isActive ? 'font-semibold' : 'font-medium'
                        }`}
                      >
                        {label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </nav>
          ))}
      </div>
    </div>
  );
};
