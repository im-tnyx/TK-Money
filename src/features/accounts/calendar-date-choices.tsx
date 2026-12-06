import { I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, selectionRowTokens, typographyTokens } from '../../shared/theme/tokens';
import { AccountDateValue, AccountFieldRow } from './account-form-fields';
import { DateChoiceGrid } from './date-choice-grid';
import { useCalendarMonthSwipe } from './use-calendar-month-swipe';
import { AccountDisclosureChevron } from './account-disclosure-chevron';
import type { useAddAccount } from './use-add-account';

type CalendarDateFieldProps = { label: string; value: string; expanded: boolean; disabled: boolean; onOpen: () => void; display?: { day: string; suffix: string }; showChevron?: boolean };

export function CalendarDateField({ label, value, expanded, disabled, onOpen, display, showChevron = true }: CalendarDateFieldProps) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityValue={{ text: value }}
    accessibilityState={{ expanded, disabled }} disabled={disabled} onPress={onOpen}
    style={({ pressed }) => (pressed || disabled) && styles.muted}>
    <AccountFieldRow label={label} leading={{ icon: 'calendar_month' }}>
      <AccountDateValue value={display?.day ?? value} suffix={display?.suffix} />
      {showChevron && <AccountDisclosureChevron expanded={expanded} />}
    </AccountFieldRow>
  </Pressable>;
}

type CalendarPicker = NonNullable<ReturnType<typeof useAddAccount>['calendarPicker']>;
export function CalendarDateChoices({ navigation, choices, swipe }: CalendarPicker) {
  const { colors, fontStyle } = useAppTheme();
  const panHandlers = useCalendarMonthSwipe(swipe);
  return <View style={styles.content}>
    <View style={styles.navigationRow}>
      {navigation.map(({ part, label, previousDisabled, nextDisabled, onPrevious, onNext }) =>
      <View key={part} style={[styles.navigation, { flex: part === 'month' ? accountFormTokens.date.monthFlex : accountFormTokens.date.yearFlex }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={'Previous ' + part}
          accessibilityState={{ disabled: previousDisabled }} disabled={previousDisabled} onPress={onPrevious}
          style={({ pressed }) => [styles.arrow, (pressed || previousDisabled) && styles.muted]}>
          <MaterialSymbol name={I18nManager.isRTL ? 'chevron_right' : 'chevron_left'} weight={300} size={accountFormTokens.date.iconSize} color={colors.textPrimary} />
        </Pressable>
        <Text accessibilityLiveRegion="polite" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={accountFormTokens.date.navigationLabelMinimumFontScale}
          style={[styles.navigationLabel, typographyTokens.body, fontStyle('600'), { color: colors.textPrimary }]}>{label}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={'Next ' + part}
          accessibilityState={{ disabled: nextDisabled }} disabled={nextDisabled} onPress={onNext}
          style={({ pressed }) => [styles.arrow, (pressed || nextDisabled) && styles.muted]}>
          <MaterialSymbol name={I18nManager.isRTL ? 'chevron_left' : 'chevron_right'} weight={300} size={accountFormTokens.date.iconSize} color={colors.textPrimary} />
        </Pressable>
      </View>)}
    </View>
    <View {...panHandlers}>
      <DateChoiceGrid choices={choices} />
    </View>
  </View>;
}

const styles = StyleSheet.create({
  content: { gap: accountFormTokens.rowGap, paddingBottom: accountFormTokens.rowGap },
  navigationRow: { flexDirection: 'row', alignItems: 'center', gap: accountFormTokens.date.navigationGap },
  navigation: { minWidth: 0, flexDirection: 'row', alignItems: 'center' },
  navigationLabel: { flex: 1, minWidth: 0, textAlign: 'center' },
  arrow: { minWidth: accountFormTokens.touchSize, minHeight: accountFormTokens.touchSize, alignItems: 'center', justifyContent: 'center' },
  muted: { opacity: selectionRowTokens.dimOpacity },
});
