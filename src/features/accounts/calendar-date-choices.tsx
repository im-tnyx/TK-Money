import { Animated, I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';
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
export function CalendarDateChoices({ navigation, choices, previousChoices, nextChoices, swipe }: CalendarPicker) {
  const { colors, fontStyle } = useAppTheme();
  const { panHandlers, onViewportLayout, translateX, width, busy, navigateMonth, previousOffset, nextOffset } = useCalendarMonthSwipe(swipe);
  return <View style={styles.content}>
    <View style={styles.navigationRow}>
      {navigation.map(({ part, label, accessibilityLabel, previousDisabled, nextDisabled, onPrevious, onNext }) =>
      <View key={part} style={styles.navigation}>
        <Pressable accessibilityRole="button" accessibilityLabel={'Previous ' + part}
          accessibilityState={{ disabled: previousDisabled || busy }} disabled={previousDisabled || busy} onPress={part === 'month' ? () => navigateMonth(-1) : onPrevious}
          style={({ pressed }) => [styles.arrow, (pressed || previousDisabled) && styles.muted]}>
          <MaterialSymbol name={I18nManager.isRTL ? 'chevron_right' : 'chevron_left'} weight={300} size={accountFormTokens.date.iconSize} color={colors.textPrimary} />
        </Pressable>
        <Text accessibilityLabel={accessibilityLabel} accessibilityLiveRegion="polite" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={accountFormTokens.date.navigationLabelMinimumFontScale}
          style={[styles.navigationLabel, typographyTokens.body, fontStyle('600'), { color: colors.textPrimary }]}>{label}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={'Next ' + part}
          accessibilityState={{ disabled: nextDisabled || busy }} disabled={nextDisabled || busy} onPress={part === 'month' ? () => navigateMonth(1) : onNext}
          style={({ pressed }) => [styles.arrow, (pressed || nextDisabled) && styles.muted]}>
          <MaterialSymbol name={I18nManager.isRTL ? 'chevron_left' : 'chevron_right'} weight={300} size={accountFormTokens.date.iconSize} color={colors.textPrimary} />
        </Pressable>
      </View>)}
    </View>
    <View {...panHandlers} onLayout={onViewportLayout} style={styles.viewport}>
      <Animated.View style={{ transform: [{ translateX }] }}>
        <DateChoiceGrid choices={choices} interactionBlocked={busy} viewportWidth={width} />
        {width > 0 && previousChoices && <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={[styles.neighbor, { transform: [{ translateX: previousOffset }] }]}>
          <DateChoiceGrid choices={previousChoices} interactionBlocked viewportWidth={width} />
        </View>}
        {width > 0 && nextChoices && <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={[styles.neighbor, { transform: [{ translateX: nextOffset }] }]}>
          <DateChoiceGrid choices={nextChoices} interactionBlocked viewportWidth={width} />
        </View>}
      </Animated.View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  content: { alignSelf: 'stretch', gap: accountFormTokens.rowGap },
  viewport: { alignSelf: 'stretch', overflow: 'hidden' },
  neighbor: { position: 'absolute', top: 0, left: 0, right: 0 },
  navigationRow: { flexDirection: 'row', alignItems: 'center', gap: accountFormTokens.date.navigationGap },
  navigation: { flex: accountFormTokens.date.navigationFlex, minWidth: 0, flexDirection: 'row', alignItems: 'center' },
  navigationLabel: { flex: 1, minWidth: 0, textAlign: 'center' },
  arrow: { minWidth: accountFormTokens.touchSize, minHeight: accountFormTokens.touchSize, alignItems: 'center', justifyContent: 'center' },
  muted: { opacity: selectionRowTokens.dimOpacity },
});
