import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { Animated, Platform, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { topBar } from '../theme/tokens';
import { createStickyHeaderDockTracker, resolveStickyDockOffset } from './sticky-header-dock';

/** A single native-driven translation keeps the summary below the fixed bar
 * while the full-height scroll viewport remains available to Liquid blur.
 * Only measurements and dock/undock transitions update React state.
 */
export function useStickyHeaderDock(sectionGap: number) {
  const insets = useSafeAreaInsets();
  const topClearance = topBar.height + insets.top;
  const [docked, setDocked] = useState(false);
  const [headerY, setHeaderY] = useState<number | null>(null);
  const [tracker] = useState(() => createStickyHeaderDockTracker(setDocked, topClearance));
  const [scrollY] = useState(() => new Animated.Value(0));
  useLayoutEffect(() => { tracker.setTopClearance(topClearance); }, [tracker, topClearance]);

  const onLeadingLayout = useCallback((event: LayoutChangeEvent) => {
    const { y, height } = event.nativeEvent.layout;
    setHeaderY(tracker.measureLeading(y, height, sectionGap));
  }, [tracker, sectionGap]);

  const onScroll = useMemo(() => Animated.event(
    [{ nativeEvent: { contentOffset: { y: scrollY } } }],
    {
      useNativeDriver: Platform.OS === 'ios' || Platform.OS === 'android',
      listener: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        tracker.setScrollOffset(event.nativeEvent.contentOffset.y);
      },
    },
  ), [scrollY, tracker]);

  const translateY = useMemo(() => headerY === null ? 0 : Animated.subtract(
    scrollY, resolveStickyDockOffset(headerY, topClearance),
  ).interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolateLeft: 'clamp', extrapolateRight: 'extend' }),
  [headerY, scrollY, topClearance]);

  return { docked, onLeadingLayout, onScroll, translateY };
}
