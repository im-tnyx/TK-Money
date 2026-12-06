/** Reveal a single trailing action, never execute it from a gesture. Distances are dp. */
export const SWIPE_REVEAL = {
  actionWidth: 72,
  activationDistance: 12,
  horizontalDominance: 1.5,
  settleDistance: 36,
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

export function swipeRevealOffset(start: number, dx: number, rtl: boolean): number {
  return Math.min(SWIPE_REVEAL.actionWidth, Math.max(0, start + dx * swipeDirection(rtl)));
}

export function shouldRevealSwipe(offset: number): boolean {
  return offset >= SWIPE_REVEAL.settleDistance;
}

/** One gesture owner and at most one revealed row per list. No financial actions. */
export function createSwipeRevealCoordinator<Key extends string>(publish: (key: Key | null) => void, onOpened: () => void = () => {}) {
  let owner: Key | null = null;
  let opened: Key | null = null;
  function update(key: Key | null) {
    if (opened !== key) { opened = key; publish(key); }
  }
  return {
    start(key: Key): boolean {
      if (owner !== null) return false;
      owner = key;
      if (opened !== key) update(null);
      return true;
    },
    finish(key: Key, reveal: boolean): boolean {
      if (owner !== key) return false;
      owner = null;
      const newlyOpened = reveal && opened !== key;
      update(reveal ? key : null);
      if (newlyOpened) onOpened();
      return true;
    },
    close() { owner = null; update(null); },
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
