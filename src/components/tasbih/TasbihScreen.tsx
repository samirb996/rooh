import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Smartphone,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { TasbihBeadStyle, TasbihDailyRecord, TasbihPhrase } from '../../types/domain';
import { useAppSettings } from '../../hooks/useAppSettings';
import {
  deleteTasbihPhrase,
  loadTasbihDaily,
  loadTasbihPhrases,
  PRESET_TASBIH_PHRASES,
  saveTasbihDaily,
  saveTasbihPhrase,
} from '../../db/database';
import { getEffectiveDayKey } from '../../lib/dateUtils';
import { getTodayFajrTime } from '../../lib/prayerEngine';
import { triggerCountFeedback } from '../../lib/feedback';
import {
  advanceBaseSerial,
  computeBeadPositions,
  evaluateBeadRelease,
  INITIAL_BASE_SERIAL,
  projectPointerDeltaToProgress,
  TASBIH_VIEWBOX_HEIGHT,
  TASBIH_VIEWBOX_WIDTH,
  type PullDirection,
} from '../../lib/tasbihPhysics';

const CYCLE_TARGETS = [33, 99, 100, 0] as const;
const TASBIH_SESSION_STORAGE_KEY = 'rooh_tasbih_session_v1';

interface SavedTasbihSession {
  selectedPhraseId: string;
  cycleTarget: number;
  cycleCount: number;
  completedCyclesInSession: number;
  byPhrase?: Record<string, { cycleCount: number; cycleTarget: number; completedCycles: number }>;
}

function loadSavedTasbihSession(): SavedTasbihSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TASBIH_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedTasbihSession>;
    if (!parsed || typeof parsed.selectedPhraseId !== 'string') return null;
    return {
      selectedPhraseId: parsed.selectedPhraseId,
      cycleTarget: typeof parsed.cycleTarget === 'number' ? parsed.cycleTarget : 100,
      cycleCount: typeof parsed.cycleCount === 'number' ? Math.max(0, parsed.cycleCount) : 0,
      completedCyclesInSession:
        typeof parsed.completedCyclesInSession === 'number'
          ? Math.max(0, parsed.completedCyclesInSession)
          : 0,
      byPhrase: parsed.byPhrase && typeof parsed.byPhrase === 'object' ? parsed.byPhrase : {},
    };
  } catch {
    return null;
  }
}

const BEAD_STYLES: Array<{
  id: TasbihBeadStyle;
  highlight: string;
  mid: string;
  deep: string;
  rim: string;
}> = [
  {
    id: 'emerald',
    highlight: '#A7F3D0',
    mid: '#10B981',
    deep: '#064E3B',
    rim: 'rgba(16, 185, 129, 0.35)',
  },
  {
    id: 'pearl',
    highlight: '#FFFFFF',
    mid: '#EFE6D5',
    deep: '#9E8F77',
    rim: 'rgba(180, 162, 134, 0.45)',
  },
  {
    id: 'amber',
    highlight: '#FEF08A',
    mid: '#D97706',
    deep: '#78350F',
    rim: 'rgba(217, 119, 6, 0.38)',
  },
  {
    id: 'onyx',
    highlight: '#CBD5E1',
    mid: '#334155',
    deep: '#0F172A',
    rim: 'rgba(100, 116, 139, 0.4)',
  },
];

