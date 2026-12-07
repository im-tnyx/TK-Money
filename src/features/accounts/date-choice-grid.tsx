import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, selectionRowTokens, typographyTokens } from '../../shared/theme/tokens';
import { useDateChoiceGridLayout } from './use-date-choice-grid-layout';

type DateChoice = { day: number; label: string; accessibilityLabel?: string; selected: boolean; disabled: boolean; onSelect: () => void };

/** Shared civil-date and day-of-month presentation; controllers keep distinct date rules. */
export function DateChoiceGrid({ choices, interactionBlocked = false, viewportWidth }: { choices: readonly DateChoice[]; interactionBlocked?: boolean; viewportWidth?: number }) {
  const { colors, financialFontStyle } = useAppTheme();
  const { minWidth, cellBasis, onGridLayout } = useDateChoiceGridLayout(viewportWidth);
  return <View onLayout={onGridLayout} style={styles.days}>
    {choices.map(({ day, label, accessibilityLabel, selected, disabled, onSelect }) =>
      <Pressable key={day} accessibilityRole="radio" accessibilityLabel={accessibilityLabel ?? 'Day ' + label}
        accessibilityState={{ checked: selected, disabled: disabled || interactionBlocked }} disabled={disabled || interactionBlocked} onPress={onSelect}
        style={({ pressed }) => [styles.day, { minWidth, flexBasis: cellBasis, borderColor: selected ? colors.accent : colors.surfaceBorder,
          borderWidth: selected ? accountFormTokens.date.selectedDayBorderWidth : accountFormTokens.date.dayBorderWidth }, (pressed || disabled) && styles.muted]}>
        <Text style={[typographyTokens.financialAmount, financialFontStyle('600'), { color: selected ? colors.accent : colors.textPrimary }]}>{label}</Text>
      </Pressable>)}
  </View>;
}

const styles = StyleSheet.create({
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: accountFormTokens.date.gridGap, paddingBottom: accountFormTokens.rowGap },
  day: { minHeight: accountFormTokens.touchSize,
    flexGrow: 1, borderRadius: accountFormTokens.date.dayRadius,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: accountFormTokens.date.dayPadding },
  muted: { opacity: selectionRowTokens.dimOpacity },
});
