import { useCallback, useMemo, useRef } from 'react';
import { useFocusEffect } from 'expo-router';
import { Animated, PanResponder, Platform, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';

import { useReduceMotion } from '../../platform/use-reduce-motion';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { useFocusedBackdrop } from '../../shared/ui/backdrop-target';
import { createAndroidElasticPull, SETTINGS_ELASTIC_PULL_CAPTURE_DISTANCE } from './android-elastic-pull';

export function useSettingsScaffold(elasticPullCaptureDistance: number = SETTINGS_ELASTIC_PULL_CAPTURE_DISTANCE.standard) {
  const { resolvedSurfaceStyle } = useAppTheme();
  const glass = resolvedSurfaceStyle === 'glass';
  const reduceMotion = useReduceMotion();
  const pullOffset = useRef(new Animated.Value(0)).current;
  const scrollOffset = useRef(0);
  const pullResponder = useMemo(() => {
    const pull = createAndroidElasticPull({
      platform: Platform.OS,
      reduceMotion,
      captureDistance: elasticPullCaptureDistance,
      getScrollOffset: () => scrollOffset.current,
      setOffset: (offset) => pullOffset.setValue(offset),
      stopAnimation: () => pullOffset.stopAnimation(),
      resetAnimation: () => Animated.spring(pullOffset, {
        toValue: 0, stiffness: 220, damping: 24, mass: 0.7, useNativeDriver: true,
      }).start(),
    });
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, gesture) => pull.shouldCapture(gesture.dx, gesture.dy),
      onPanResponderGrant: pull.grant,
      onPanResponderMove: (_, gesture) => pull.move(gesture.dy),
      onPanResponderRelease: pull.release,
      onPanResponderTerminate: pull.release,
    });
  }, [pullOffset, reduceMotion, elasticPullCaptureDistance]);

  const { backdropRef, nativeTarget } = useFocusedBackdrop();
  useFocusEffect(useCallback(() => () => {
    pullOffset.stopAnimation();
    pullOffset.setValue(0);
  }, [pullOffset]));

  return {
    glass, reduceMotion, pullOffset, pullResponder, backdropRef, nativeTarget,
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      scrollOffset.current = event.nativeEvent.contentOffset.y;
    },
  };
}
