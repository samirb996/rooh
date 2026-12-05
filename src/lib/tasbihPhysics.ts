/**
 * Pure Misbaha (Tasbih) Bead-Strand Geometry & Interactive Gesture Physics Engine.
 *
 * Models 9 bead slots along an angled silk cord (SVG viewBox 0 0 380 156):
 * - Slots 0..4: Lower-left cluster (Slot 0 = off-screen entry/exit buffer; Slots 1..4 = 4 visible beads;
 *   Slot 4 at x=152 is the lower-left gap edge)
 * - Center Counting Gap: 114 SVG units wide along the cord (x=152 <-> x=266)
 * - Slots 5..8: Upper-right cluster (Slot 5 at x=266 is the upper-right gap edge; Slots 5..7 = 3 visible beads;
 *   Slot 8 = off-screen entry/exit buffer)
 *
 * Continuous normalized progress `p` in `[-1, +1]`:
 * - `p < 0` (`u = -p` in `0..1`): Pulling a bead DOWN-LEFT across the gap (`Slot 5 -> Slot 4`, right-to-left).
 *   At `p = -1`, every slot `k` (`1..8`) has arrived at `CORD_SLOTS[k - 1]`, which is pixel-identical to `p = 0`
 *   when `baseSerial` increments by `+1` — zero snap-back or vibration!
 * - `p > 0` (`u = +p` in `0..1`): Pushing/pulling a bead UP-RIGHT across the gap (`Slot 4 -> Slot 5`, left-to-right).
 *   At `p = +1`, every slot `k` (`0..7`) has arrived at `CORD_SLOTS[k + 1]`, which is pixel-identical to `p = 0`
 *   when `baseSerial` decrements by `-1`.
 */

export const TASBIH_VIEWBOX_WIDTH = 380;
export const TASBIH_VIEWBOX_HEIGHT = 156;

export interface CordSlot {
  readonly cx: number;
  readonly cy: number;
}

/**
 * 11 slots along the silk cord line `y(x) = 128.24 - 0.24 * x`.
 * Slots 0 (`cx = -58`) and 10 (`cx = 434`) sit completely outside `[0, 380]` (even with `r = 20.5`),
 * so entering and exiting beads glide smoothly across the frame edges with zero pop-in/pop-out!
 * Across the center counting gap (Slot 5 <-> Slot 6), `dx = 114, dy = -27.36` (distance = 117.24 SVG units).
 */
export const CORD_SLOTS: readonly CordSlot[] = [
  { cx: -58, cy: 142.16 }, // 0: deep lower-left off-screen buffer
  { cx: -16, cy: 132.08 }, // 1: lower-left rim buffer
  { cx: 26, cy: 122.0 }, // 2: lower-left visible 1
  { cx: 68, cy: 111.92 }, // 3: lower-left visible 2
  { cx: 110, cy: 101.84 }, // 4: lower-left visible 3
  { cx: 152, cy: 91.76 }, // 5: lower-left inner gap edge
  { cx: 266, cy: 64.4 }, // 6: upper-right inner gap edge
  { cx: 308, cy: 54.32 }, // 7: upper-right visible 2
  { cx: 350, cy: 44.24 }, // 8: upper-right visible 3
  { cx: 392, cy: 34.16 }, // 9: upper-right rim buffer
  { cx: 434, cy: 24.08 }, // 10: deep upper-right off-screen buffer
] as const;

export const INITIAL_BASE_SERIAL = -5;

/** Comfortable SVG drag span (~96 SVG units) to pull a bead 100% across the counting gap. */
export const DRAG_FULL_SPAN_SVG = 96;

/** Maximum pointer movement (in CSS pixels) still treated as a quick tap rather than a drag gesture. */
export const TAP_MAX_TRAVEL_PX = 10;

/** Minimum fractional progress `|p|` to commit a bead pull on finger release. */
export const DRAG_COMMIT_THRESHOLD = 0.32;

/** Minimum flick velocity (in progress-units per second) to commit even a shorter swipe (`|p| >= 0.12`). */
export const FLICK_VELOCITY_THRESHOLD = 0.85;

export type PullDirection = -1 | 1;

