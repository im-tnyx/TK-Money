import type { PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppTheme } from '../theme/theme-provider';
import { sheetTokens, typographyTokens } from '../theme/tokens';
import { dispatchSheetDismissal, isSheetDismissBlocked, resolveBottomSheetInsets } from './bottom-sheet-policy';
import { Button } from './button';
import { SurfaceBackground } from './surface-background';

export type BottomSheetProps = PropsWithChildren<{
  visible: boolean;
  /** Keep the host mounted; callers decide whether an inactive body is retained. */
  contentMounted?: boolean;
  title: string;
  backdropLabel: string;
  dismissLabel?: string;
  dismissAccessibilityLabel?: string;
  dismissDisabled?: boolean;
  onDismiss?: () => void;
  onPressDismiss?: () => void;
  reduceMotion: boolean;
  keyboardAvoiding?: boolean;
  headerGap?: keyof typeof sheetTokens.headerGaps;
  contentGap?: keyof typeof sheetTokens.contentGaps;
  actionPresentation?: 'center' | 'end' | 'right-text' | 'ghost';
}>;

/** Controlled material shell only. The feature owns visibility, content and write admission. */
export function BottomSheet({
  visible, contentMounted = true, title, backdropLabel, dismissLabel = 'Done',
  dismissAccessibilityLabel, dismissDisabled = false, onDismiss, onPressDismiss,
  reduceMotion, keyboardAvoiding = false, headerGap = 'standard', contentGap = 'standard',
  actionPresentation = 'end', children,
}: BottomSheetProps) {
  const { colors, resolvedSurfaceStyle, fontStyle } = useAppTheme();
  const insets = useSafeAreaInsets();
  const glass = resolvedSurfaceStyle === 'glass';
  const blocked = isSheetDismissBlocked(visible, dismissDisabled);
  const requestDismiss = () => dispatchSheetDismissal(visible, dismissDisabled, onDismiss);
  const pressDismiss = () => dispatchSheetDismissal(visible, dismissDisabled, onPressDismiss ?? onDismiss);
  const overlayStyle = [styles.overlay, { backgroundColor: glass ? colors.sheetBackdropLiquid : colors.sheetBackdropSolid }];
  const panel = <>
    <Pressable accessibilityRole="button" accessibilityLabel={backdropLabel}
      accessibilityState={{ disabled: blocked }} disabled={blocked} onPress={pressDismiss} style={StyleSheet.absoluteFill} />
    <View accessibilityViewIsModal onAccessibilityEscape={requestDismiss} style={[styles.sheet, {
      backgroundColor: glass ? 'transparent' : colors.canvas, ...resolveBottomSheetInsets(insets),
    }]}>
      {glass && <SurfaceBackground variant="sheet" />}
      <View style={[styles.header, { gap: sheetTokens.headerGaps[headerGap] }]}>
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
        contentContainerStyle={[styles.content, { gap: sheetTokens.contentGaps[contentGap] }]}>
        {children}
      </ScrollView>
    </View>
  </>;

  return <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'fade'}
    onRequestClose={requestDismiss} statusBarTranslucent navigationBarTranslucent>
    {contentMounted && (keyboardAvoiding
      ? <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={overlayStyle}>{panel}</KeyboardAvoidingView>
      : <View style={overlayStyle}>{panel}</View>)}
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: sheetTokens.maxHeight, borderTopLeftRadius: sheetTokens.radius, borderTopRightRadius: sheetTokens.radius, overflow: 'hidden' },
  header: { minHeight: sheetTokens.headerMinHeight, flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, ...typographyTokens.sheetTitle },
  action: { minHeight: sheetTokens.actionMinSize, minWidth: sheetTokens.actionMinSize, justifyContent: 'center' },
  actionCenter: { alignItems: 'center' },
  actionEnd: { alignItems: 'flex-end' },
  rightText: { textAlign: 'right' },
  pressed: { opacity: sheetTokens.pressedOpacity },
  content: { paddingBottom: sheetTokens.contentBottomPadding },
});
