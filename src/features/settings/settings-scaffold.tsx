import type { PropsWithChildren, ReactNode } from 'react';
import { BlurTargetView } from 'expo-blur';
import { Animated, ScrollView, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { bottomNavigation, layout, settingsLayoutTokens, topBar } from '../../shared/theme/tokens';
import { TopBar, type TopBarAction } from '../../shared/ui/top-bar';
import { useSettingsScaffold } from './use-settings-scaffold';

export function SettingsScaffold({ title, onBack, overlay, rightAction, elasticPullCaptureDistance, onContentTouchStart, onScrollBeginDrag, children }: PropsWithChildren<{
  title: string;
  onBack?: () => void;
  overlay?: ReactNode;
  rightAction?: TopBarAction;
  /** Optional Android-only drag threshold for tap-heavy screens. */
  elasticPullCaptureDistance?: number;
  onContentTouchStart?: (event: GestureResponderEvent) => void;
  onScrollBeginDrag?: () => void;
}>) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { glass, reduceMotion, pullOffset, pullResponder, backdropRef, nativeTarget, onScroll } = useSettingsScaffold(elasticPullCaptureDistance);
  const ScrollBackdrop = nativeTarget ? BlurTargetView : View;

  return (
    <SafeAreaView edges={['left', 'right']} style={styles.screen}>
      <ScrollBackdrop ref={backdropRef} style={styles.screen}>
        {nativeTarget && (
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.canvas }]} />
        )}
        <ScrollView
          overScrollMode="never"
          onScroll={onScroll}
          onScrollBeginDrag={onScrollBeginDrag}
          scrollEventThrottle={16}
          contentContainerStyle={styles.scrollContent}
        >
          <Animated.View
            {...pullResponder.panHandlers}
            onTouchStart={onContentTouchStart}
            style={[
              styles.content,
              { transform: [{ translateY: reduceMotion ? 0 : pullOffset }] },
              {
                paddingTop: topBar.height + insets.top + settingsLayoutTokens.screenTopGap,
                paddingBottom: glass ? bottomNavigation.height + insets.bottom + settingsLayoutTokens.screenBottomGap : settingsLayoutTokens.screenBottomGap,
              },
            ]}
          >
            {children}
          </Animated.View>
        </ScrollView>
      </ScrollBackdrop>
      <View style={styles.topBar}><TopBar title={title} onBack={onBack} rightAction={rightAction} /></View>
      {overlay}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 },
  scrollContent: { flexGrow: 1 },
  content: { flexGrow: 1, paddingVertical: settingsLayoutTokens.screenBottomGap, paddingHorizontal: layout.screenHorizontalPadding, paddingTop: settingsLayoutTokens.screenTopGap, gap: settingsLayoutTokens.sectionGap },
});
