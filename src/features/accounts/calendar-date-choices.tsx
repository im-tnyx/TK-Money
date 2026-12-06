import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, selectionRowTokens, typographyTokens } from '../../shared/theme/tokens';
import { AccountDateValue, AccountFieldRow } from './account-form-fields';
import { DateChoiceGrid } from './date-choice-grid';
import { AccountDisclosureChevron } from './account-disclosure-chevron';
import type { useAddAccount } from './use-add-account';

type CalendarDateFieldProps = { label: string; value: string; expanded: boolean; disabled: boolean; onOpen: () => void };

export function CalendarDateField({ label, value, expanded, disabled, onOpen }: CalendarDateFieldProps) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityValue={{ text: value }}
    accessibilityState={{ expanded, disabled }} disabled={disabled} onPress={onOpen}
    style={({ pressed }) => (pressed || disabled) && styles.muted}>
    <AccountFieldRow label={label} leading={{ icon: 'calendar_month' }}>
      <AccountDateValue value={value} />
      <AccountDisclosureChevron expanded={expanded} />
    </AccountFieldRow>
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
          <Svg accessible={false} width={accountFormTokens.date.iconSize} height={accountFormTokens.date.iconSize} viewBox="0 0 20 20">
            <Path d="M12 4 L6 10 L12 16" fill="none" stroke={colors.textPrimary} strokeWidth={2} />
          </Svg>
        </Pressable>
        <Text accessibilityLiveRegion="polite" style={[styles.navigationLabel, typographyTokens.body, fontStyle('600'), { color: colors.textPrimary }]}>{label}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={'Next ' + part}
          accessibilityState={{ disabled: nextDisabled }} disabled={nextDisabled} onPress={onNext}
          style={({ pressed }) => [styles.arrow, (pressed || nextDisabled) && styles.muted]}>
          <Svg accessible={false} width={accountFormTokens.date.iconSize} height={accountFormTokens.date.iconSize} viewBox="0 0 20 20">
            <Path d="M8 4 L14 10 L8 16" fill="none" stroke={colors.textPrimary} strokeWidth={2} />
          </Svg>
        </Pressable>
      </View>)}
    <DateChoiceGrid choices={choices} />
  </View>;
}

const styles = StyleSheet.create({
  content: { gap: accountFormTokens.rowGap, paddingBottom: accountFormTokens.rowGap },
  navigation: { flexDirection: 'row', alignItems: 'center', gap: accountFormTokens.rowGap },
  navigationLabel: { flex: 1, textAlign: 'center' },
  arrow: { minWidth: accountFormTokens.touchSize, minHeight: accountFormTokens.touchSize, alignItems: 'center', justifyContent: 'center' },
  muted: { opacity: selectionRowTokens.dimOpacity },
});
