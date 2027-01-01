import type { PropsWithChildren, ReactNode } from 'react';
import { Animated, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '../theme/theme-provider';
import { sheetTokens, typographyTokens } from '../theme/tokens';
import { dispatchSheetDismissal, isSheetDismissBlocked, resolveBottomSheetInsets } from './bottom-sheet-policy';
import { Button } from './button';
import { useBottomSheetKeyboard } from './use-bottom-sheet-keyboard';
import { SurfaceBackground } from './surface-background';
import { resolveSurfaceChrome } from '../theme/surface-material';

export type BottomSheetProps = PropsWithChildren<{
  visible: boolean;
  /** Keep the host mounted; callers decide whether an inactive body is retained. */
  contentMounted?: boolean;
  title: string;
  /** Optional decorative leading content; existing title-only sheets keep their layout. */
  titleLeading?: ReactNode;
  backdropLabel: string;
  dismissLabel?: string;
  dismissAccessibilityLabel?: string;
  dismissDisabled?: boolean;
  onDismiss?: () => void;
  onPressDismiss?: () => void;
  reduceMotion: boolean;
  keyboardAvoiding?: boolean;
  /** Primary actions stay outside the scroll body. Edge-to-edge material abuts the scroll viewport without an external gap. */
  footer?: ReactNode;
  footerPresentation?: 'inset' | 'edge-to-edge';
  headerGap?: keyof typeof sheetTokens.headerGaps;
  contentGap?: keyof typeof sheetTokens.contentGaps;
  footerSpacing?: 'standard' | 'roomy';
  actionPresentation?: 'center' | 'end' | 'right-text' | 'ghost';
}>;

/** Controlled material shell only. The feature owns visibility, content and write admission. */
export function BottomSheet({
  visible, contentMounted = true, title, titleLeading, backdropLabel, dismissLabel = 'Done',
  dismissAccessibilityLabel, dismissDisabled = false, onDismiss, onPressDismiss,
  reduceMotion, keyboardAvoiding = false, headerGap = 'standard', contentGap = 'standard',
  actionPresentation = 'end', footerSpacing = 'standard', footerPresentation = 'inset', footer, children,
}: BottomSheetProps) {
  const { colors, resolvedSurfaceStyle, fontStyle } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { glass, backdropRole } = resolveSurfaceChrome(resolvedSurfaceStyle);
  const { overlap: keyboardOverlap, androidOffset, androidKeyboardProgress, onAndroidHostLayout } = useBottomSheetKeyboard(visible && keyboardAvoiding, reduceMotion);
  const keyboardOpen = keyboardOverlap > 0;
  const edgeFooter = footerPresentation === 'edge-to-edge' && !!footer;
  const contentInsets = resolveBottomSheetInsets(insets, keyboardOpen);
  const edgeContentGutter = { marginLeft: contentInsets.paddingLeft, marginRight: contentInsets.paddingRight };
  const androidKeyboardAware = Platform.OS === 'android' && keyboardAvoiding;
  const androidBottomPadding = androidKeyboardProgress.interpolate({ inputRange: [0, 1],
    outputRange: [resolveBottomSheetInsets(insets, false).paddingBottom, resolveBottomSheetInsets(insets, true).paddingBottom] });
  const blocked = isSheetDismissBlocked(visible, dismissDisabled);
  const requestDismiss = () => dispatchSheetDismissal(visible, dismissDisabled, onDismiss);
  const pressDismiss = () => dispatchSheetDismissal(visible, dismissDisabled, onPressDismiss ?? onDismiss);
  const overlayStyle = [styles.overlay, { backgroundColor: colors[backdropRole] }];
  const panel = <>
    <Pressable accessibilityRole="button" accessibilityLabel={backdropLabel}
      accessibilityState={{ disabled: blocked }} disabled={blocked} onPress={pressDismiss} style={StyleSheet.absoluteFill} />
    <Animated.View accessibilityViewIsModal onAccessibilityEscape={requestDismiss} style={[styles.sheet, {
      backgroundColor: glass ? 'transparent' : colors.canvas, ...resolveBottomSheetInsets(insets, keyboardOpen),
    }, !edgeFooter && androidKeyboardAware && { paddingBottom: androidBottomPadding }, edgeFooter && styles.edgeSheet]}>
      {glass && <SurfaceBackground variant="sheet" />}
      <View style={[styles.header, { gap: sheetTokens.headerGaps[headerGap] }, edgeFooter && edgeContentGutter]}>
        {titleLeading}
        <Text accessibilityRole="header" style={[styles.title, fontStyle('600'), { color: colors.textPrimary }]}>{title}</Text>
        {actionPresentation === 'ghost'
          ? <Button label={dismissLabel} accessibilityLabel={dismissAccessibilityLabel} variant="ghost" size="md" width="auto" disabled={blocked} onPress={pressDismiss} />
          : <Pressable accessibilityRole="button" accessibilityLabel={dismissAccessibilityLabel}
            accessibilityState={{ disabled: blocked }} disabled={blocked} onPress={pressDismiss}
            style={({ pressed }) => [styles.action, actionPresentation === 'center' && styles.actionCenter,
              actionPresentation === 'end' && styles.actionEnd, pressed && actionPresentation !== 'center' && styles.pressed]}>
            <Text style={[typographyTokens.button, fontStyle('600'), { color: colors.accent },
              actionPresentation === 'right-text' && styles.rightText]}>{dismissLabel}</Text>
          </Pressable>}
      </View>
      <ScrollView bounces={false} keyboardShouldPersistTaps={keyboardAvoiding ? 'handled' : undefined}
        style={[styles.scroll, edgeFooter && edgeContentGutter]} contentContainerStyle={[{
          gap: sheetTokens.contentGaps[contentGap],
          paddingBottom: footer || keyboardOpen ? 0 : sheetTokens.contentBottomPadding,
        }, edgeFooter && styles.edgeScrollContent]}>
        {children}
      </ScrollView>
      {edgeFooter ? <Animated.View style={[styles.edgeFooter, {
        paddingLeft: insets.left, paddingRight: insets.right,
        paddingBottom: androidKeyboardAware ? androidBottomPadding : contentInsets.paddingBottom,
      }]}>
        <SurfaceBackground variant="card" cardCorners="top" />
        {footer}
      </Animated.View> : footer && <View style={[styles.footer, footerSpacing === 'roomy' && styles.roomyFooter]}>{footer}</View>}
    </Animated.View>
  </>;

  return <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'fade'}
    onRequestClose={requestDismiss} statusBarTranslucent navigationBarTranslucent>
    <View style={overlayStyle}>
      {Platform.OS === 'ios' && keyboardOpen && <View pointerEvents="none" accessible={false}
        style={[styles.keyboardUnderlay, { height: keyboardOverlap, backgroundColor: colors.canvas }]}>
        {glass && <SurfaceBackground variant="sheet" />}
      </View>}
      {contentMounted && (keyboardAvoiding
        ? androidKeyboardAware
          ? <Animated.View onLayout={onAndroidHostLayout} style={[styles.keyboardHost, { paddingBottom: androidOffset }]}>{panel}</Animated.View>
          : <KeyboardAvoidingView behavior="padding" enabled={visible} style={styles.keyboardHost}>{panel}</KeyboardAvoidingView>
        : panel)}
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: sheetTokens.maxHeight, borderTopLeftRadius: sheetTokens.radius, borderTopRightRadius: sheetTokens.radius, overflow: 'hidden', flexShrink: 1 },
  header: { minHeight: sheetTokens.headerMinHeight, flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, ...typographyTokens.sheetTitle },
  action: { minHeight: sheetTokens.actionMinSize, minWidth: sheetTokens.actionMinSize, justifyContent: 'center' },
  actionCenter: { alignItems: 'center' },
  actionEnd: { alignItems: 'flex-end' },
  rightText: { textAlign: 'right' },
  pressed: { opacity: sheetTokens.pressedOpacity },
  scroll: { flexShrink: 1 },
  edgeScrollContent: { paddingBottom: sheetTokens.bottomContentGap },
  edgeSheet: { paddingLeft: 0, paddingRight: 0, paddingBottom: 0 },
  edgeFooter: { flexShrink: 0, borderTopLeftRadius: sheetTokens.radius, borderTopRightRadius: sheetTokens.radius, overflow: 'hidden' },
  footer: { flexShrink: 0, paddingTop: sheetTokens.footerGap },
  roomyFooter: { paddingTop: sheetTokens.roomyFooterGap },
  keyboardHost: { flex: 1, justifyContent: 'flex-end' },
  keyboardUnderlay: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
