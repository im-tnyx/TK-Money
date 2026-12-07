import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, selectionRowTokens, typographyTokens } from '../../shared/theme/tokens';

type DateChoice = { day: number; label: string; accessibilityLabel?: string; selected: boolean; disabled: boolean; onSelect: () => void };

/** Shared civil-date and day-of-month presentation; controllers keep distinct date rules. */
export function DateChoiceGrid({ choices, interactionBlocked = false }: { choices: readonly DateChoice[]; interactionBlocked?: boolean }) {
  const { colors, financialFontStyle } = useAppTheme();
  return <View style={styles.days}>
    {choices.map(({ day, label, accessibilityLabel, selected, disabled, onSelect }) =>
      <Pressable key={day} accessibilityRole="radio" accessibilityLabel={accessibilityLabel ?? 'Day ' + label}
        accessibilityState={{ checked: selected, disabled: disabled || interactionBlocked }} disabled={disabled || interactionBlocked} onPress={onSelect}
        style={({ pressed }) => [styles.day, { borderColor: selected ? colors.accent : colors.surfaceBorder,
          borderWidth: selected ? accountFormTokens.date.selectedDayBorderWidth : accountFormTokens.date.dayBorderWidth }, (pressed || disabled) && styles.muted]}>
        <Text style={[typographyTokens.financialAmount, financialFontStyle('600'), { color: selected ? colors.accent : colors.textPrimary }]}>{label}</Text>
      </Pressable>)}
  </View>;
}

const styles = StyleSheet.create({
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: accountFormTokens.date.gridGap, paddingBottom: accountFormTokens.rowGap },
  day: { minHeight: accountFormTokens.touchSize, minWidth: accountFormTokens.touchSize, flexBasis: accountFormTokens.date.dayBasis,
    flexGrow: 1, borderRadius: accountFormTokens.date.dayRadius,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: accountFormTokens.date.dayPadding },
  muted: { opacity: selectionRowTokens.dimOpacity },
});
