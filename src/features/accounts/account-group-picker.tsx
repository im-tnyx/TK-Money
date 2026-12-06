import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { layout, settingsRow, sheetTokens, surfaceShape, typographyTokens } from '../../shared/theme/tokens';
import { Button } from '../../shared/ui/button';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { SurfaceBackground } from '../../shared/ui/surface-background';
import type { useAddAccount } from './use-add-account';
import { BankModeEditor, BankModeFooter } from './bank-payment-modes';
import { CardDayChoices } from './credit-card-fields';
import { CalendarDateChoices } from './calendar-date-choices';

type PickerProps = Pick<ReturnType<typeof useAddAccount>, 'sheetVisible' | 'choices' | 'modeEditor' | 'dayPicker' | 'calendarPicker' | 'currencyChange' | 'reduceMotion' | 'status' | 'onRetry' | 'onDismissSheet'>;

export function AccountSetupSheet({ sheetVisible, choices, modeEditor, dayPicker, calendarPicker, currencyChange, reduceMotion, status, onRetry, onDismissSheet }: PickerProps) {
  const { colors, fontStyle } = useAppTheme();
  const title = modeEditor?.title ?? dayPicker?.title ?? calendarPicker?.title ?? (currencyChange ? 'Change Currency?' : 'Choose Account Group');
  return <BottomSheet visible={sheetVisible} title={title} backdropLabel={'Close ' + title}
    dismissLabel={modeEditor || currencyChange ? 'Cancel' : 'Done'}
    dismissAccessibilityLabel={modeEditor ? 'Cancel payment mode' : currencyChange ? 'Cancel currency change' : dayPicker ? 'Dismiss day picker' : calendarPicker ? 'Dismiss date picker' : 'Dismiss account group picker'}
    onDismiss={onDismissSheet} reduceMotion={reduceMotion} keyboardAvoiding
    headerGap="compact" actionPresentation="center"
    footer={modeEditor ? <BankModeFooter canApply={modeEditor.canApply} onApply={modeEditor.onApply} />
      : currencyChange ? <Button label="Change Currency" variant="filled" size="lg" width="full" disabled={currencyChange.disabled} onPress={currencyChange.onConfirm} /> : undefined}>
    {modeEditor ? <BankModeEditor {...modeEditor} /> : dayPicker ? <CardDayChoices {...dayPicker} /> : calendarPicker ? <CalendarDateChoices {...calendarPicker} /> : currencyChange ?
      <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>{currencyChange.description}</Text> : <>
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
  </BottomSheet>;
}

const styles = StyleSheet.create({
  done: { minHeight: sheetTokens.actionMinSize, minWidth: sheetTokens.actionMinSize, justifyContent: 'center', alignItems: 'center' },
  row: { minHeight: settingsRow.minHeight, paddingHorizontal: layout.cardHorizontalPadding,
    paddingVertical: settingsRow.selectionPaddingVertical, flexDirection: 'row', alignItems: 'center',
    gap: settingsRow.columnGap, borderRadius: surfaceShape.cornerRadius, overflow: 'hidden' },
  labelGroup: { flex: 1, gap: settingsRow.compactLabelGap },
  radio: { width: 22, height: 22, borderWidth: 1.5, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 12, height: 12, borderRadius: 6 },
  muted: { opacity: 0.6 },
});
