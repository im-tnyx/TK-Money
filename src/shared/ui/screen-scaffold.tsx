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
export type ScreenScaffoldProps = PropsWithChildren<{
  toolbar: ComponentProps<typeof TopBar>;
  overlay?: ReactNode;
} & (SettingsProfile | EditorProfile)>;

/** Own the focused scene, bar position, safe areas and scrolling. The two
 * existing layout profiles preserve their inset, keyboard and gesture contracts.
 * Features supply content, actions and presentation-only gesture state. */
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
      {(nativeTarget || props.profile === 'editor') && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.canvas }]} />}
      {content}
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
  return <SafeAreaView edges={['left', 'right']} style={styles.screen}>
    {scene}
    {overlay}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  topBar: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 },
  scrollContent: { flexGrow: 1 },
  settingsContent: { flexGrow: 1, paddingVertical: settingsLayoutTokens.screenBottomGap, paddingHorizontal: layout.screenHorizontalPadding, paddingTop: settingsLayoutTokens.screenTopGap, gap: settingsLayoutTokens.sectionGap },
  editorContent: { flexGrow: 1, paddingHorizontal: accountFormTokens.horizontalPadding, paddingBottom: accountFormTokens.verticalPadding, gap: accountFormTokens.sectionGap },
});
