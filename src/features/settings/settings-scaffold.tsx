import { useCallback, useMemo, useRef, type ComponentRef, type PropsWithChildren, type ReactNode } from 'react';
import { BlurTargetView } from 'expo-blur';
import { useFocusEffect } from 'expo-router';
import { Animated, PanResponder, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useReduceMotion } from '../../platform/use-reduce-motion';
import { size } from '../../shared/theme/primitives';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { bottomNavigation, topBar } from '../../shared/theme/tokens';
import { useBackdropTarget } from '../../shared/ui/backdrop-target';
import { TopBar } from '../../shared/ui/top-bar';
import { createAndroidElasticPull } from './android-elastic-pull';

export function SettingsScaffold({ title, onBack, overlay, children }: PropsWithChildren<{
  title: string;
  onBack?: () => void;
  overlay?: ReactNode;
}>) {
  const { colors, resolvedSurfaceStyle, glassEffect } = useAppTheme();
  const insets = useSafeAreaInsets();
  const glass = resolvedSurfaceStyle === 'glass';
  const reduceMotion = useReduceMotion();
  const pullOffset = useRef(new Animated.Value(0)).current;
  const scrollOffset = useRef(0);
  const pullResponder = useMemo(() => {
    const pull = createAndroidElasticPull({
      platform: Platform.OS,
      reduceMotion,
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
  }, [pullOffset, reduceMotion]);

  const backdropRef = useRef<ComponentRef<typeof View>>(null);
  const nativeTarget = Platform.OS === 'android' && glassEffect === 'native';
  const ScrollBackdrop = nativeTarget ? BlurTargetView : View;
  const { setTarget, clearTarget } = useBackdropTarget();
  useFocusEffect(useCallback(() => {
    if (nativeTarget) setTarget(backdropRef);
    return () => {
      if (nativeTarget) clearTarget(backdropRef);
      pullOffset.stopAnimation();
      pullOffset.setValue(0);
    };
  }, [nativeTarget, setTarget, clearTarget, pullOffset]));

  return (
    <SafeAreaView edges={['left', 'right']} style={styles.screen}>
      <ScrollBackdrop ref={backdropRef} style={styles.screen}>
        {nativeTarget && (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.canvas }]} />
        )}
        <ScrollView
          overScrollMode="never"
          onScroll={(event) => { scrollOffset.current = event.nativeEvent.contentOffset.y; }}
          scrollEventThrottle={16}
          contentContainerStyle={styles.scrollContent}
        >
          <Animated.View
            {...pullResponder.panHandlers}
            style={[
              styles.content,
              { transform: [{ translateY: reduceMotion ? 0 : pullOffset }] },
              {
                paddingTop: topBar.height + insets.top + 16,
                paddingBottom: glass ? bottomNavigation.height + insets.bottom + 20 : 20,
              },
            ]}
          >
            {children}
          </Animated.View>
        </ScrollView>
      </ScrollBackdrop>
      <View style={styles.topBar}><TopBar title={title} onBack={onBack} /></View>
      {overlay}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 },
  scrollContent: { flexGrow: 1 },
  content: { flexGrow: 1, paddingVertical: 20, paddingHorizontal: size.dp16, paddingTop: 16, gap: 10 },
});
