/** Reveal a single trailing action. The owning feature decides what an admitted action means. Distances are dp. */
export const SWIPE_REVEAL = {
  // 36 dp circle + 12 dp clearance at rest; the entire 48 dp slot is tappable.
  actionWidth: 48,
  activationDistance: 12,
  horizontalDominance: 1.5,
  actionThresholdFraction: 0.6,
  directActionThresholdFraction: 0.7,
  durationMs: 160,
} as const;

// Keep the action small and subdued during partial swipes; grow to full size
// only as the card reaches its fully revealed position. Both values are reversible.
export const SWIPE_ACTION_REVEAL_STOPS = [
  { progress: 0, scale: 0, opacity: 0 },
  { progress: 1 / 3, scale: 0.08, opacity: 0.12 },
  { progress: 2 / 3, scale: 1 / 3, opacity: 0.4 },
  { progress: 1, scale: 1, opacity: 1 },
] as const;

export function swipeDirection(rtl: boolean) { return rtl ? 1 : -1; }

export function shouldCaptureSwipe(dx: number, dy: number, open: boolean, rtl: boolean): boolean {
  return Math.abs(dx) >= SWIPE_REVEAL.activationDistance &&
    Math.abs(dx) > Math.abs(dy) * SWIPE_REVEAL.horizontalDominance &&
    (open || dx * swipeDirection(rtl) > 0);
}

export type SwipeRelease = 'closed' | 'revealed' | 'action';

export function swipeRoundWidth(rowWidth: number): number {
  return Number.isFinite(rowWidth) && rowWidth > 0
    ? Math.min(SWIPE_REVEAL.actionWidth, rowWidth * SWIPE_REVEAL.actionThresholdFraction)
    : 0;
}

export function swipeRevealOffset(start: number, dx: number, rtl: boolean, rowWidth: number): number {
  if (!Number.isFinite(rowWidth) || rowWidth <= 0 || !Number.isFinite(start) || !Number.isFinite(dx)) return 0;
  return Math.min(rowWidth, Math.max(0, start + dx * swipeDirection(rtl)));
}

export function isSwipeActionArmed(offset: number, rowWidth: number, thresholdFraction: number = SWIPE_REVEAL.actionThresholdFraction): boolean {
  return Number.isFinite(rowWidth) && rowWidth > 0 && Number.isFinite(offset) &&
    offset > rowWidth * thresholdFraction;
}

/** Short, accepted swipes settle at the round action; strictly over the configured threshold admits an action. */
export function resolveSwipeRelease(offset: number, rowWidth: number, thresholdFraction: number = SWIPE_REVEAL.actionThresholdFraction): SwipeRelease {
  if (!Number.isFinite(offset) || offset <= 0 || !Number.isFinite(rowWidth) || rowWidth <= 0) return 'closed';
  return isSwipeActionArmed(offset, rowWidth, thresholdFraction) ? 'action' : 'revealed';
}

/** Width interpolators share the measured travel; a circle stretches into a trailing pill. */
export function swipeActionGeometry(rowWidth: number, circleSize: number) {
  // Safe interpolation ranges before the first layout measurement. No gesture is admitted yet.
  const width = Number.isFinite(rowWidth) && rowWidth >= circleSize * 2
    ? rowWidth : SWIPE_REVEAL.actionWidth * 2;
  const roundWidth = swipeRoundWidth(width);
  return {
    roundWidth,
    inputRange: [0, roundWidth, width],
    anchorRange: [roundWidth, roundWidth, width],
    pillRange: [circleSize, circleSize, width],
  };
}

/** One gesture owner and at most one revealed row per list. No financial actions. */
export function createSwipeRevealCoordinator<Key extends string>(publish: (key: Key | null) => void, onFeedback: () => void = () => {}) {
  let owner: Key | null = null;
  let opened: Key | null = null;
  let thresholdPulsed = false;
  function update(key: Key | null) {
    if (opened !== key) { opened = key; publish(key); }
  }
  return {
    start(key: Key): boolean {
      if (owner !== null) return false;
      owner = key;
      thresholdPulsed = false;
      if (opened !== key) update(null);
      return true;
    },
    arm(key: Key): boolean {
      if (owner !== key || thresholdPulsed) return false;
      thresholdPulsed = true;
      onFeedback();
      return true;
    },
    finish(key: Key, result: SwipeRelease): boolean {
      if (owner !== key) return false;
      const pulse = !thresholdPulsed && (result === 'action' || (result === 'revealed' && opened !== key));
      owner = null;
      thresholdPulsed = false;
      update(result === 'revealed' ? key : null);
      if (pulse) onFeedback();
      return true;
    },
    close() { owner = null; thresholdPulsed = false; update(null); },
    isDragging: () => owner !== null,
    isOpen: (key: Key) => opened === key,
  };
}

/** Mark the same bubbling touch without intercepting scroll or press responders. */
export function createSwipeTouchBoundary() {
  const inside = new WeakSet<object>();
  return {
    markInside(event: object) { inside.add(event); },
    isOutside(event: object) { return !inside.delete(event); },
  };
}
