import { useEffect, useRef } from 'react';

/**
 * Prioritized LIFO Back Navigation Registry synchronized with Browser History API
 * (Android Predictive Back / Chromium History Manipulation Intervention compliant).
 *
 * Hierarchy:
 * 1. MODAL (100): Any open dialog, bottom sheet, share studio, tafsir, search, etc.
 * 2. SELECTION (60): In-page selection overlays (e.g., Selected Ayah Action Bar).
 * 3. SUBSCREEN (40): Nested views inside a tab (Quran Reader -> Hub, Adhkar Category -> List, Qibla -> Schedule, Settings -> Previous Tab).
 * 4. TAB (20): Any non-home top-level tab -> Home Dashboard.
 * 5. ROOT (empty stack): Double-back-to-exit toast on Home.
 */
export const BACK_PRIORITY = {
  TAB: 20,
  SUBSCREEN: 40,
  SELECTION: 60,
  MODAL: 100,
} as const;

interface BackEntry {
  id: number;
  priority: number;
  seq: number;
  handler: () => void;
}

let nextId = 1;
let nextSeq = 1;
const entries: BackEntry[] = [];
let activeHistoryDepth = 0;

function readCurrentHistoryDepth(): number {
  if (typeof window === 'undefined' || !window.history) return 0;
  const st = window.history.state;
  if (st && typeof st === 'object' && typeof st.roohDepth === 'number') {
    return st.roohDepth;
  }
  return 0;
}

/**
 * Ensures the browser history stack has at least `targetDepth` real entries above the base entry.
 * Called during user-gesture-driven layer mounts so Chromium never skips entries on Back.
 */
export function ensureHistoryDepth(targetDepth: number): void {
  if (typeof window === 'undefined' || !window.history) return;
  try {
    const currentDepth = readCurrentHistoryDepth();
    activeHistoryDepth = Math.max(activeHistoryDepth, currentDepth);
    while (activeHistoryDepth < targetDepth) {
      activeHistoryDepth += 1;
      window.history.pushState(
        { roohDepth: activeHistoryDepth },
        '',
        window.location.href
      );
    }
  } catch {
    // Ignore history API restrictions in sandboxed environments
  }
}

export function syncHistoryDepthFromBrowser(): number {
  const depth = readCurrentHistoryDepth();
  activeHistoryDepth = depth;
  return depth;
}

export function getActiveHistoryDepth(): number {
  return activeHistoryDepth;
}

export function registerBackHandler(priority: number, handler: () => void): () => void {
  const id = nextId++;
  const seq = nextSeq++;
  entries.push({ id, priority, seq, handler });

  // Push a real history entry when the active layer stack grows deeper than browser history
  ensureHistoryDepth(entries.length);

  return () => {
    const idx = entries.findIndex((entry) => entry.id === id);
    if (idx >= 0) {
      entries.splice(idx, 1);
    }
  };
}

/**
 * Executes the highest-priority (and most recently registered) back handler.
 * @param minPriority Optional minimum priority (e.g., BACK_PRIORITY.SELECTION for Escape key).
 * @returns true if a handler consumed the back event, false if at root.
 */
export function dispatchBackAction(minPriority = 0): boolean {
  let best: BackEntry | null = null;
  for (const entry of entries) {
    if (entry.priority < minPriority) continue;
    if (
      !best ||
      entry.priority > best.priority ||
      (entry.priority === best.priority && entry.seq > best.seq)
    ) {
      best = entry;
    }
  }
  if (!best) return false;
  best.handler();
  return true;
}

export function getRegisteredBackCount(): number {
  return entries.length;
}

/**
 * React hook to register a back handler while `isActive` is true.
 */
export function useBackHandler(
  isActive: boolean,
  handler: () => void,
  priority: number = BACK_PRIORITY.MODAL
): void {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (!isActive) return;
    return registerBackHandler(priority, () => {
      handlerRef.current();
    });
  }, [isActive, priority]);
}
