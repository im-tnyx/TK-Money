import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { typographyTokens } from '../../shared/theme/tokens';
import type { useAddAccount } from './use-add-account';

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
  content: { gap: 8, paddingBottom: 8 },
  navigation: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  navigationLabel: { flex: 1, textAlign: 'center' },
  arrow: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  day: { minHeight: 44, minWidth: 44, flexBasis: '17%', flexGrow: 1, borderWidth: 1, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  muted: { opacity: 0.6 },
});
