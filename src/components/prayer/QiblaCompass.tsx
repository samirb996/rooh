import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Compass, ExternalLink, LocateFixed, MapPin, RotateCcw, Sun } from 'lucide-react';
import { useAppSettings } from '../../hooks/useAppSettings';
import type { TranslationDictionary } from '../../i18n';
import {
  computeDistanceToKaabaKm,
  computeSolarPosition,
  extractCompassHeading,
  headingFromQuaternion,
  isInsideSacredMosque,
  normalizeDegrees,
  shortestSignedAngleDiff,
  stepUnwrappedAngle,
} from '../../lib/qiblaEngine';

interface QiblaCompassProps {
  qiblaDegreesFromNorth: number;
  cityName: string;
  latitude: number;
  longitude: number;
  isDefaultMakkahPreset?: boolean;
  gpsStatusMessage?: string | null;
  now?: Date;
  onDetectGps?: () => void;
  onOpenCityModal?: () => void;
}

interface IOSDeviceOrientationEvent extends DeviceOrientationEvent {
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
}

interface DeviceOrientationEventStatic {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

interface AbsoluteOrientationSensorLike extends EventTarget {
  readonly quaternion: readonly number[] | null;
  start: () => void;
  stop: () => void;
}

type SensorStatusKey =
  | 'iframeBlocked'
  | 'noMagnetometer'
  | 'unsupportedBrowser'
  | 'iosPermissionDenied'
  | 'iosPermissionError';

function getCardinalDirection(
  deg: number,
  cardinals: TranslationDictionary['prayer']['qibla']['cardinals']
): string {
  const dirs = [
    cardinals.N,
    cardinals.NE,
    cardinals.E,
    cardinals.SE,
    cardinals.S,
    cardinals.SW,
    cardinals.W,
    cardinals.NW,
  ];
  const idx = Math.round(normalizeDegrees(deg) / 45) % 8;
  return dirs[idx] ?? cardinals.N;
}

function readScreenOrientationAngle(): number {
  if (typeof window === 'undefined') return 0;
  const angle = window.screen?.orientation?.angle;
  if (typeof angle === 'number' && Number.isFinite(angle)) {
    return angle;
  }
  return 0;
}

function requiresExplicitIOSPermission(): boolean {
  if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return false;
  const DOStatic = window.DeviceOrientationEvent as unknown as DeviceOrientationEventStatic;
  return typeof DOStatic.requestPermission === 'function';
}

function detectEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

const COMPASS_TICKS = Array.from({ length: 24 }, (_, i) => i * 15);

export const QiblaCompass: React.FC<QiblaCompassProps> = ({
  qiblaDegreesFromNorth,
  cityName,
  latitude,
  longitude,
  isDefaultMakkahPreset = false,
  gpsStatusMessage = null,
  now,
  onDetectGps,
  onOpenCityModal,
}) => {
  const { settings, t, formatNum } = useAppSettings();

  const needsIOSGesture = useMemo(() => requiresExplicitIOSPermission(), []);
  const isEmbeddedIframe = useMemo(() => detectEmbeddedIframe(), []);

  // Auto-subscribe on mount (Android/Chromium stream immediately; iOS awaits user tap if not yet granted)
  const [sensorActive, setSensorActive] = useState<boolean>(true);

  const [liveHeading, setLiveHeading] = useState<number | null>(null);
  const [manualHeading, setManualHeading] = useState<number>(0);
  const [unwrappedDialDeg, setUnwrappedDialDeg] = useState<number>(0);
  const [accuracyDeg, setAccuracyDeg] = useState<number | null>(null);
  const [sensorStatusKey, setSensorStatusKey] = useState<SensorStatusKey | null>(null);
  const [isDraggingDial, setIsDraggingDial] = useState<boolean>(false);

  const hasAbsoluteReadingRef = useRef<boolean>(false);
  const receivedLiveReadingRef = useRef<boolean>(false);
  const wasAlignedRef = useRef<boolean>(false);
  const dialRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ startPointerAngle: number; startHeading: number } | null>(null);

  const distanceKm = useMemo(
    () => computeDistanceToKaabaKm(latitude, longitude),
    [latitude, longitude]
  );
  const insideHaram = useMemo(
    () => isInsideSacredMosque(latitude, longitude),
    [latitude, longitude]
  );