export const TasbihScreen: React.FC = () => {
  const { settings, locale, isRtl, t, formatNum, updateSettings, dbRevision } = useAppSettings();

  const initialSession = useMemo(() => loadSavedTasbihSession(), []);

  const [phrases, setPhrases] = useState<TasbihPhrase[]>(PRESET_TASBIH_PHRASES);
  const [selectedPhraseId, setSelectedPhraseId] = useState<string>(
    initialSession?.selectedPhraseId ?? PRESET_TASBIH_PHRASES[0].id
  );
  const [cycleTarget, setCycleTarget] = useState<number>(initialSession?.cycleTarget ?? 100);
  const [cycleCount, setCycleCount] = useState<number>(initialSession?.cycleCount ?? 0);
  const [completedCyclesInSession, setCompletedCyclesInSession] = useState<number>(
    initialSession?.completedCyclesInSession ?? 0
  );
  const [phraseProgressMap, setPhraseProgressMap] = useState<
    Record<string, { cycleCount: number; cycleTarget: number; completedCycles: number }>
  >(initialSession?.byPhrase ?? {});
  const [showResetAllConfirm, setShowResetAllConfirm] = useState(false);
  const [cycleAlert, setCycleAlert] = useState<string | null>(null);

  // Continuous Misbaha bead-strand state (`beadProgress` in [-1, 1], `beadBaseSerial` tracks individual beads)
  const [beadProgress, setBeadProgress] = useState<number>(0);
  const [beadBaseSerial, setBeadBaseSerial] = useState<number>(INITIAL_BASE_SERIAL);
  const [isDraggingBead, setIsDraggingBead] = useState<boolean>(false);

  const [dailyRecord, setDailyRecord] = useState<TasbihDailyRecord | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showBeadMenu, setShowBeadMenu] = useState(false);
  const [showCustomTargetInput, setShowCustomTargetInput] = useState(false);
  const [customTargetDraft, setCustomTargetDraft] = useState('40');
  const [customText, setCustomText] = useState('');
  const [customTarget, setCustomTarget] = useState<number>(33);
  const [formError, setFormError] = useState<string | null>(null);

  const beadZoneRef = useRef<HTMLButtonElement | null>(null);
  const beadProgressRef = useRef<number>(0);
  const preferredDirectionRef = useRef<PullDirection>(-1);
  const animRef = useRef<{ rafId: number; targetDir: PullDirection | 0 } | null>(null);
  const handledByPointerRef = useRef<boolean>(false);
  const alertTimerRef = useRef<number | null>(null);
  const pointerDragRef = useRef<{
    pointerId: number;
    initialX: number;
    initialY: number;
    anchorX: number;
    anchorY: number;
    maxTravelPx: number;
    lastProgress: number;
    lastMoveTimeMs: number;
    velocityProgressPerSec: number;
    completedDuringDrag: number;
  } | null>(null);

  const activeBeadStyleId: TasbihBeadStyle = settings.tasbihBeadStyle ?? 'emerald';
  const activeBeadPalette =
    BEAD_STYLES.find((b) => b.id === activeBeadStyleId) ?? BEAD_STYLES[0];

  const todayKey = useMemo(() => {
    const now = new Date();
    const fajr = settings.dayBoundary === 'fajr' ? getTodayFajrTime(settings, now) : null;
    return getEffectiveDayKey(now, settings.dayBoundary, fajr);
  }, [settings]);

  useEffect(() => {
    let active = true;
    Promise.all([loadTasbihPhrases(), loadTasbihDaily(todayKey)])
      .then(([loadedPhrases, daily]) => {
        if (!active) return;
        setPhrases(loadedPhrases);
        setDailyRecord(daily);
        if (loadedPhrases.length > 0 && !loadedPhrases.some((p) => p.id === selectedPhraseId)) {
          setSelectedPhraseId(loadedPhrases[0].id);
          setCycleTarget(loadedPhrases[0].defaultTarget);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [todayKey, dbRevision, selectedPhraseId]);

  const updateBeadProgress = useCallback((nextP: number) => {
    const clamped = Math.max(-1, Math.min(1, nextP));
    beadProgressRef.current = clamped;
    setBeadProgress(clamped);
  }, []);

  const resetBeadStrand = useCallback(() => {
    if (animRef.current) {
      window.cancelAnimationFrame(animRef.current.rafId);
      animRef.current = null;
    }
    pointerDragRef.current = null;
    setIsDraggingBead(false);
    beadProgressRef.current = 0;
    setBeadProgress(0);
    setBeadBaseSerial(INITIAL_BASE_SERIAL);
  }, []);

  useEffect(() => {
    return () => {
      if (animRef.current) window.cancelAnimationFrame(animRef.current.rafId);
      if (alertTimerRef.current) window.clearTimeout(alertTimerRef.current);
    };
  }, []);

  const activePhraseIndex = useMemo(() => {
    const idx = phrases.findIndex((p) => p.id === selectedPhraseId);
    return idx >= 0 ? idx : 0;
  }, [phrases, selectedPhraseId]);

  const activePhrase = phrases[activePhraseIndex] ?? phrases[0];
  const activePresetLocalization = activePhrase ? t.tasbih.presets[activePhrase.id] : undefined;
  const displayVirtue = activePresetLocalization?.virtue ?? activePhrase?.virtue;

  const allTimeTotal = useMemo(
    () => phrases.reduce((sum, p) => sum + (p.totalCount || 0), 0),
    [phrases]
  );

  const todayTotal = dailyRecord?.count ?? 0;

  // Persist active Tasbih progress automatically so leaving/reopening never resets to zero
  useEffect(() => {
    try {
      const nextMap = {
        ...phraseProgressMap,
        [selectedPhraseId]: {
          cycleCount,
          cycleTarget,
          completedCycles: completedCyclesInSession,
        },
      };
      const payload: SavedTasbihSession = {
        selectedPhraseId,
        cycleTarget,
        cycleCount,
        completedCyclesInSession,
        byPhrase: nextMap,
      };
      window.localStorage.setItem(TASBIH_SESSION_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [selectedPhraseId, cycleTarget, cycleCount, completedCyclesInSession, phraseProgressMap]);

  const handleResetAllTasbih = async () => {
    setShowResetAllConfirm(false);
    setCycleCount(0);
    setCompletedCyclesInSession(0);
    setPhraseProgressMap({});
    setCycleAlert(null);
    resetBeadStrand();

    try {
      window.localStorage.removeItem(TASBIH_SESSION_STORAGE_KEY);
    } catch {
      // Ignore
    }

    const zeroedPhrases = phrases.map((p) => ({ ...p, totalCount: 0 }));
    setPhrases(zeroedPhrases);
    await Promise.all(zeroedPhrases.map((p) => saveTasbihPhrase(p).catch(() => {})));

    const zeroedDaily: TasbihDailyRecord = {
      dateKey: todayKey,
      count: 0,
      byPhrase: {},
      updatedAt: new Date().toISOString(),
    };
    setDailyRecord(zeroedDaily);
    await saveTasbihDaily(zeroedDaily).catch(() => {});
  };

  const handleSelectPhrase = (phrase: TasbihPhrase) => {
    // Save current phrase progress before switching
    setPhraseProgressMap((prev) => ({
      ...prev,
      [selectedPhraseId]: {
        cycleCount,
        cycleTarget,
        completedCycles: completedCyclesInSession,
      },
    }));
    const saved = phraseProgressMap[phrase.id];
    setSelectedPhraseId(phrase.id);
    setCycleTarget(saved?.cycleTarget ?? phrase.defaultTarget);
    setCycleCount(saved?.cycleCount ?? 0);
    setCompletedCyclesInSession(saved?.completedCycles ?? 0);
    setCycleAlert(null);
    resetBeadStrand();
  };

  const handleStepPhrase = (delta: number) => {
    if (phrases.length === 0) return;
    const nextIdx = (activePhraseIndex + delta + phrases.length) % phrases.length;
    handleSelectPhrase(phrases[nextIdx]);
  };

  // Synchronous ref snapshot so rapid multi-bead drags/taps never read stale counts
  const countContextRef = useRef({
    activePhrase,
    cycleCount,
    cycleTarget,
    completedCyclesInSession,
    dailyRecord,
    todayKey,
    hapticEnabled: settings.hapticEnabled,
    soundClickEnabled: settings.soundClickEnabled,
    tTasbih: t.tasbih,
    formatNum,
  });
  countContextRef.current = {
    activePhrase,
    cycleCount,
    cycleTarget,
    completedCyclesInSession,
    dailyRecord,
    todayKey,
    hapticEnabled: settings.hapticEnabled,
    soundClickEnabled: settings.soundClickEnabled,
    tTasbih: t.tasbih,
    formatNum,
  };

  const commitOneBeadCount = useCallback((delta: 1 | -1 = 1) => {
    const ctx = countContextRef.current;
    if (!ctx.activePhrase) return;

    if (delta === -1) {
      // Reverse bead push: decrement safely without going below zero
      triggerCountFeedback({
        hapticEnabled: ctx.hapticEnabled,
        soundClickEnabled: false,
        isMilestone: false,
      });

      const nextCycleVal = Math.max(0, ctx.cycleCount - 1);
      ctx.cycleCount = nextCycleVal;
      setCycleCount(nextCycleVal);

      if ((ctx.activePhrase.totalCount || 0) > 0) {
        const updatedPhrase: TasbihPhrase = {
          ...ctx.activePhrase,
          totalCount: Math.max(0, (ctx.activePhrase.totalCount || 0) - 1),
        };
        ctx.activePhrase = updatedPhrase;
        setPhrases((prev) => prev.map((p) => (p.id === updatedPhrase.id ? updatedPhrase : p)));
        saveTasbihPhrase(updatedPhrase).catch(() => {});
      }

      if (ctx.dailyRecord && ctx.dailyRecord.count > 0) {
        const prevByPhrase = ctx.dailyRecord.byPhrase[ctx.activePhrase.id] ?? 0;
        const updatedDaily: TasbihDailyRecord = {
          dateKey: ctx.todayKey,
          count: Math.max(0, ctx.dailyRecord.count - 1),
          byPhrase: {
            ...ctx.dailyRecord.byPhrase,
            [ctx.activePhrase.id]: Math.max(0, prevByPhrase - 1),
          },
          updatedAt: new Date().toISOString(),
        };
        ctx.dailyRecord = updatedDaily;
        setDailyRecord(updatedDaily);
        saveTasbihDaily(updatedDaily).catch(() => {});
      }
      return;
    }

    const nextCycleVal = ctx.cycleCount + 1;
    const hitCycleTarget = ctx.cycleTarget > 0 && nextCycleVal >= ctx.cycleTarget;

    triggerCountFeedback({
      hapticEnabled: ctx.hapticEnabled,
      soundClickEnabled: ctx.soundClickEnabled,
      isMilestone: hitCycleTarget,
    });

    if (hitCycleTarget) {
      ctx.cycleCount = 0;
      setCycleCount(0);
      const nextCycles = ctx.completedCyclesInSession + 1;
      ctx.completedCyclesInSession = nextCycles;
      setCompletedCyclesInSession(nextCycles);
      setCycleAlert(
        ctx.tTasbih.cycleCompletedAlert(ctx.formatNum(nextCycles), ctx.formatNum(ctx.cycleTarget))
      );
      if (alertTimerRef.current) window.clearTimeout(alertTimerRef.current);
      alertTimerRef.current = window.setTimeout(() => {
        setCycleAlert(null);
      }, 2500);
    } else {
      ctx.cycleCount = nextCycleVal;
      setCycleCount(nextCycleVal);
    }

    const updatedPhrase: TasbihPhrase = {
      ...ctx.activePhrase,
      totalCount: (ctx.activePhrase.totalCount || 0) + 1,
    };
    ctx.activePhrase = updatedPhrase;
    setPhrases((prev) => prev.map((p) => (p.id === updatedPhrase.id ? updatedPhrase : p)));
    saveTasbihPhrase(updatedPhrase).catch(() => {});

    const baseDaily = ctx.dailyRecord ?? {
      dateKey: ctx.todayKey,
      count: 0,
      byPhrase: {},
      updatedAt: new Date().toISOString(),
    };
    const updatedDaily: TasbihDailyRecord = {
      dateKey: ctx.todayKey,
      count: baseDaily.count + 1,
      byPhrase: {
        ...baseDaily.byPhrase,
        [updatedPhrase.id]: (baseDaily.byPhrase[updatedPhrase.id] ?? 0) + 1,
      },
      updatedAt: new Date().toISOString(),
    };
    ctx.dailyRecord = updatedDaily;
    setDailyRecord(updatedDaily);
    saveTasbihDaily(updatedDaily).catch(() => {});
  }, []);

  const finishInFlightAnimationIfNeeded = useCallback(() => {
    if (!animRef.current) return;
    const { rafId, targetDir } = animRef.current;
    window.cancelAnimationFrame(rafId);
    animRef.current = null;
    if (targetDir !== 0) {
      setBeadBaseSerial((prev) => advanceBaseSerial(prev, targetDir));
      beadProgressRef.current = 0;
      setBeadProgress(0);
    }
  }, []);

  const animateBeadTo = useCallback(
    (target: PullDirection | 0, durationMs: number) => {
      finishInFlightAnimationIfNeeded();
      const startP = beadProgressRef.current;
      if (Math.abs(target - startP) < 0.002) {
        if (target !== 0) {
          setBeadBaseSerial((prev) => advanceBaseSerial(prev, target));
        }
        updateBeadProgress(0);
        return;
      }

      const startTime = performance.now();
      const safeDuration = Math.max(80, durationMs);

      const tick = (now: number) => {
        const rawT = Math.min(1, (now - startTime) / safeDuration);
        const eased = 1 - Math.pow(1 - rawT, 3);
        const nextP = startP + (target - startP) * eased;

        if (rawT < 1) {
          updateBeadProgress(nextP);
          if (animRef.current) {
            animRef.current.rafId = window.requestAnimationFrame(tick);
          }
        } else {
          animRef.current = null;
          if (target !== 0) {
            setBeadBaseSerial((prev) => advanceBaseSerial(prev, target));
          }
          updateBeadProgress(0);
        }
      };

      const rafId = window.requestAnimationFrame(tick);
      animRef.current = { rafId, targetDir: target };
    },
    [finishInFlightAnimationIfNeeded, updateBeadProgress]
  );

  const handleBeadPointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    finishInFlightAnimationIfNeeded();
    e.currentTarget.setPointerCapture?.(e.pointerId);

    pointerDragRef.current = {
      pointerId: e.pointerId,
      initialX: e.clientX,
      initialY: e.clientY,
      anchorX: e.clientX,
      anchorY: e.clientY,
      maxTravelPx: 0,
      lastProgress: beadProgressRef.current,
      lastMoveTimeMs: performance.now(),
      velocityProgressPerSec: 0,
      completedDuringDrag: 0,
    };
    setIsDraggingBead(true);
  };

  const handleBeadPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = pointerDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;

    const totalDist = Math.hypot(e.clientX - drag.initialX, e.clientY - drag.initialY);
    if (totalDist > drag.maxTravelPx) {
      drag.maxTravelPx = totalDist;
    }

    const width = beadZoneRef.current?.getBoundingClientRect().width ?? 340;
    const rawP = projectPointerDeltaToProgress(
      e.clientX - drag.anchorX,
      e.clientY - drag.anchorY,
      width
    );

    const nowMs = performance.now();
    const dtSec = Math.max(0.004, (nowMs - drag.lastMoveTimeMs) / 1000);
    const instVel = (rawP - drag.lastProgress) / dtSec;
    drag.velocityProgressPerSec = drag.velocityProgressPerSec * 0.35 + instVel * 0.65;
    drag.lastMoveTimeMs = nowMs;

    // If user drags a bead 100% across the gap without lifting finger, click it into place immediately!
    // Forward pull (-1 = down-left) increments (+1); opposite push (+1 = up-right) decrements (-1).
    if (Math.abs(rawP) >= 1) {
      const stepDir: PullDirection = rawP < 0 ? -1 : 1;
      setBeadBaseSerial((prev) => advanceBaseSerial(prev, stepDir));
      commitOneBeadCount(stepDir === -1 ? 1 : -1);
      drag.completedDuringDrag += 1;
      drag.anchorX = e.clientX;
      drag.anchorY = e.clientY;
      drag.lastProgress = 0;
      drag.velocityProgressPerSec = 0;
      updateBeadProgress(0);
      return;
    }

    drag.lastProgress = rawP;
    updateBeadProgress(rawP);
  };

  const handleBeadPointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = pointerDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    pointerDragRef.current = null;
    setIsDraggingBead(false);

    handledByPointerRef.current = true;
    window.setTimeout(() => {
      handledByPointerRef.current = false;
    }, 350);

    const outcome = evaluateBeadRelease({
      currentProgress: beadProgressRef.current,
      maxTravelPx: drag.maxTravelPx,
      velocityProgressPerSec: drag.velocityProgressPerSec,
      completedDuringDrag: drag.completedDuringDrag,
      defaultTapDirection: -1,
    });

    if (outcome.action === 'tap') {
      commitOneBeadCount(1);
      animateBeadTo(-1, 260);
    } else if (outcome.action === 'commit') {
      commitOneBeadCount(outcome.targetDirection === -1 ? 1 : -1);
      const remaining = Math.max(0.08, 1 - Math.abs(beadProgressRef.current));
      animateBeadTo(outcome.targetDirection, Math.round(95 + remaining * 195));
    } else {
      if (Math.abs(beadProgressRef.current) > 0.002) {
        animateBeadTo(0, 185);
      } else {
        updateBeadProgress(0);
      }
    }
  };

  const handleBeadPointerCancel = () => {
    pointerDragRef.current = null;
    setIsDraggingBead(false);
    if (Math.abs(beadProgressRef.current) > 0.002) {
      animateBeadTo(0, 185);
    }
  };

  const handleBeadAccessibleClick = () => {
    if (handledByPointerRef.current) {
      handledByPointerRef.current = false;
      return;
    }
    finishInFlightAnimationIfNeeded();
    commitOneBeadCount(1);
    animateBeadTo(-1, 260);
  };

  const renderedBeads = useMemo(
    () => computeBeadPositions(beadProgress, beadBaseSerial),
    [beadProgress, beadBaseSerial]
  );

  const handleAddCustomPhrase = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customText.trim();
    if (trimmed.length < 2) {
      setFormError(t.tasbih.addModal.validationError);
      return;
    }
    const newPhrase: TasbihPhrase = {
      id: `custom-${Date.now()}`,
      text: trimmed,
      defaultTarget: customTarget,
      isCustom: true,
      totalCount: 0,
      createdAt: new Date().toISOString(),
    };
    await saveTasbihPhrase(newPhrase);
    setPhrases((prev) => [...prev, newPhrase]);
    handleSelectPhrase(newPhrase);
    setCustomText('');
    setFormError(null);
    setShowAddModal(false);
  };

  const handleDeleteCustomPhrase = async (phrase: TasbihPhrase) => {
    if (!phrase.isCustom) return;
    await deleteTasbihPhrase(phrase.id);
    const remaining = phrases.filter((p) => p.id !== phrase.id);
    setPhrases(remaining);
    if (selectedPhraseId === phrase.id && remaining[0]) {
      handleSelectPhrase(remaining[0]);
    }
  };

  const PrevChevron = isRtl ? ChevronRight : ChevronLeft;
  const NextChevron = isRtl ? ChevronLeft : ChevronRight;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Compact Header */}
      <header
        className="flex h-[52px] shrink-0 items-center justify-between gap-2 border-b px-3.5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex min-w-0 items-baseline gap-2">
          <h1 className="truncate text-base font-bold">{t.nav.tabs.tasbih}</h1>
          <span className="tabular-nums text-xs" style={{ color: 'var(--text-muted)' }} dir="ltr">
            {activePhraseIndex + 1}/{phrases.length}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => updateSettings({ hapticEnabled: !settings.hapticEnabled })}
            aria-label={settings.hapticEnabled ? t.tasbih.hapticOnAria : t.tasbih.hapticOffAria}
            className="smooth-press flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl"
            style={{
              color: settings.hapticEnabled ? 'var(--accent)' : 'var(--text-muted)',
            }}
          >
            <Smartphone className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => updateSettings({ soundClickEnabled: !settings.soundClickEnabled })}
            aria-label={
              settings.soundClickEnabled ? t.tasbih.muteClickAria : t.tasbih.enableClickAria
            }
            className="smooth-press flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl"
            style={{
              color: settings.soundClickEnabled ? 'var(--accent)' : 'var(--text-muted)',
            }}
          >
            {settings.soundClickEnabled ? (
              <Volume2 className="h-4 w-4" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setCycleCount(0);
              setCompletedCyclesInSession(0);
              setCycleAlert(null);
              resetBeadStrand();
            }}
            aria-label={t.tasbih.resetCycleAria}
            title={t.tasbih.resetCycleAria}
            className="smooth-press flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl"
            style={{ color: 'var(--text-secondary)' }}
          >
            <RotateCcw className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowResetAllConfirm(true)}
            aria-label={locale === 'ar' ? 'تصفير قسم التسبيح بالكامل' : 'Reset all Tasbih counts'}
            title={locale === 'ar' ? 'تصفير قسم التسبيح بالكامل' : 'Reset all Tasbih counts'}
            className="smooth-press flex min-h-[40px] min-w-[38px] items-center justify-center rounded-xl"
            style={{ color: 'var(--danger)' }}
          >
            <Trash2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            aria-label={t.tasbih.addCustomAria}
            className="smooth-press flex min-h-[40px] items-center gap-1 rounded-xl px-2.5 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
            }}
          >
            <Plus className="h-4 w-4" />
            <span>{t.tasbih.addBtn}</span>
          </button>
        </div>
      </header>

      {/* Main Tasbih Canvas */}
      <div className="app-scroll flex flex-1 flex-col justify-between gap-3 p-3.5">
        {/* 1. Framed Ornamented Dhikr Card with Prev / Next Stepper */}
        <section
          className="relative overflow-hidden rounded-3xl border px-2 py-4"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
          }}
        >
          {/* Subtle Corner Arabesque Flourishes */}
          <svg
            viewBox="0 0 36 36"
            className="pointer-events-none absolute top-2 left-2 h-6 w-6 opacity-35"
            style={{ color: 'var(--gold-ornament)' }}
            aria-hidden="true"
          >
            <path
              d="M2 18C2 9.2 9.2 2 18 2M2 10C6.4 10 10 6.4 10 2"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
          <svg
            viewBox="0 0 36 36"
            className="pointer-events-none absolute top-2 right-2 h-6 w-6 -scale-x-100 opacity-35"
            style={{ color: 'var(--gold-ornament)' }}
            aria-hidden="true"
          >
            <path
              d="M2 18C2 9.2 9.2 2 18 2M2 10C6.4 10 10 6.4 10 2"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>

          <div className="flex min-h-[126px] items-center justify-between gap-1">
            <button
              type="button"
              onClick={() => handleStepPhrase(-1)}
              aria-label={t.tasbih.prevPhraseAria}
              className="smooth-press flex min-h-[44px] min-w-[40px] shrink-0 items-center justify-center rounded-xl"
              style={{ color: 'var(--text-muted)' }}
            >
              <PrevChevron className="h-5 w-5" />
            </button>

            <div className="min-w-0 flex-1 px-1 text-center">
              <p
                dir="auto"
                className="selectable-text font-quran text-2xl"
                style={{ color: 'var(--text-primary)', lineHeight: 1.85 }}
              >
                {activePhrase?.text}
              </p>

              {locale !== 'ar' && activePresetLocalization?.transliteration && (
                <p className="mt-0.5 text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                  {activePresetLocalization.transliteration}
                </p>
              )}

              {displayVirtue && (
                <p
                  className="mt-1.5 line-clamp-2 text-xs leading-relaxed"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {displayVirtue}
                </p>
              )}

              {activePhrase?.isCustom && (
                <button
                  type="button"
                  onClick={() => handleDeleteCustomPhrase(activePhrase)}
                  aria-label={t.tasbih.deleteCustomAria(activePhrase.text)}
                  className="mt-2 inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 text-xs font-medium"
                  style={{ color: 'var(--danger)' }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t.common.delete}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => handleStepPhrase(1)}
              aria-label={t.tasbih.nextPhraseAria}
              className="smooth-press flex min-h-[44px] min-w-[40px] shrink-0 items-center justify-center rounded-xl"
              style={{ color: 'var(--text-muted)' }}
            >
              <NextChevron className="h-5 w-5" />
            </button>
          </div>
        </section>

        {/* 2. Target Cycle Selector + Custom Target + Large Tabular Counter & Rounds */}
        <div className="space-y-2.5 px-1">
          <div className="grid grid-cols-5 gap-1.5">
            {CYCLE_TARGETS.map((target) => {
              const active = cycleTarget === target;
              return (
                <button
                  key={target}
                  type="button"
                  onClick={() => {
                    setCycleTarget(target);
                    setCycleCount(0);
                    setShowCustomTargetInput(false);
                    resetBeadStrand();
                  }}
                  className="smooth-press min-h-[36px] truncate whitespace-nowrap rounded-xl border px-1 text-[11px] font-semibold"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                    color: active ? 'var(--accent)' : 'var(--text-secondary)',
                  }}
                >
                  {target === 0 ? t.tasbih.openTarget : t.tasbih.targetN(target)}
                </button>
              );
            })}

            {(() => {
              const isCustomActive = !CYCLE_TARGETS.includes(
                cycleTarget as (typeof CYCLE_TARGETS)[number]
              );
              return (
                <button
                  type="button"
                  onClick={() => {
                    if (isCustomActive) setCustomTargetDraft(String(cycleTarget));
                    setShowCustomTargetInput((prev) => !prev);
                  }}
                  aria-label={locale === 'ar' ? 'هدف مخصص' : 'Custom target'}
                  title={locale === 'ar' ? 'هدف مخصص' : 'Custom target'}
                  className="smooth-press flex min-h-[36px] items-center justify-center truncate whitespace-nowrap rounded-xl border px-1 text-[11px] font-semibold"
                  style={{
                    backgroundColor:
                      isCustomActive || showCustomTargetInput
                        ? 'var(--accent-soft)'
                        : 'var(--bg-surface)',
                    borderColor:
                      isCustomActive || showCustomTargetInput
                        ? 'var(--accent)'
                        : 'var(--border-subtle)',
                    color:
                      isCustomActive || showCustomTargetInput
                        ? 'var(--accent)'
                        : 'var(--text-secondary)',
                  }}
                >
                  {isCustomActive ? (
                    <span className="tabular-nums">{formatNum(cycleTarget)}</span>
                  ) : (
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                  )}
                </button>
              );
            })()}
          </div>

          {showCustomTargetInput && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = Number(customTargetDraft.trim());
                if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 99999) {
                  setCycleTarget(Math.floor(parsed));
                  setCycleCount(0);
                  setShowCustomTargetInput(false);
                  resetBeadStrand();
                }
              }}
              className="flex items-center gap-2 rounded-xl border p-2"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--accent)',
              }}
            >
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={99999}
                value={customTargetDraft}
                onChange={(e) => setCustomTargetDraft(e.target.value)}
                placeholder={locale === 'ar' ? 'أدخل العدد (مثال: 40)' : 'Enter target (e.g. 40)'}
                aria-label={locale === 'ar' ? 'رقم الهدف المخصص' : 'Custom target number'}
                className="min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-sm font-bold"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="submit"
                aria-label={locale === 'ar' ? 'تطبيق' : 'Apply'}
                className="smooth-press flex min-h-[36px] min-w-[40px] shrink-0 items-center justify-center rounded-lg px-2.5"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-text)',
                }}
              >
                <Check className="h-4 w-4" />
              </button>
            </form>
          )}

          <div className="flex items-end justify-between gap-2 pt-1">
            <div>
              <div className="flex items-baseline gap-1" dir="ltr">
                <span
                  className="tabular-nums text-5xl font-bold tracking-tight"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {cycleCount}
                </span>
                {cycleTarget > 0 && (
                  <span
                    className="tabular-nums text-2xl font-semibold"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    /{cycleTarget}
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                {t.tasbih.roundsShortLabel(formatNum(completedCyclesInSession))}
              </div>
            </div>

            {/* Quiet Unboxed Today & All-Time Metadata */}
            <div className="text-end text-xs" style={{ color: 'var(--text-muted)' }}>
              <div>
                <span>{t.tasbih.todayLabel(todayKey.slice(5))}: </span>
                <span className="tabular-nums font-bold" style={{ color: 'var(--text-primary)' }}>
                  {formatNum(todayTotal)}
                </span>
              </div>
              <div className="mt-0.5">
                <span>{t.tasbih.allTimeLabel}: </span>
                <span className="tabular-nums font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  {formatNum(allTimeTotal)}
                </span>
              </div>
            </div>
          </div>

          {cycleAlert && (
            <p
              role="status"
              className="text-xs font-bold"
              style={{ color: 'var(--accent)' }}
            >
              {cycleAlert}
            </p>
          )}
        </div>

        {/* 3. Interactive Tactile Bead-String Zone (1:1 Finger Dragging + Full Cross-Gap Glide) */}
        <div className="space-y-2">
          <button
            ref={beadZoneRef}
            type="button"
            data-testid="tasbih-bead-zone"
            data-bead-progress={beadProgress.toFixed(3)}
            data-base-serial={beadBaseSerial}
            aria-label={t.tasbih.beadAria(activePhrase?.text ?? '', cycleCount)}
            onPointerDown={handleBeadPointerDown}
            onPointerMove={handleBeadPointerMove}
            onPointerUp={handleBeadPointerUp}
            onPointerCancel={handleBeadPointerCancel}
            onClick={handleBeadAccessibleClick}
            className="relative flex min-h-[180px] w-full cursor-grab flex-col items-center justify-center overflow-hidden rounded-3xl border select-none transition-colors active:cursor-grabbing"
            style={{
              touchAction: 'none',
              backgroundColor: 'var(--bg-surface)',
              borderColor: isDraggingBead ? 'var(--accent)' : 'var(--border-subtle)',
            }}
          >
            <svg
              viewBox={`0 0 ${TASBIH_VIEWBOX_WIDTH} ${TASBIH_VIEWBOX_HEIGHT}`}
              className="pointer-events-none h-[148px] w-full"
              aria-hidden="true"
            >
              <defs>
                <radialGradient id="rouh-bead-grad" cx="34%" cy="30%" r="68%">
                  <stop offset="0%" stopColor={activeBeadPalette.highlight} />
                  <stop offset="48%" stopColor={activeBeadPalette.mid} />
                  <stop offset="100%" stopColor={activeBeadPalette.deep} />
                </radialGradient>
                <linearGradient id="rouh-gold-band" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#FEF08A" />
                  <stop offset="50%" stopColor="#D97706" />
                  <stop offset="100%" stopColor="#78350F" />
                </linearGradient>
                <linearGradient id="rouh-edge-fade-grad" x1="0" y1="0" x2={TASBIH_VIEWBOX_WIDTH} y2="0" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#000000" />
                  <stop offset="5.5%" stopColor="#FFFFFF" />
                  <stop offset="94.5%" stopColor="#FFFFFF" />
                  <stop offset="100%" stopColor="#000000" />
                </linearGradient>
                <mask id="rouh-cord-edge-mask">
                  <rect x="-20" y="0" width={TASBIH_VIEWBOX_WIDTH + 40} height={TASBIH_VIEWBOX_HEIGHT} fill="url(#rouh-edge-fade-grad)" />
                </mask>
              </defs>

              {/* Angled Silk Tasbih Cord (Shadow + Woven Core Highlight) */}
              <line
                x1="-20"
                y1="135"
                x2="400"
                y2="34.2"
                stroke="rgba(0,0,0,0.22)"
                strokeWidth="4.4"
                strokeLinecap="round"
              />
              <line
                x1="-20"
                y1="133.04"
                x2="400"
                y2="32.24"
                stroke="var(--border-strong)"
                strokeWidth="3"
                strokeLinecap="round"
              />

              {/* Subtle Directional Slide Guide in the Counting Gap when Idle */}
              {Math.abs(beadProgress) < 0.02 && (
                <g
                  transform="translate(209 78) rotate(-13.5)"
                  opacity="0.38"
                  style={{ color: 'var(--gold-ornament)' }}
                >
                  <path
                    d="M14 -4 L4 0 L14 4 M-4 -4 L-14 0 L-4 4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              )}

              {/* Sculpted Luminous Beads Traveling Continuously Across the Cord */}
              <g mask="url(#rouh-cord-edge-mask)">
                {renderedBeads.map((bead) => {
                  const scale = 1 + 0.075 * bead.gapArcLift;
                  const shadowOffsetY = 4 + 3.5 * bead.gapArcLift;
                  const isGrabbed = bead.isTravelingAcrossGap && bead.gapArcLift > 0.03;

                  return (
                    <g
                      key={bead.beadSerial}
                      data-bead-serial={bead.beadSerial}
                      data-traveling={bead.isTravelingAcrossGap ? 'true' : 'false'}
                      transform={`translate(${bead.cx.toFixed(2)} ${bead.cy.toFixed(2)}) scale(${scale.toFixed(3)})`}
                    >
                      {/* Dynamic Contact & Lift Shadow */}
                      <circle
                        cx={0}
                        cy={shadowOffsetY}
                        r={20.2}
                        fill={isGrabbed ? 'rgba(0,0,0,0.28)' : 'rgba(0,0,0,0.18)'}
                      />

                      {/* Silk Cord Bore-Hole Entry/Exit Shading */}
                      <circle cx={-19.2} cy={4.6} r={2.3} fill="rgba(0,0,0,0.36)" />
                      <circle cx={19.2} cy={-4.6} r={2.3} fill="rgba(0,0,0,0.36)" />

                      {/* Sculpted Gemstone / Pearl Sphere */}
                      <circle
                        cx={0}
                        cy={0}
                        r={20.5}
                        fill="url(#rouh-bead-grad)"
                        stroke={
                          bead.isMilestoneBead
                            ? '#F59E0B'
                            : isGrabbed
                              ? 'var(--gold-ornament)'
                              : activeBeadPalette.rim
                        }
                        strokeWidth={bead.isMilestoneBead ? '2' : isGrabbed ? '1.8' : '1.2'}
                      />

                      {/* Every 33rd Milestone Bead (الشاهد) Golden Kiswah Ring */}
                      {bead.isMilestoneBead && (
                        <rect
                          x={-2.3}
                          y={-20}
                          width={4.6}
                          height={40}
                          rx={2}
                          transform="rotate(-13.5)"
                          fill="url(#rouh-gold-band)"
                          opacity={0.92}
                        />
                      )}

                      {/* Crisp Specular Highlight & Rim Reflection */}
                      <ellipse
                        cx={-6}
                        cy={-6.5}
                        rx={5.6}
                        ry={3.5}
                        transform="rotate(-24 -6 -6.5)"
                        fill="rgba(255,255,255,0.48)"
                      />
                      <ellipse
                        cx={7}
                        cy={8.5}
                        rx={4.2}
                        ry={1.9}
                        transform="rotate(-24 7 8.5)"
                        fill="rgba(255,255,255,0.14)"
                      />
                    </g>
                  );
                })}
              </g>
            </svg>

            <span className="pb-2 text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              {t.tasbih.swipeOrTapHint}
            </span>
          </button>

          {/* Bottom Bar: Bead Material Picker + Quick Phrase Switcher */}
          <div className="flex items-center justify-between gap-2 px-0.5">
            <div className="relative flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowBeadMenu((v) => !v)}
                aria-label={t.tasbih.beadStyleAria}
                aria-expanded={showBeadMenu}
                className="smooth-press flex min-h-[44px] items-center gap-2 rounded-2xl border px-3 py-1.5"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <span className="flex -space-x-2 rtl:space-x-reverse" aria-hidden="true">
                  {BEAD_STYLES.slice(0, 3).map((b) => (
                    <span
                      key={b.id}
                      className="inline-block h-5 w-5 rounded-full border border-white/40"
                      style={{
                        background: `radial-gradient(circle at 32% 30%, ${b.highlight}, ${b.mid} 55%, ${b.deep})`,
                      }}
                    />
                  ))}
                </span>
                <span className="whitespace-nowrap text-xs font-semibold">
                  {t.tasbih.beadStyles[activeBeadStyleId]}
                </span>
              </button>

              {showBeadMenu && (
                <div
                  className="absolute bottom-full start-0 z-20 mb-2 flex items-center gap-1.5 rounded-2xl border px-2.5 py-2 shadow-lg"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  {BEAD_STYLES.map((b) => {
                    const selected = b.id === activeBeadStyleId;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          updateSettings({ tasbihBeadStyle: b.id });
                          setShowBeadMenu(false);
                        }}
                        aria-label={t.tasbih.beadStyles[b.id]}
                        className="smooth-press flex h-8 w-8 items-center justify-center rounded-full"
                        style={{
                          outline: selected ? '2px solid var(--accent)' : 'none',
                          outlineOffset: '2px',
                        }}
                      >
                        <span
                          className="h-6 w-6 rounded-full"
                          style={{
                            background: `radial-gradient(circle at 32% 30%, ${b.highlight}, ${b.mid} 55%, ${b.deep})`,
                          }}
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Compact Phrase Quick-Select Dropdown for Direct Jump */}
            <select
              value={activePhrase?.id ?? ''}
              onChange={(e) => {
                const found = phrases.find((p) => p.id === e.target.value);
                if (found) handleSelectPhrase(found);
              }}
              aria-label={t.tasbih.title}
              className="max-w-[155px] truncate rounded-2xl border px-3 py-2 text-xs font-semibold"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              {phrases.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.text}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Add Custom Tasbih Modal */}
      {showAddModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t.tasbih.addModal.dialogAria}
          className="absolute inset-0 z-40 flex flex-col"
          style={{ backgroundColor: 'var(--bg-canvas)' }}
        >
          <div
            className="flex h-14 shrink-0 items-center justify-between border-b px-4"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <h2 className="truncate text-base font-bold">{t.tasbih.addModal.title}</h2>
            <button
              type="button"
              onClick={() => {
                setShowAddModal(false);
                setFormError(null);
              }}
              aria-label={t.tasbih.addModal.closeAria}
              className="smooth-press flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={handleAddCustomPhrase} className="space-y-4 p-4">
            <div>
              <label
                htmlFor="custom-tasbih-input"
                className="mb-1.5 block text-sm font-semibold"
              >
                {t.tasbih.addModal.inputLabel}
              </label>
              <input
                id="custom-tasbih-input"
                type="text"
                autoFocus
                value={customText}
                onChange={(e) => {
                  setCustomText(e.target.value);
                  setFormError(null);
                }}
                placeholder={t.tasbih.addModal.inputPlaceholder}
                className="w-full rounded-xl border px-3.5 py-2.5 text-base"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              />
              {formError && (
                <p className="mt-1.5 text-xs font-medium" style={{ color: 'var(--danger)' }}>
                  {formError}
                </p>
              )}
            </div>

            <div>
              <span className="mb-1.5 block text-sm font-semibold">
                {t.tasbih.addModal.defaultTargetLabel}
              </span>
              <div className="grid grid-cols-4 gap-2">
                {CYCLE_TARGETS.map((tgt) => {
                  const active = customTarget === tgt;
                  return (
                    <button
                      key={tgt}
                      type="button"
                      onClick={() => setCustomTarget(tgt)}
                      className="smooth-press min-h-[42px] rounded-xl border text-xs font-semibold"
                      style={{
                        backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                        borderColor: active ? 'var(--accent)' : 'var(--border-subtle)',
                        color: active ? 'var(--accent-text)' : 'var(--text-primary)',
                      }}
                    >
                      {tgt === 0 ? t.tasbih.openTarget : formatNum(tgt)}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              className="smooth-press min-h-[46px] w-full rounded-xl text-sm font-bold"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-text)',
              }}
            >
              {t.tasbih.addModal.saveBtn}
            </button>
          </form>
        </div>
      )}

      {/* Full Tasbih Section Reset Confirmation Modal */}
      {showResetAllConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setShowResetAllConfirm(false)}
        >
          <div
            className="w-full max-w-xs rounded-2xl border p-5 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-strong)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
              {locale === 'ar' ? 'تصفير قسم التسبيح بالكامل؟' : 'Reset All Tasbih Counts?'}
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {locale === 'ar'
                ? 'سيتم تصفير العداد الحالي، عداد اليوم، والعداد التراكمي لجميع الأذكار.'
                : 'This will reset the current counter, today’s count, and all-time totals for all phrases.'}
            </p>
            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowResetAllConfirm(false)}
                className="smooth-press flex-1 rounded-xl border px-3 py-2.5 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--bg-subtle)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                {locale === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleResetAllTasbih}
                className="smooth-press flex-1 rounded-xl px-3 py-2.5 text-xs font-bold"
                style={{
                  backgroundColor: 'var(--danger)',
                  color: '#FFFFFF',
                }}
              >
                {locale === 'ar' ? 'تصفير الكل' : 'Reset All'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
