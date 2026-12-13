import type { ComponentProps, PropsWithChildren, ReactNode } from 'react';
import { BlurTargetView } from 'expo-blur';
import { Animated, RefreshControl, ScrollView, StyleSheet, View, type PanResponderInstance, type ScrollViewProps, type ViewProps } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '../theme/theme-provider';
import { accountFormTokens, bottomNavigation, layout, settingsLayoutTokens, topBar } from '../theme/tokens';
import { useFocusedBackdrop } from './backdrop-target';
import { TopBar } from './top-bar';
import { useTabToolbar } from './tab-toolbar-provider';
import { EditorInputFocusContext } from './editor-input-focus';
import { useEditorKeyboard } from './use-editor-keyboard';

type SettingsProfile = {
  profile: 'settings';
  refresh?: { refreshing: boolean; onRefresh: () => void };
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
  keyboardDock?: ReactNode;
  keyboardDockTouches?: Pick<ViewProps, 'onTouchStart' | 'onTouchMove' | 'onTouchEnd' | 'onTouchCancel'>;
  onKeyboardDockDrag?: () => void;
};
type TabProfile = { profile: 'tab'; scroll?: { refresh?: { refreshing: boolean; onRefresh: () => void } } };
type DetailProfile = {
  profile: 'detail';
  /** Offset-aware native-driven summary on the full-height scene. */
  stickySummary?: boolean;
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
function EditorViewport({ children, scrollEnabled, keyboardEnabled, reduceMotion, keyboardDock, keyboardDockTouches, onKeyboardDockDrag }: PropsWithChildren<Pick<EditorProfile, 'scrollEnabled' | 'keyboardEnabled' | 'reduceMotion' | 'keyboardDock' | 'keyboardDockTouches' | 'onKeyboardDockDrag'>>) {
  const insets = useSafeAreaInsets();
  const topClearance = topBar.height + insets.top + accountFormTokens.topPadding;
  const keyboard = useEditorKeyboard({
    enabled: keyboardEnabled && scrollEnabled, reduceMotion,
    topClearance, bottomClearance: accountFormTokens.verticalPadding,
    bottomSafeArea: insets.bottom, customDockActive: keyboardDock != null,
  });
  const showDock = keyboardEnabled && scrollEnabled && !keyboard.nativeKeyboardVisible && keyboard.keyboardInset === null && keyboardDock != null;
  return <SafeAreaView edges={['left', 'right']} style={styles.screen}>
    <View ref={keyboard.hostRef} collapsable={false} onLayout={keyboard.onHostLayout}
      style={[styles.screen, { paddingBottom: showDock ? 0 : (keyboard.keyboardInset ?? insets.bottom) }]}>
      <ScrollView ref={keyboard.scrollRef} style={styles.screen} keyboardShouldPersistTaps="handled"
        scrollEnabled={scrollEnabled} contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false} automaticallyAdjustKeyboardInsets={false}
        scrollsChildToFocus={false} removeClippedSubviews={false}
        onLayout={keyboard.onViewportLayout} onContentSizeChange={keyboard.onContentSizeChange}
        onScroll={keyboard.onScroll} scrollEventThrottle={16}
        onScrollBeginDrag={() => { onKeyboardDockDrag?.(); keyboard.onScrollBeginDrag(); }} onScrollEndDrag={keyboard.onScrollEndDrag}
        contentContainerStyle={styles.scrollContent}>
        <View ref={keyboard.contentRef} collapsable={false} {...(showDock ? keyboardDockTouches : undefined)}
          style={[styles.editorContent, { paddingTop: topClearance }]}>
          <EditorInputFocusContext.Provider value={keyboard.inputFocus}>{children}</EditorInputFocusContext.Provider>
        </View>
      </ScrollView>
      {showDock && keyboardDock}
    </View>
  </SafeAreaView>;
}

/** Own the full-width focused scene, bar position and safe-area geometry.
 * Tabs may opt into one full-scene scroll viewport; static tabs, standalone
 * detail, settings and editor preserve their existing geometry and gestures.
 * Tab and nested settings scenes register actions with the persistent tab shell;
 * standalone scenes keep their own bar. Features never compose a second backdrop. */
export function ScreenScaffold(props: ScreenScaffoldProps) {
  const { children, overlay, toolbar } = props;
  const usesTabToolbar = useTabToolbar(toolbar, props.profile === 'tab' || props.profile === 'settings');
  const { colors, resolvedSurfaceStyle } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { backdropRef, nativeTarget } = useFocusedBackdrop();
  const ScrollBackdrop = nativeTarget ? BlurTargetView : View;
  const glass = resolvedSurfaceStyle === 'glass';
  // The real content must scroll behind the Liquid toolbar. The opted-in
  // summary compensates for toolbar clearance with a native-driven transform.
  const detailSticky = props.profile === 'detail' && props.stickySummary === true;
  const DetailScrollView = detailSticky ? Animated.ScrollView : ScrollView;

  const content = props.profile === 'editor' ? (
    <EditorViewport scrollEnabled={props.scrollEnabled} keyboardEnabled={props.keyboardEnabled} reduceMotion={props.reduceMotion} keyboardDock={props.keyboardDock}
      keyboardDockTouches={props.keyboardDockTouches} onKeyboardDockDrag={props.onKeyboardDockDrag}>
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
    <DetailScrollView style={styles.screen} contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets={false}
      removeClippedSubviews={detailSticky ? false : undefined}
      onScroll={props.onDetailScroll} scrollEventThrottle={props.onDetailScroll ? 16 : undefined}
      contentContainerStyle={[styles.detailContent, {
        paddingHorizontal: props.fullWidthContent ? 0 : layout.screenHorizontalPadding,
        paddingTop: topBar.height + insets.top + settingsLayoutTokens.screenTopGap,
        paddingBottom: insets.bottom + settingsLayoutTokens.screenBottomGap }]}>
      {children}
    </DetailScrollView>
  ) : (
    <ScrollView overScrollMode="never" onScroll={props.onScroll} onScrollBeginDrag={props.onScrollBeginDrag}
      scrollEventThrottle={16} contentContainerStyle={styles.scrollContent}
      alwaysBounceVertical={props.refresh ? true : undefined}
      refreshControl={props.refresh ? <RefreshControl {...props.refresh}
        progressViewOffset={topBar.height + insets.top} tintColor={colors.accent}
        colors={[colors.accent]} progressBackgroundColor={colors.surface} /> : undefined}>
      {/* Native refresh owns the pull gesture on opted-in settings screens. */}
      <Animated.View {...(props.refresh ? undefined : props.panHandlers)} onTouchStart={props.onContentTouchStart}
        style={[styles.settingsContent, { transform: [{ translateY: props.refresh || props.reduceMotion ? 0 : props.pullOffset }] },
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
    {!usesTabToolbar && <View style={styles.topBar}><TopBar {...toolbar} /></View>}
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
