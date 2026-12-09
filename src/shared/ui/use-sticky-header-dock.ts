import { useCallback, useState } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

/** One leading scroll child, followed by one native sticky header.
 * Measure the leading child in content coordinates; the shared section gap
 * defines the next child's origin. Native sticky positioning remains in charge.
 */
export function createStickyHeaderDockTracker(onChange: (docked: boolean) => void) {
  let headerY: number | null = null;
  let offsetY = 0;
  let docked = false;

  function update() {
    const next = headerY !== null && offsetY >= headerY;
    if (next === docked) return;
    docked = next;
    onChange(next);
  }

  return {
    measureLeading(y: number, height: number, gap: number) {
      headerY = y + height + gap;
      update();
    },
    setScrollOffset(y: number) {
      offsetY = y;
      update();
    },
  };
}

/** Publish only dock/undock transitions, not every native scroll frame. */
export function useStickyHeaderDock(sectionGap: number) {
  const [docked, setDocked] = useState(false);
  const [tracker] = useState(() => createStickyHeaderDockTracker(setDocked));
  const onLeadingLayout = useCallback((event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    tracker.measureLeading(y, height, sectionGap);
  }, [tracker, sectionGap]);
  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    tracker.setScrollOffset(event.nativeEvent.contentOffset.y);
  }, [tracker]);
  return { docked, onLeadingLayout, onScroll };
}
