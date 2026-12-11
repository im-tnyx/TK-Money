/** Content coordinates include the fixed toolbar clearance. */
export function resolveStickyDockOffset(headerY: number, topClearance: number) {
  return Math.max(0, headerY - topClearance);
}

/** One leading child and a sticky summary. Publish only visibility transitions. */
export function createStickyHeaderDockTracker(onChange: (docked: boolean) => void, initialTopClearance = 0) {
  let headerY: number | null = null;
  let offsetY = 0;
  let topClearance = initialTopClearance;
  let docked = false;

  function update() {
    const next = headerY !== null && offsetY >= resolveStickyDockOffset(headerY, topClearance);
    if (next === docked) return;
    docked = next;
    onChange(next);
  }

  return {
    measureLeading(y: number, height: number, gap: number) {
      headerY = y + height + gap;
      update();
      return headerY;
    },
    setScrollOffset(y: number) {
      offsetY = y;
      update();
    },
    setTopClearance(value: number) {
      topClearance = value;
      update();
    },
  };
}
