/** Reveal a single trailing action, never execute it from a gesture. Distances are dp. */
export const SWIPE_REVEAL = {
  actionWidth: 72,
  activationDistance: 12,
  horizontalDominance: 1.5,
  settleDistance: 36,
  durationMs: 160,
} as const;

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
export function createSwipeRevealCoordinator<Key extends string>(publish: (key: Key | null) => void) {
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
      update(reveal ? key : null);
      return true;
    },
    close() { owner = null; update(null); },
    isDragging: () => owner !== null,
    isOpen: (key: Key) => opened === key,
  };
}
