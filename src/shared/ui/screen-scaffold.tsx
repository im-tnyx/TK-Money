import type { ComponentProps, PropsWithChildren, ReactNode } from 'react';
import { BlurTargetView } from 'expo-blur';
import { Animated, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View, type PanResponderInstance, type ScrollViewProps, type ViewProps } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '../theme/theme-provider';
import { accountFormTokens, bottomNavigation, layout, settingsLayoutTokens, topBar } from '../theme/tokens';
import { useFocusedBackdrop } from './backdrop-target';
import { TopBar } from './top-bar';

type SettingsProfile = {
  profile: 'settings';
  pullOffset: Animated.Value;
  reduceMotion: boolean;
  panHandlers: PanResponderInstance['panHandlers'];
  onScroll: ScrollViewProps['onScroll'];
  onScrollBeginDrag?: ScrollViewProps['onScrollBeginDrag'];
  onContentTouchStart?: ViewProps['onTouchStart'];
};
type EditorProfile = {
  profile: 'editor';
  onSceneLayout: ViewProps['onLayout'];
  contentAccessibilityHidden: boolean;
  scrollEnabled: boolean;
};
type TabProfile = { profile: 'tab' };
export type ScreenScaffoldProps = PropsWithChildren<{
  toolbar: ComponentProps<typeof TopBar>;
  overlay?: ReactNode;
} & (SettingsProfile | EditorProfile | TabProfile)>;

/** Own the full-width focused scene, bar position and safe-area geometry.
 * The tab profile renders a static scene; settings and editor preserve their
 * scroll, keyboard and gesture contracts. Features supply content and actions. */
export function ScreenScaffold(props: ScreenScaffoldProps) {
  const { children, overlay, toolbar } = props;
  const { colors, resolvedSurfaceStyle } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { backdropRef, nativeTarget } = useFocusedBackdrop();
  const ScrollBackdrop = nativeTarget ? BlurTargetView : View;
  const glass = resolvedSurfaceStyle === 'glass';

  const content = props.profile === 'editor' ? (
    <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.screen}>
      <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView keyboardShouldPersistTaps="handled" scrollEnabled={props.scrollEnabled} contentInsetAdjustmentBehavior="never"
          contentContainerStyle={[styles.editorContent, { paddingTop: topBar.height + insets.top + accountFormTokens.topPadding }]}>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  ) : props.profile === 'tab' ? (
    <View style={[styles.tabContent, { paddingTop: topBar.height + insets.top,
      paddingBottom: glass ? bottomNavigation.height + insets.bottom : 0 }]}>
      {children}
    </View>
  ) : (
    <ScrollView overScrollMode="never" onScroll={props.onScroll} onScrollBeginDrag={props.onScrollBeginDrag}
      scrollEventThrottle={16} contentContainerStyle={styles.scrollContent}>
      <Animated.View {...props.panHandlers} onTouchStart={props.onContentTouchStart}
        style={[styles.settingsContent, { transform: [{ translateY: props.reduceMotion ? 0 : props.pullOffset }] },
          { paddingTop: topBar.height + insets.top + settingsLayoutTokens.screenTopGap,
            paddingBottom: glass ? bottomNavigation.height + insets.bottom + settingsLayoutTokens.screenBottomGap : settingsLayoutTokens.screenBottomGap }]}>
        {children}
      </Animated.View>
    </ScrollView>
  );

  const scene = <>
    <ScrollBackdrop ref={backdropRef} style={styles.screen}>
      {/* The actual scene canvas extends behind both bars, even on an empty tab. */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.canvas }]} />
      {props.profile === 'editor' ? content : (
        <SafeAreaView edges={['left', 'right']} style={styles.screen}>{content}</SafeAreaView>
      )}
    </ScrollBackdrop>
    <View style={styles.topBar}><TopBar {...toolbar} /></View>
  </>;

  if (props.profile === 'editor') {
    const { onSceneLayout, contentAccessibilityHidden } = props;
    return <View onLayout={onSceneLayout} style={[styles.screen, { backgroundColor: colors.canvas }]}>
      <View style={styles.screen} accessibilityElementsHidden={contentAccessibilityHidden}
        importantForAccessibility={contentAccessibilityHidden ? 'no-hide-descendants' : 'auto'}>
        {scene}
      </View>
      {overlay}
    </View>;
  }
  // Content owns horizontal insets; TopBar applies its own safe area once.
  return <View style={styles.screen}>
    {scene}
    {overlay}
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 },
  tabContent: { flex: 1, paddingHorizontal: layout.screenHorizontalPadding },
  scrollContent: { flexGrow: 1 },
  settingsContent: { flexGrow: 1, paddingVertical: settingsLayoutTokens.screenBottomGap, paddingHorizontal: layout.screenHorizontalPadding, paddingTop: settingsLayoutTokens.screenTopGap, gap: settingsLayoutTokens.sectionGap },
  editorContent: { flexGrow: 1, paddingHorizontal: accountFormTokens.horizontalPadding, paddingBottom: accountFormTokens.verticalPadding, gap: accountFormTokens.sectionGap },
});
