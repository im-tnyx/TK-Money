import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, selectionRowTokens, typographyTokens } from '../../shared/theme/tokens';
import { splitDateChoiceRows } from './date-choice-grid-layout';
import { useDateChoiceGridLayout } from './use-date-choice-grid-layout';

type DateChoice = { day: number; label: string; accessibilityLabel?: string; selected: boolean; disabled: boolean; onSelect: () => void };

/** Shared civil-date and day-of-month presentation; controllers keep distinct date rules. */
export function DateChoiceGrid({ choices, interactionBlocked = false, viewportWidth, period = false }: { choices: readonly DateChoice[]; interactionBlocked?: boolean; viewportWidth?: number; period?: boolean }) {
  const { colors, financialFontStyle } = useAppTheme();
  const { columns, calendarLayout, onGridLayout } = useDateChoiceGridLayout(viewportWidth, period);
  const rows = splitDateChoiceRows(choices, columns, calendarLayout?.rows);
  return <View onLayout={onGridLayout} style={styles.days}>
    {rows.map((row, rowIndex) => <View key={row[0]?.day ?? 'empty-row-' + rowIndex}
      style={[styles.dayRow, calendarLayout && { minHeight: calendarLayout.minRowHeight }]}>
      {row.map(({ day, label, accessibilityLabel, selected, disabled, onSelect }) =>
        <Pressable key={day} accessibilityRole="radio" accessibilityLabel={accessibilityLabel ?? 'Day ' + label}
          accessibilityState={{ checked: selected, disabled: disabled || interactionBlocked }} disabled={disabled || interactionBlocked} onPress={onSelect}
          style={({ pressed }) => [styles.day, { borderColor: selected ? colors.accent : colors.surfaceBorder,
            borderWidth: selected ? accountFormTokens.date.selectedDayBorderWidth : accountFormTokens.date.dayBorderWidth }, (pressed || disabled) && styles.muted]}>
          <Text style={[typographyTokens.financialAmount, financialFontStyle('600'), { color: selected ? colors.accent : colors.textPrimary }]}>{label}</Text>
        </Pressable>)}
      {Array.from({ length: columns - row.length }, (_, index) =>
        <View key={'empty-' + index} pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={[styles.day, styles.emptyDay]} />)}
    </View>)}
  </View>;
}

const styles = StyleSheet.create({
  days: { alignSelf: 'stretch', gap: accountFormTokens.date.gridGap },
  dayRow: { flexDirection: 'row', alignItems: 'stretch', gap: accountFormTokens.date.gridGap },
  day: { minHeight: accountFormTokens.date.dayMinHeight, flex: 1, minWidth: 0, borderRadius: accountFormTokens.date.dayRadius,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: accountFormTokens.date.dayPadding },
  emptyDay: { borderWidth: accountFormTokens.date.dayBorderWidth, borderColor: 'transparent' },
  muted: { opacity: selectionRowTokens.dimOpacity },
});
