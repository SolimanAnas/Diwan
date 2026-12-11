/**
 * Slides while holding the record button (WhatsApp-style). Distances in CSS pixels:
 * `dx` is how far the finger moved to the right (negative: to the left), `dy` how far up.
 */

/** Sliding up this far locks the recording, so the finger can let go. */
export const LOCK_DISTANCE = 80;
/** A sideways slide must not wander further than this for an upward slide to lock. */
const LOCK_SIDEWAYS = 60;

/** Sliding left this far cancels: 30% of the screen, at most 160 px. */
export function cancelDistance(screenWidth: number): number {
  return Math.min(160, screenWidth * 0.3);
}

export type HoldGesture = 'cancel' | 'lock' | null;

/** What a slide amounts to so far: cancel, lock, or nothing yet. */
export function holdGesture(dx: number, dy: number, screenWidth: number): HoldGesture {
  if (-dx >= cancelDistance(screenWidth)) return 'cancel';
  if (dy >= LOCK_DISTANCE && Math.abs(dx) <= LOCK_SIDEWAYS) return 'lock';
  return null;
}

/** How far along each slide is (0–1), for feedback while the finger moves. */
export function holdProgress(dx: number, dy: number, screenWidth: number) {
  return {
    cancel: Math.min(1, Math.max(0, -dx / cancelDistance(screenWidth))),
    lock: Math.min(1, Math.max(0, dy / LOCK_DISTANCE)),
  };
}