  const effectiveQiblaDeg = insideHaram ? 0 : qiblaDegreesFromNorth;

  const solar = useMemo(
    () => computeSolarPosition(now ?? new Date(), latitude, longitude),
    [now, latitude, longitude]
  );

  const applyLiveHeading = useCallback(
    (headingDeg: number, isAbsolute: boolean, acc: number | null) => {
      if (hasAbsoluteReadingRef.current && !isAbsolute) {
        return;
      }
      if (isAbsolute) {
        hasAbsoluteReadingRef.current = true;
      }
      receivedLiveReadingRef.current = true;
      setLiveHeading(headingDeg);
      if (acc !== null) {
        setAccuracyDeg(acc);
      }
      setSensorStatusKey(null);
    },
    []
  );

  useEffect(() => {
    if (!sensorActive || typeof window === 'undefined') return;

    receivedLiveReadingRef.current = false;
    hasAbsoluteReadingRef.current = false;

    const onDeviceOrientation = (event: Event) => {
      const e = event as IOSDeviceOrientationEvent;
      const isAbsEvent = e.type === 'deviceorientationabsolute' || Boolean(e.absolute);
      const reading = extractCompassHeading({
        alpha: e.alpha,
        beta: e.beta,
        gamma: e.gamma,
        absolute: isAbsEvent,
        webkitCompassHeading: e.webkitCompassHeading,
        webkitCompassAccuracy: e.webkitCompassAccuracy,
        screenOrientationAngle: readScreenOrientationAngle(),
      });
      if (reading) {
        applyLiveHeading(reading.headingDeg, reading.isAbsolute, reading.accuracyDeg);
      }
    };

    // Listen to BOTH absolute and standard orientation events without useCapture=true
    // (orientation events target `window` directly; useCapture=true skips AT_TARGET on Window in Blink!)
    window.addEventListener('deviceorientationabsolute', onDeviceOrientation);
    window.addEventListener('deviceorientation', onDeviceOrientation);

    // Also attach W3C Generic Sensor API AbsoluteOrientationSensor when available in Chromium
    let absSensor: AbsoluteOrientationSensorLike | null = null;
    let sensorBlockedByPolicy = false;

    const AbsSensorCtor = (
      window as unknown as {
        AbsoluteOrientationSensor?: new (opts?: {
          frequency?: number;
          referenceFrame?: 'device' | 'screen';
        }) => AbsoluteOrientationSensorLike;
      }
    ).AbsoluteOrientationSensor;

    if (typeof AbsSensorCtor === 'function') {
      try {
        absSensor = new AbsSensorCtor({ frequency: 30, referenceFrame: 'device' });
        absSensor.addEventListener('reading', () => {
          if (absSensor?.quaternion) {
            const qHeading = headingFromQuaternion(
              absSensor.quaternion,
              readScreenOrientationAngle()
            );
            if (qHeading !== null) {
              applyLiveHeading(qHeading, true, null);
            }
          }
        });
        absSensor.addEventListener('error', (errEvt: Event) => {
          const errName = (errEvt as unknown as { error?: { name?: string } }).error?.name ?? '';
          if (errName === 'NotAllowedError' || errName === 'SecurityError') {
            sensorBlockedByPolicy = true;
            if (!receivedLiveReadingRef.current) {
              setSensorStatusKey(isEmbeddedIframe ? 'iframeBlocked' : 'noMagnetometer');
            }
          }
        });
        absSensor.start();
      } catch (err) {
        const errName = (err as { name?: string })?.name ?? '';
        if (errName === 'SecurityError' || errName === 'NotAllowedError') {
          sensorBlockedByPolicy = true;
        }
      }
    }

    const timeout = window.setTimeout(() => {
      if (!receivedLiveReadingRef.current) {
        if (needsIOSGesture) {
          // On iOS Safari, wait quietly until user taps Enable Live Compass (gesture required)
          return;
        }
        if (isEmbeddedIframe || sensorBlockedByPolicy) {
          setSensorStatusKey('iframeBlocked');
        } else if (!('DeviceOrientationEvent' in window) && !AbsSensorCtor) {
          setSensorStatusKey('unsupportedBrowser');
        } else {
          setSensorStatusKey('noMagnetometer');
        }
      }
    }, 1700);

    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener('deviceorientationabsolute', onDeviceOrientation);
      window.removeEventListener('deviceorientation', onDeviceOrientation);
      try {
        absSensor?.stop();
      } catch {
        // Ignore sensor stop errors
      }
    };
  }, [sensorActive, applyLiveHeading, isEmbeddedIframe, needsIOSGesture]);

  const activeHeading = liveHeading !== null && sensorActive ? liveHeading : manualHeading;
  const isUsingLiveSensor = liveHeading !== null && sensorActive;

  // Smoothly unwrap target dial angle (-activeHeading) so 359° -> 1° never spins 358° backwards
  useEffect(() => {
    const targetNorm = normalizeDegrees(-activeHeading);
    setUnwrappedDialDeg((prev) => stepUnwrappedAngle(prev, targetNorm));
  }, [activeHeading]);

  const signedTurnDiff = shortestSignedAngleDiff(activeHeading, effectiveQiblaDeg);
  const absDiff = Math.abs(signedTurnDiff);
  const isAligned = !insideHaram && absDiff <= 5;

  // Trigger a single subtle haptic confirmation when entering alignment
  useEffect(() => {
    if (isAligned && !wasAlignedRef.current) {
      wasAlignedRef.current = true;
      if (settings.hapticEnabled && typeof navigator !== 'undefined' && navigator.vibrate) {
        try {
          navigator.vibrate(25);
        } catch {
          // Ignore vibrate errors
        }
      }
    } else if (!isAligned && absDiff > 8) {
      wasAlignedRef.current = false;
    }
  }, [isAligned, absDiff, settings.hapticEnabled]);

  const handleToggleLiveCompass = async () => {
    if (isUsingLiveSensor) {
      setSensorActive(false);
      setLiveHeading(null);
      setSensorStatusKey(null);
      return;
    }

    if (typeof window === 'undefined') return;

    if (needsIOSGesture) {
      const DOStatic = window.DeviceOrientationEvent as unknown as DeviceOrientationEventStatic;
      if (typeof DOStatic.requestPermission === 'function') {
        try {
          const permission = await DOStatic.requestPermission();
          if (permission === 'denied') {
            setSensorStatusKey('iosPermissionDenied');
            return;
          }
        } catch {
          // On iOS without gesture or non-iOS engines throwing NotSupportedError, still attempt listener fallback
          setSensorStatusKey('iosPermissionError');
        }
      }
    }

    // Force fresh re-subscribe when user taps retry/enable
    setSensorStatusKey(null);
    setSensorActive(false);
    window.setTimeout(() => {
      setSensorActive(true);
    }, 20);
  };

  // Interactive Pointer Drag Rotation on Compass Ring (works with touch & mouse)
  const computePointerAngleFromCenter = (clientX: number, clientY: number): number | null => {
    const el = dialRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
  };

  const handleDialPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isUsingLiveSensor) return;
    const angle = computePointerAngleFromCenter(e.clientX, e.clientY);
    if (angle === null) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragStateRef.current = {
      startPointerAngle: angle,
      startHeading: manualHeading,
    };
    setIsDraggingDial(true);
  };

  const handleDialPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current || isUsingLiveSensor) return;
    const angle = computePointerAngleFromCenter(e.clientX, e.clientY);
    if (angle === null) return;
    const pointerDelta = shortestSignedAngleDiff(dragStateRef.current.startPointerAngle, angle);
    // Dragging dial clockwise (+pointerDelta) corresponds to decreasing heading (-pointerDelta)
    const nextHeading =
      Math.round(normalizeDegrees(dragStateRef.current.startHeading - pointerDelta) * 10) / 10;
    setManualHeading(nextHeading);
  };

  const handleDialPointerUp = () => {
    dragStateRef.current = null;
    setIsDraggingDial(false);
  };

  const stepManualHeading = (delta: number) => {
    setManualHeading((prev) => Math.round(normalizeDegrees(prev + delta) * 10) / 10);
  };

  const formattedDistance =
    distanceKm >= 10
      ? formatNum(Math.round(distanceKm))
      : formatNum(distanceKm.toFixed(1));

  const sensorStatusMessage =
    sensorStatusKey === 'iframeBlocked'
      ? t.prayer.qibla.iframeSensorBlockedHint
      : sensorStatusKey === 'noMagnetometer'
        ? t.prayer.qibla.noMagnetometerStatus
        : sensorStatusKey === 'unsupportedBrowser'
          ? t.prayer.qibla.unsupportedBrowserStatus
          : sensorStatusKey === 'iosPermissionDenied'
            ? t.prayer.qibla.iosPermissionDenied
            : sensorStatusKey === 'iosPermissionError'
              ? t.prayer.qibla.iosPermissionError
              : null;

  const standaloneHref =
    typeof window !== 'undefined' ? window.location.href : '/';

  return (
    <section
      data-testid="qibla-compass-card"
      className="space-y-3 rounded-2xl border p-4"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: isAligned ? 'var(--accent)' : 'var(--border-subtle)',
      }}
    >
      {/* Top Section: Full-width Location Info + Balanced GPS & City Action Row */}
      <div className="space-y-2.5">
        <div>
          <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            {t.prayer.qibla.title(cityName)}
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {t.prayer.qibla.staticBearingLabel}{' '}
            <strong className="tabular-nums" style={{ color: 'var(--accent)' }} dir="ltr">
              {formatNum(effectiveQiblaDeg)}°
            </strong>{' '}
            {t.prayer.qibla.fromTrueNorth(
              getCardinalDirection(effectiveQiblaDeg, t.prayer.qibla.cardinals)
            )}
          </p>
          <p className="tabular-nums mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {t.prayer.qibla.distanceToKaaba(formattedDistance)}
          </p>
        </div>

        {(onDetectGps || onOpenCityModal) && (
          <div className="grid grid-cols-2 gap-2">
            {onDetectGps && (
              <button
                type="button"
                onClick={onDetectGps}
                className="smooth-press flex min-h-[38px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-text)',
                }}
              >
                <LocateFixed className="h-3.5 w-3.5 shrink-0" />
                <span>{t.prayer.qibla.detectGpsBtn}</span>
              </button>
            )}

            {onOpenCityModal && (
              <button
                type="button"
                onClick={onOpenCityModal}
                className="smooth-press flex min-h-[38px] items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <MapPin className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                <span>{t.prayer.qibla.changeCityBtn}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* GPS Status Feedback */}
      {gpsStatusMessage && (
        <p
          role="status"
          className="rounded-xl px-3 py-2 text-xs font-medium"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          {gpsStatusMessage}
        </p>
      )}

      {/* Helpful notice if location is still on default Makkah preset */}
      {isDefaultMakkahPreset && (
        <p
          className="rounded-xl border px-3 py-2 text-xs leading-relaxed"
          style={{
            backgroundColor: 'var(--gold-soft)',
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
          }}
        >
          {insideHaram ? t.prayer.qibla.insideHaramNotice : t.prayer.qibla.defaultCityHint}
        </p>
      )}

      {/* Live Sensor Toggle / Status Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div
          className="tabular-nums rounded-xl px-3 py-1.5 text-xs font-bold"
          style={{
            backgroundColor: isAligned ? 'var(--accent)' : 'var(--bg-subtle)',
            color: isAligned ? 'var(--accent-text)' : 'var(--text-primary)',
          }}
        >
          {insideHaram
            ? t.prayer.qibla.kaabaTitle
            : isAligned
              ? t.prayer.qibla.alignedBadge
              : signedTurnDiff > 0
                ? t.prayer.qibla.turnRightBy(formatNum(Math.round(absDiff)))
                : t.prayer.qibla.turnLeftBy(formatNum(Math.round(absDiff)))}
        </div>

        <button
          type="button"
          onClick={handleToggleLiveCompass}
          className="smooth-press flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-semibold"
          style={{
            backgroundColor: isUsingLiveSensor ? 'var(--accent-soft)' : 'var(--bg-subtle)',
            borderColor: isUsingLiveSensor ? 'var(--accent)' : 'var(--border-strong)',
            color: isUsingLiveSensor ? 'var(--accent)' : 'var(--text-primary)',
          }}
        >
          <Compass className="h-3.5 w-3.5 shrink-0" />
          <span>
            {isUsingLiveSensor
              ? t.prayer.qibla.stopSensorBtn
              : t.prayer.qibla.enableLiveCompassBtn}
          </span>
        </button>
      </div>

      {/* Visual Compass Bezel & Interactive Dial */}
      <div className="my-2 flex flex-col items-center">
        {/* Top Fixed Phone-Direction Pointer (12 o'clock reference) */}
        <div
          aria-hidden="true"
          className="mb-1 flex flex-col items-center"
          style={{ color: isAligned ? 'var(--accent)' : 'var(--gold-ornament)' }}
        >
          <svg width="16" height="10" viewBox="0 0 16 10" fill="currentColor">
            <path d="M8 0L15 10H1L8 0Z" />
          </svg>
        </div>

        <div
          ref={dialRef}
          dir="ltr"
          data-testid="qibla-compass-dial"
          data-heading={activeHeading}
          data-qibla={effectiveQiblaDeg}
          onPointerDown={handleDialPointerDown}
          onPointerMove={handleDialPointerMove}
          onPointerUp={handleDialPointerUp}
          onPointerCancel={handleDialPointerUp}
          className={`relative flex h-56 w-56 items-center justify-center rounded-full border-2 select-none ${
            isUsingLiveSensor ? '' : 'cursor-grab active:cursor-grabbing'
          }`}
          style={{
            touchAction: isUsingLiveSensor ? 'pan-y' : 'none',
            backgroundColor: 'var(--bg-canvas)',
            borderColor: isAligned ? 'var(--accent)' : 'var(--border-strong)',
            boxShadow: isAligned ? '0 0 0 4px var(--accent-soft)' : 'none',
          }}
        >
          {/* Rotating Geographic North Dial */}
          <div
            className={`absolute inset-1.5 rounded-full ${
              isDraggingDial ? '' : 'transition-transform duration-150 ease-out'
            }`}
            style={{ transform: `rotate(${unwrappedDialDeg}deg)` }}
          >
            {/* Degree Tick Ring */}
            <svg
              viewBox="0 0 200 200"
              className="pointer-events-none absolute inset-0 h-full w-full"
              aria-hidden="true"
            >
              {COMPASS_TICKS.map((deg) => {
                const isCardinal = deg % 90 === 0;
                const isMajor = deg % 30 === 0;
                const y1 = 4;
                const y2 = isCardinal ? 13 : isMajor ? 10 : 7;
                return (
                  <line
                    key={deg}
                    x1="100"
                    y1={y1}
                    x2="100"
                    y2={y2}
                    stroke={isCardinal ? 'var(--gold-ornament)' : 'var(--border-strong)'}
                    strokeWidth={isCardinal ? '2.2' : isMajor ? '1.4' : '1'}
                    transform={`rotate(${deg} 100 100)`}
                  />
                );
              })}
            </svg>

            {/* Cardinal Labels (N / E / S / W) */}
            <span
              className="absolute top-3.5 left-1/2 -translate-x-1/2 text-xs font-extrabold"
              style={{ color: 'var(--danger)' }}
            >
              {t.prayer.qibla.compassLetters.N}
            </span>
            <span
              className="absolute bottom-3.5 left-1/2 -translate-x-1/2 text-xs font-semibold"
              style={{ color: 'var(--text-muted)' }}
            >
              {t.prayer.qibla.compassLetters.S}
            </span>
            <span
              className="absolute top-1/2 right-4 -translate-y-1/2 text-xs font-semibold"
              style={{ color: 'var(--text-muted)' }}
            >
              {t.prayer.qibla.compassLetters.E}
            </span>
            <span
              className="absolute top-1/2 left-4 -translate-y-1/2 text-xs font-semibold"
              style={{ color: 'var(--text-muted)' }}
            >
              {t.prayer.qibla.compassLetters.W}
            </span>

            {/* Live Astronomical Sun Marker on Perimeter (Daytime Verification) */}
            {solar.isDaylight && (
              <div
                className="pointer-events-none absolute inset-0 flex items-start justify-center"
                style={{ transform: `rotate(${solar.azimuthDeg}deg)` }}
              >
                <div
                  className="mt-1 flex h-5 w-5 items-center justify-center rounded-full border text-[10px]"
                  style={{
                    backgroundColor: 'var(--gold-soft)',
                    borderColor: 'var(--gold-ornament)',
                    color: 'var(--gold-ornament)',
                  }}
                >
                  ☀
                </div>
              </div>
            )}

            {/* Qibla Pointer Vector & Sacred Kaaba Emblem */}
            <div
              className="pointer-events-none absolute inset-0 flex items-start justify-center"
              style={{ transform: `rotate(${effectiveQiblaDeg}deg)` }}
            >
              <div className="mt-8 flex flex-col items-center">
                {/* Stylized Kaaba with Golden Kiswah Band */}
                <div
                  className="relative flex h-6 w-6 items-center justify-center rounded-[5px] border-2 shadow-sm"
                  style={{
                    backgroundColor: '#111615',
                    borderColor: 'var(--gold-ornament)',
                  }}
                  title={t.prayer.qibla.kaabaTitle}
                >
                  <span
                    className="block h-[3px] w-full"
                    style={{ backgroundColor: 'var(--gold-ornament)' }}
                  />
                </div>
                {/* Pointer Arrowhead & Shaft */}
                <div
                  className="h-11 w-1.5 rounded-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              </div>
            </div>
          </div>

          {/* Center Pivot */}
          <div
            className="pointer-events-none z-10 h-4 w-4 rounded-full border-2"
            style={{
              backgroundColor: 'var(--accent)',
              borderColor: 'var(--bg-surface)',
            }}
          />
        </div>

        {/* Heading Readout & Manual Fine-Tune Controls (when sensor is inactive or blocked) */}
        <p className="tabular-nums mt-2 text-center text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
          {t.prayer.qibla.currentHeading(formatNum(activeHeading))}
          {isAligned ? t.prayer.qibla.alignedNow : ''}
          {isUsingLiveSensor && accuracyDeg !== null && accuracyDeg > 25
            ? t.prayer.qibla.lowAccuracyHint(formatNum(accuracyDeg))
            : ''}
        </p>

        {solar.isDaylight && (
          <p
            className="mt-1 flex items-center justify-center gap-1 text-center text-[11px]"
            style={{ color: 'var(--gold-ornament)' }}
          >
            <Sun className="h-3.5 w-3.5 shrink-0" />
            <span>
              {t.prayer.qibla.sunBearingLabel(
                formatNum(solar.azimuthDeg),
                getCardinalDirection(solar.azimuthDeg, t.prayer.qibla.cardinals)
              )}
            </span>
          </p>
        )}

        {!isUsingLiveSensor && (
          <div className="mt-2.5 flex flex-col items-center gap-2">
            <div className="flex items-center gap-2" dir="ltr">
              <button
                type="button"
                onClick={() => stepManualHeading(-10)}
                aria-label="-10°"
                className="smooth-press tabular-nums flex min-h-[36px] items-center justify-center rounded-xl border px-3 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                -10°
              </button>

              <button
                type="button"
                onClick={() => setManualHeading(0)}
                disabled={manualHeading === 0}
                className="smooth-press flex min-h-[36px] items-center gap-1 rounded-xl border px-3 text-xs font-semibold disabled:opacity-45"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                <span>{t.prayer.qibla.resetNorthBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => stepManualHeading(10)}
                aria-label="+10°"
                className="smooth-press tabular-nums flex min-h-[36px] items-center justify-center rounded-xl border px-3 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                +10°
              </button>
            </div>

            <p className="text-center text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {t.prayer.qibla.manualRotateHint}
            </p>
          </div>
        )}

        {/* Sensor / Embedded Preview Notice + Direct Standalone Browser Link */}
        {sensorStatusMessage && (
          <div
            className="mt-2.5 w-full rounded-xl border p-3 text-center"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {sensorStatusMessage}
            </p>
            {sensorStatusKey === 'iframeBlocked' && (
              <a
                href={standaloneHref}
                target="_blank"
                rel="noopener noreferrer"
                className="smooth-press mt-2 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--accent)',
                  color: 'var(--accent)',
                }}
              >
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                <span>{t.prayer.qibla.openStandaloneForSensorBtn}</span>
              </a>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
