import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { layout, resolveSheetHorizontalPadding, settingsRow, surfaceShape, typographyTokens } from '../../shared/theme/tokens';
import { SurfaceBackground } from '../../shared/ui/surface-background';
import type { useAddAccount } from './use-add-account';
import { BankModeEditor } from './bank-payment-modes';
import { CardDayChoices } from './credit-card-fields';
import { CalendarDateChoices } from './calendar-date-choices';

type PickerProps = Pick<ReturnType<typeof useAddAccount>, 'sheetVisible' | 'choices' | 'modeEditor' | 'dayPicker' | 'calendarPicker' | 'reduceMotion' | 'status' | 'onRetry' | 'onDismissSheet'>;

export function AccountSetupSheet({ sheetVisible, choices, modeEditor, dayPicker, calendarPicker, reduceMotion, status, onRetry, onDismissSheet }: PickerProps) {
  const { colors, resolvedSurfaceStyle, fontStyle } = useAppTheme();
  const insets = useSafeAreaInsets();
  const glass = resolvedSurfaceStyle === 'glass';
  const title = modeEditor?.title ?? dayPicker?.title ?? calendarPicker?.title ?? 'Choose Account Group';
  return <Modal visible={sheetVisible} transparent animationType={reduceMotion ? 'none' : 'fade'}
    onRequestClose={onDismissSheet} statusBarTranslucent navigationBarTranslucent>
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.overlay, { backgroundColor: glass ? colors.sheetBackdropLiquid : colors.sheetBackdropSolid }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={'Close ' + title} disabled={!sheetVisible} onPress={onDismissSheet} style={StyleSheet.absoluteFill} />
      <View accessibilityViewIsModal onAccessibilityEscape={onDismissSheet} style={[styles.sheet, {
        backgroundColor: glass ? 'transparent' : colors.canvas, marginTop: insets.top + 16,
        ...resolveSheetHorizontalPadding(insets), paddingBottom: Math.max(20, insets.bottom),
      }]}>
        {glass && <SurfaceBackground variant="sheet" />}
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[styles.title, fontStyle('600'), { color: colors.textPrimary }]}>{title}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={modeEditor ? 'Cancel payment mode' : dayPicker ? 'Dismiss day picker' : calendarPicker ? 'Dismiss date picker' : 'Dismiss account group picker'} disabled={!sheetVisible} onPress={onDismissSheet} style={styles.done}>
            <Text style={[typographyTokens.button, fontStyle('600'), { color: colors.accent }]}>{modeEditor ? 'Cancel' : 'Done'}</Text>
          </Pressable>
        </View>
        <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {modeEditor ? <BankModeEditor {...modeEditor} /> : dayPicker ? <CardDayChoices {...dayPicker} /> : calendarPicker ? <CalendarDateChoices {...calendarPicker} /> : <>
          {status && <Text accessibilityLiveRegion="polite" style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }]}>{status}</Text>}
          {onRetry && <Pressable accessibilityRole="button" disabled={!sheetVisible} onPress={onRetry} style={styles.done}>
            <Text style={[typographyTokens.button, fontStyle('600'), { color: colors.accent }]}>Retry</Text>
          </Pressable>}
          {choices.map(({ id, label, detail, selected, disabled, unavailable, onSelect }) =>
            <Pressable key={id} accessibilityRole="radio" accessibilityLabel={label + ', ' + detail + (unavailable ? ', Not available yet' : '')}
              accessibilityState={{ checked: selected, disabled }} disabled={disabled} onPress={onSelect}
              style={({ pressed }) => [styles.row, (pressed || disabled) && styles.muted]}>
              <SurfaceBackground />
              <View style={styles.labelGroup}>
                <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>{label}</Text>
                <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>{unavailable ? 'Not available yet' : detail}</Text>
              </View>
              <View style={[styles.radio, { borderColor: selected ? colors.accent : colors.textSecondary }]}>
                {selected && <View style={[styles.dot, { backgroundColor: colors.accent }]} />}
              </View>
            </Pressable>)}
          </>}
        </ScrollView>
      </View>
    </KeyboardAvoidingView>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '85%', borderTopLeftRadius: surfaceShape.cornerRadius, borderTopRightRadius: surfaceShape.cornerRadius, overflow: 'hidden' },
  header: { minHeight: settingsRow.minHeight, flexDirection: 'row', alignItems: 'center', gap: settingsRow.columnGap },
  title: { flex: 1, ...typographyTokens.sheetTitle },
  done: { minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center' },
  content: { gap: 8, paddingBottom: 8 },
  row: { minHeight: settingsRow.minHeight, paddingHorizontal: layout.cardHorizontalPadding,
    paddingVertical: settingsRow.selectionPaddingVertical, flexDirection: 'row', alignItems: 'center',
    gap: settingsRow.columnGap, borderRadius: surfaceShape.cornerRadius, overflow: 'hidden' },
  labelGroup: { flex: 1, gap: settingsRow.compactLabelGap },
  radio: { width: 22, height: 22, borderWidth: 1.5, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 12, height: 12, borderRadius: 6 },
  muted: { opacity: 0.6 },
});