export interface RenderedBeadState {
  slotIndex: number;
  beadSerial: number;
  cx: number;
  cy: number;
  /** True when this specific bead is currently traversing the center counting gap. */
  isTravelingAcrossGap: boolean;
  /** 0..1 lift factor peaking mid-gap so the active bead feels physically lifted & rolled by the thumb. */
  gapArcLift: number;
  /** True for every 33rd milestone bead (الشاهد / الفاصلة). */
  isMilestoneBead: boolean;
}

function clamp01(v: number): number {
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

function smoothStep01(t: number): number {
  const c = clamp01(t);
  return c * c * (3 - 2 * c);
}

function easeOutCubic(t: number): number {
  const c = clamp01(t);
  const inv = 1 - c;
  return 1 - inv * inv * inv;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Computes the exact physical position of all visible/buffer beads for a given continuous progress `p` in `[-1, 1]`.
 *
 * Physical cluster timing:
 * - The **traveling bead** (`slot 6` when `p < 0`, `slot 5` when `p > 0`) moves 1:1 linearly with `u = |p|`
 *   across the center gap so it stays glued right underneath the user's finger during dragging!
 * - The **feeding cluster** behind the traveling bead slides into the ready position smoothly over `u = 0..0.68`.
 * - The **receiving cluster** on the target side stays stationary until the traveling bead nears contact (`u = 0.68`),
 *   then smoothly shifts outward over `u = 0.68..1.0` as the arriving bead clicks into the group.
 * - At `p = 0`, `p = -1`, and `p = +1`, every visible bead inside `[0, 380]` matches pixel-for-pixel across wrap!
 */
export function computeBeadPositions(progress: number, baseSerial: number): RenderedBeadState[] {
  const clampedP = Math.max(-1, Math.min(1, Number.isFinite(progress) ? progress : 0));

  if (clampedP === 0) {
    return CORD_SLOTS.map((slot, idx) => {
      const serial = baseSerial + idx;
      return {
        slotIndex: idx,
        beadSerial: serial,
        cx: slot.cx,
        cy: slot.cy,
        isTravelingAcrossGap: false,
        gapArcLift: 0,
        isMilestoneBead: serial > 0 && serial % 33 === 0,
      };
    });
  }

  if (clampedP < 0) {
    // Pulling DOWN-LEFT (Right-to-Left: Slot 6 -> Slot 5; Slots 1..10 -> 0..9)
    const u = -clampedP; // 0..1
    const feedingT = smoothStep01(u / 0.68); // Slots 7..10 feed inward smoothly
    const receivingT = easeOutCubic((u - 0.68) / 0.32); // Slots 1..5 make room on impact

    const result: RenderedBeadState[] = [];
    for (let idx = 1; idx <= 10; idx++) {
      const from = CORD_SLOTS[idx];
      const to = CORD_SLOTS[idx - 1];
      const isTraveling = idx === 6;
      const localT = isTraveling ? u : idx > 6 ? feedingT : receivingT;
      const serial = baseSerial + idx;

      result.push({
        slotIndex: idx,
        beadSerial: serial,
        cx: lerp(from.cx, to.cx, localT),
        cy: lerp(from.cy, to.cy, localT),
        isTravelingAcrossGap: isTraveling,
        gapArcLift: isTraveling ? Math.sin(Math.PI * u) : 0,
        isMilestoneBead: serial > 0 && serial % 33 === 0,
      });
    }
    return result;
  }

  // Pulling UP-RIGHT (Left-to-Right: Slot 5 -> Slot 6; Slots 0..9 -> 1..10)
  const u = clampedP; // 0..1
  const feedingT = smoothStep01(u / 0.68); // Slots 0..4 feed inward smoothly
  const receivingT = easeOutCubic((u - 0.68) / 0.32); // Slots 6..9 make room on impact

  const result: RenderedBeadState[] = [];
  for (let idx = 0; idx <= 9; idx++) {
    const from = CORD_SLOTS[idx];
    const to = CORD_SLOTS[idx + 1];
    const isTraveling = idx === 5;
    const localT = isTraveling ? u : idx < 5 ? feedingT : receivingT;
    const serial = baseSerial + idx;

    result.push({
      slotIndex: idx,
      beadSerial: serial,
      cx: lerp(from.cx, to.cx, localT),
      cy: lerp(from.cy, to.cy, localT),
      isTravelingAcrossGap: isTraveling,
      gapArcLift: isTraveling ? Math.sin(Math.PI * u) : 0,
      isMilestoneBead: serial > 0 && serial % 33 === 0,
    });
  }
  return result;
}

/**
 * Updates `baseSerial` when a full bead transit completes in `direction` (`-1` = down-left, `+1` = up-right)
 * so every bead keeps its exact identity at the new resting slot.
 */
export function advanceBaseSerial(baseSerial: number, direction: PullDirection): number {
  return direction === -1 ? baseSerial + 1 : baseSerial - 1;
}

/**
 * Projects a pointer delta `(dxPx, dyPx)` (in CSS pixels) onto the angled Misbaha cord,
 * returning normalized progress delta `deltaP` where:
 * - Negative `deltaP` = pulling down-left / downward (Slot 5 -> Slot 4)
 * - Positive `deltaP` = pushing up-right / upward (Slot 4 -> Slot 5)
 */
export function projectPointerDeltaToProgress(
  dxPx: number,
  dyPx: number,
  containerWidthPx: number
): number {
  const safeWidth = containerWidthPx > 40 ? containerWidthPx : 340;
  const pxToSvg = TASBIH_VIEWBOX_WIDTH / safeWidth;
  const dSvgX = dxPx * pxToSvg;
  const dSvgY = dyPx * pxToSvg;

  // Aligned with cord slope (right-up is +X, -Y) plus natural thumb vertical pull (+Y -> negative progress)
  const projectedSvg = dSvgX * 0.94 - dSvgY * 0.42;
  return projectedSvg / DRAG_FULL_SPAN_SVG;
}

export interface ReleaseEvaluationInput {
  currentProgress: number;
  maxTravelPx: number;
  velocityProgressPerSec: number;
  completedDuringDrag: number;
  defaultTapDirection: PullDirection;
}

export type ReleaseOutcome =
  | { action: 'tap'; targetDirection: PullDirection }
  | { action: 'commit'; targetDirection: PullDirection }
  | { action: 'spring_back' };

/**
 * Determines what happens when the user lifts their finger from the bead zone:
 * 1. Quick tap (`maxTravelPx <= TAP_MAX_TRAVEL_PX` and no full drag step already completed) -> full animated bead transit.
 * 2. Dragged past `DRAG_COMMIT_THRESHOLD` (32%) or flicked cleanly in the same direction -> finish gliding to `±1` and count!
 * 3. Short/aborted drag (`|p| < 0.32` after moving finger, or releasing residual after already completing a full drag) -> spring back to `0` without extra count.
 */
export function evaluateBeadRelease(input: ReleaseEvaluationInput): ReleaseOutcome {
  const {
    currentProgress,
    maxTravelPx,
    velocityProgressPerSec,
    completedDuringDrag,
    defaultTapDirection,
  } = input;

  if (completedDuringDrag === 0 && maxTravelPx <= TAP_MAX_TRAVEL_PX) {
    return { action: 'tap', targetDirection: defaultTapDirection };
  }

  const absP = Math.abs(currentProgress);
  const dir: PullDirection = currentProgress <= 0 ? -1 : 1;
  const sameDirVelocity = dir === -1 ? -velocityProgressPerSec : velocityProgressPerSec;

  // If at least one full bead already clicked across during this drag, ignore follow-through velocity
  // so a single brisk swipe across the gap never double-counts on finger lift.
  if (completedDuringDrag > 0) {
    if (absP >= 0.65) {
      return { action: 'commit', targetDirection: dir };
    }
    return { action: 'spring_back' };
  }

  if (
    absP >= DRAG_COMMIT_THRESHOLD ||
    (absP >= 0.14 && sameDirVelocity >= FLICK_VELOCITY_THRESHOLD)
  ) {
    return { action: 'commit', targetDirection: dir };
  }

  return { action: 'spring_back' };
}
