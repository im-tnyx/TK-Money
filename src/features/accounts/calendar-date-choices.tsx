import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { typographyTokens } from '../../shared/theme/tokens';
import type { useAddAccount } from './use-add-account';

type CalendarDateFieldProps = { label: string; value: string; disabled: boolean; onOpen: () => void };

export function CalendarDateField({ label, value, disabled, onOpen }: CalendarDateFieldProps) {
  const { colors, fontStyle } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityValue={{ text: value }}
    accessibilityState={{ disabled }} disabled={disabled} onPress={onOpen}
    style={({ pressed }) => [styles.fieldRow, (pressed || disabled) && styles.muted]}>
    <Svg accessible={false} width={20} height={20} viewBox="0 0 24 24">
      <Path d="M3 5 H21 V21 H3 Z M7 3 V7 M17 3 V7 M3 10 H21" fill="none" stroke={colors.textSecondary} strokeWidth={1.7} strokeLinejoin="round" />
    </Svg>
    <Text style={[styles.fieldLabel, typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>{label}</Text>
    <Text style={[styles.fieldValue, typographyTokens.secondary, fontStyle('600'), { color: colors.textPrimary }]}>{value}</Text>
    <Svg accessible={false} width={16} height={16} viewBox="0 0 20 20">
      <Path d="M4 7 L10 13 L16 7" fill="none" stroke={colors.textSecondary} strokeWidth={2} />
    </Svg>
  </Pressable>;
}

type CalendarPicker = NonNullable<ReturnType<typeof useAddAccount>['calendarPicker']>;
export function CalendarDateChoices({ navigation, choices }: CalendarPicker) {
  const { colors, fontStyle } = useAppTheme();
  return <View style={styles.content}>
    {navigation.map(({ part, label, previousDisabled, nextDisabled, onPrevious, onNext }) =>
      <View key={part} style={styles.navigation}>
        <Pressable accessibilityRole="button" accessibilityLabel={'Previous ' + part}
          accessibilityState={{ disabled: previousDisabled }} disabled={previousDisabled} onPress={onPrevious}
          style={({ pressed }) => [styles.arrow, (pressed || previousDisabled) && styles.muted]}>
          <Svg accessible={false} width={20} height={20} viewBox="0 0 20 20">
            <Path d="M12 4 L6 10 L12 16" fill="none" stroke={colors.textPrimary} strokeWidth={2} />
          </Svg>
        </Pressable>
        <Text accessibilityLiveRegion="polite" style={[styles.navigationLabel, typographyTokens.body, fontStyle('600'), { color: colors.textPrimary }]}>{label}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={'Next ' + part}
          accessibilityState={{ disabled: nextDisabled }} disabled={nextDisabled} onPress={onNext}
          style={({ pressed }) => [styles.arrow, (pressed || nextDisabled) && styles.muted]}>
          <Svg accessible={false} width={20} height={20} viewBox="0 0 20 20">
            <Path d="M8 4 L14 10 L8 16" fill="none" stroke={colors.textPrimary} strokeWidth={2} />
          </Svg>
        </Pressable>
      </View>)}
    <View style={styles.days}>
      {choices.map(({ day, label, accessibilityLabel, selected, disabled, onSelect }) =>
        <Pressable key={day} accessibilityRole="radio" accessibilityLabel={accessibilityLabel}
          accessibilityState={{ checked: selected, disabled }} disabled={disabled} onPress={onSelect}
          style={({ pressed }) => [styles.day, { borderColor: selected ? colors.accent : colors.surfaceBorder }, (pressed || disabled) && styles.muted]}>
          <Text style={[typographyTokens.financialAmount, fontStyle('600'), { color: selected ? colors.accent : colors.textPrimary }]}>{label}</Text>
        </Pressable>)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  fieldRow: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8 },
  fieldLabel: { flex: 1, flexShrink: 1 },
  fieldValue: { flexShrink: 1, textAlign: 'right' },
  content: { gap: 8, paddingBottom: 8 },
  navigation: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  navigationLabel: { flex: 1, textAlign: 'center' },
  arrow: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  day: { minHeight: 44, minWidth: 44, flexBasis: '17%', flexGrow: 1, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  muted: { opacity: 0.6 },
});
