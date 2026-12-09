import type { ComponentProps, PropsWithChildren, ReactNode } from 'react';
import { BlurTargetView } from 'expo-blur';
import { Animated, RefreshControl, ScrollView, StyleSheet, View, type PanResponderInstance, type ScrollViewProps, type ViewProps } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '../theme/theme-provider';
import { accountFormTokens, bottomNavigation, layout, settingsLayoutTokens, topBar } from '../theme/tokens';
import { useFocusedBackdrop } from './backdrop-target';
import { TopBar } from './top-bar';
import { EditorInputFocusContext } from './editor-input-focus';
import { useEditorKeyboard } from './use-editor-keyboard';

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
  keyboardEnabled: boolean;
  reduceMotion: boolean;
};
type TabProfile = { profile: 'tab'; scroll?: { refresh?: { refreshing: boolean; onRefresh: () => void } } };
type DetailProfile = {
  profile: 'detail';
  stickyHeaderIndices?: ScrollViewProps['stickyHeaderIndices'];
  /** Opt-in full-width content; the caller retains gutters around ordinary rows. */
  fullWidthContent?: boolean;
  onDetailScroll?: ScrollViewProps['onScroll'];
};
export type ScreenScaffoldProps = PropsWithChildren<{
  toolbar: ComponentProps<typeof TopBar>;
  overlay?: ReactNode;
} & (SettingsProfile | EditorProfile | TabProfile | DetailProfile)>;

/** The native host stays full height; only its scroll viewport is shortened.
 * The focus context is deliberately inside the editor content, not its overlays. */
function EditorViewport({ children, scrollEnabled, keyboardEnabled, reduceMotion }: PropsWithChildren<Pick<EditorProfile, 'scrollEnabled' | 'keyboardEnabled' | 'reduceMotion'>>) {
  const insets = useSafeAreaInsets();
  const topClearance = topBar.height + insets.top + accountFormTokens.topPadding;
  const keyboard = useEditorKeyboard({
    enabled: keyboardEnabled && scrollEnabled, reduceMotion,
    topClearance, bottomClearance: accountFormTokens.verticalPadding,
    bottomSafeArea: insets.bottom,
  });
  return <SafeAreaView edges={['left', 'right']} style={styles.screen}>
    <View ref={keyboard.hostRef} collapsable={false} onLayout={keyboard.onHostLayout}
      style={[styles.screen, { paddingBottom: keyboard.keyboardInset ?? insets.bottom }]}>
      <ScrollView ref={keyboard.scrollRef} style={styles.screen} keyboardShouldPersistTaps="handled"
        scrollEnabled={scrollEnabled} contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false} automaticallyAdjustKeyboardInsets={false}
        scrollsChildToFocus={false} removeClippedSubviews={false}
        onLayout={keyboard.onViewportLayout} onContentSizeChange={keyboard.onContentSizeChange}
        onScroll={keyboard.onScroll} scrollEventThrottle={16}
        onScrollBeginDrag={keyboard.onScrollBeginDrag} onScrollEndDrag={keyboard.onScrollEndDrag}
        contentContainerStyle={styles.scrollContent}>
        <View ref={keyboard.contentRef} collapsable={false}
          style={[styles.editorContent, { paddingTop: topClearance }]}>
          <EditorInputFocusContext.Provider value={keyboard.inputFocus}>{children}</EditorInputFocusContext.Provider>
        </View>
      </ScrollView>
    </View>
  </SafeAreaView>;
}

/** Own the full-width focused scene, bar position and safe-area geometry.
 * Tabs may opt into one full-scene scroll viewport; static tabs, standalone
 * detail, settings and editor preserve their existing geometry and gestures.
 * Features supply content and actions, never a second backdrop or bar. */
export function ScreenScaffold(props: ScreenScaffoldProps) {
  const { children, overlay, toolbar } = props;
  const { colors, resolvedSurfaceStyle } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { backdropRef, nativeTarget } = useFocusedBackdrop();
  const ScrollBackdrop = nativeTarget ? BlurTargetView : View;
  const glass = resolvedSurfaceStyle === 'glass';
  // Native sticky headers dock at the viewport top. Opted-in detail content must
  // start below the fixed toolbar, rather than scroll underneath its touch area.
  const detailSticky = props.profile === 'detail' && (props.stickyHeaderIndices?.length ?? 0) > 0;

  const content = props.profile === 'editor' ? (
    <EditorViewport scrollEnabled={props.scrollEnabled} keyboardEnabled={props.keyboardEnabled} reduceMotion={props.reduceMotion}>
      {children}
    </EditorViewport>
  ) : props.profile === 'tab' && props.scroll ? (
    <ScrollView style={styles.screen} contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false}
      showsVerticalScrollIndicator={false} alwaysBounceVertical={!!props.scroll.refresh}
      refreshControl={props.scroll.refresh ? <RefreshControl {...props.scroll.refresh}
        progressViewOffset={topBar.height + insets.top} tintColor={colors.accent}
        colors={[colors.accent]} progressBackgroundColor={colors.surface} /> : undefined}
      contentContainerStyle={[styles.scrollTabContent, { paddingTop: topBar.height + insets.top + settingsLayoutTokens.screenTopGap,
        paddingBottom: glass ? bottomNavigation.height + insets.bottom + settingsLayoutTokens.screenBottomGap : settingsLayoutTokens.screenBottomGap }]}>
      {children}
    </ScrollView>
  ) : props.profile === 'tab' ? (
    <View style={[styles.tabContent, { paddingTop: topBar.height + insets.top,
      paddingBottom: glass ? bottomNavigation.height + insets.bottom : 0 }]}>
      {children}
    </View>
  ) : props.profile === 'detail' ? (
    <ScrollView style={[styles.screen, detailSticky && { marginTop: topBar.height + insets.top, overflow: 'hidden' }]}
      contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false}
      stickyHeaderIndices={props.stickyHeaderIndices} removeClippedSubviews={detailSticky ? false : undefined}
      onScroll={props.onDetailScroll} scrollEventThrottle={props.onDetailScroll ? 16 : undefined}
      contentContainerStyle={[styles.detailContent, {
        paddingHorizontal: props.fullWidthContent ? 0 : layout.screenHorizontalPadding,
        paddingTop: detailSticky ? settingsLayoutTokens.screenTopGap : topBar.height + insets.top + settingsLayoutTokens.screenTopGap,
        paddingBottom: insets.bottom + settingsLayoutTokens.screenBottomGap }]}>
      {children}
    </ScrollView>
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
  scrollTabContent: { flexGrow: 1, paddingHorizontal: layout.screenHorizontalPadding },
  scrollContent: { flexGrow: 1 },
  detailContent: { flexGrow: 1, paddingHorizontal: layout.screenHorizontalPadding, gap: settingsLayoutTokens.sectionGap },
  settingsContent: { flexGrow: 1, paddingVertical: settingsLayoutTokens.screenBottomGap, paddingHorizontal: layout.screenHorizontalPadding, paddingTop: settingsLayoutTokens.screenTopGap, gap: settingsLayoutTokens.sectionGap },
  editorContent: { flexGrow: 1, paddingHorizontal: accountFormTokens.horizontalPadding, paddingBottom: accountFormTokens.verticalPadding, gap: accountFormTokens.sectionGap },
});
