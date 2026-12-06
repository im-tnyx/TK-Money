import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import { MAX_CUSTOM_GROUP_NAME_LENGTH } from '../../shared/account-groups/custom-account-groups';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { resolveSheetHorizontalPadding, settingsRow, surfaceShape, typographyTokens } from '../../shared/theme/tokens';
import { SurfaceBackground } from '../../shared/ui/surface-background';
import type { useAccountGroups } from './use-account-groups';

type Sheet = ReturnType<typeof useAccountGroups>['sheet'];

export function CustomGroupSheet({ sheet }: { sheet: Sheet }) {
  const { colors, fontStyle, resolvedSurfaceStyle } = useAppTheme();
  const reduceMotion = useReduceMotion();
  const insets = useSafeAreaInsets();
  const glass = resolvedSurfaceStyle === 'glass';
  const disabled = !sheet || sheet.isSaving;
  const deleting = sheet?.kind === 'delete';

  return <Modal visible={sheet !== null} transparent animationType={reduceMotion ? 'none' : 'fade'}
    onRequestClose={sheet?.onDismiss} statusBarTranslucent navigationBarTranslucent>
    {sheet && <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.overlay, { backgroundColor: glass ? colors.sheetBackdropLiquid : colors.sheetBackdropSolid }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss account group editor"
        accessibilityState={{ disabled }} disabled={disabled} onPress={sheet.onDismiss} style={StyleSheet.absoluteFill} />
      <View accessibilityViewIsModal onAccessibilityEscape={sheet.onDismiss} style={[styles.sheet, {
        backgroundColor: glass ? 'transparent' : colors.canvas, marginTop: insets.top + 16,
        ...resolveSheetHorizontalPadding(insets), paddingBottom: Math.max(20, insets.bottom),
      }]}>
        {glass && <SurfaceBackground variant="sheet" />}
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[styles.title, fontStyle('600'), { color: colors.textPrimary }]}>{sheet.title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel" accessibilityState={{ disabled }}
            disabled={disabled} onPress={sheet.onDismiss} style={styles.cancel}>
            <Text style={[typographyTokens.button, fontStyle('600'), { color: colors.accent }]}>Cancel</Text>
          </Pressable>
        </View>
        <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {deleting ? <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>
            Delete the custom label "{sheet.name}"? This does not delete any financial accounts.
          </Text> : <>
            <TextInput key={sheet.key} accessibilityLabel="Group Name" accessibilityState={{ disabled }} editable={!disabled}
              value={sheet.name} onChangeText={sheet.onName} autoCapitalize="words" autoCorrect={false} multiline={false}
              maxLength={MAX_CUSTOM_GROUP_NAME_LENGTH} placeholder="Group Name" placeholderTextColor={colors.textSecondary}
              style={[styles.input, typographyTokens.body, fontStyle('400'), { color: colors.textPrimary, borderColor: colors.surfaceBorder }]} />
            <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>
              Custom groups are display labels only, not financial account types.
            </Text>
          </>}
          {sheet.error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
            style={[typographyTokens.secondary, fontStyle('400'), { color: colors.destructive }]}>{sheet.error}</Text>}
          <Pressable accessibilityRole="button" accessibilityLabel={deleting ? 'Confirm delete custom group' : 'Save custom group'}
            accessibilityState={{ disabled, busy: sheet.isSaving }} disabled={disabled} onPress={sheet.onSave}
            style={({ pressed }) => [styles.action, { borderColor: deleting ? colors.destructive : colors.accent }, (pressed || disabled) && styles.muted]}>
            <Text style={[typographyTokens.button, fontStyle('600'), { color: deleting ? colors.destructive : colors.accent }]}>
              {sheet.isSaving ? 'Saving…' : deleting ? 'Delete' : 'Save'}
            </Text>
          </Pressable>
        </ScrollView>
      </View>
    </KeyboardAvoidingView>}
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '85%', borderTopLeftRadius: surfaceShape.cornerRadius, borderTopRightRadius: surfaceShape.cornerRadius, overflow: 'hidden' },
  header: { minHeight: settingsRow.minHeight, flexDirection: 'row', alignItems: 'center', gap: settingsRow.columnGap },
  title: { flex: 1, ...typographyTokens.sheetTitle },
  cancel: { minWidth: 48, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  content: { gap: 12, paddingBottom: 8 },
  input: { minHeight: 48, borderWidth: StyleSheet.hairlineWidth, borderRadius: surfaceShape.cornerRadius, paddingHorizontal: 12, paddingVertical: 8 },
  action: { minHeight: 48, borderWidth: StyleSheet.hairlineWidth, borderRadius: surfaceShape.cornerRadius, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12 },
  muted: { opacity: 0.65 },
});
