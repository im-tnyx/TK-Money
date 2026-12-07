import { Animated, I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import { SurfaceBackground } from '../../shared/ui/surface-background';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, selectionBorder, selectionRowTokens, typographyTokens } from '../../shared/theme/tokens';
import { AccountDateValue, AccountFieldRow } from './account-form-fields';
import { DateChoiceGrid } from './date-choice-grid';
import { useCalendarPageSwipe } from './use-calendar-month-swipe';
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
export function CalendarDateChoices({ mode, yearRange, pagePart, onMode, navigation, choices, previousChoices, nextChoices, swipe }: CalendarPicker) {
  const { colors, fontStyle } = useAppTheme();
  const { panHandlers, onViewportLayout, translateX, width, busy, navigatePage, previousOffset, nextOffset } = useCalendarPageSwipe(swipe);
  const modeDisabled = busy || !swipe.enabled;
  const period = mode !== 'date';
  const modeBorder = (selected: boolean) => ({ borderColor: selected ? colors.accent : colors.surfaceBorder,
    borderWidth: selected ? selectionBorder.selected : selectionBorder.unselected });
  return <View style={styles.content}>
    <View style={styles.navigationRow}>
      <Pressable accessibilityRole="button" accessibilityLabel="Show dates" accessibilityState={{ selected: mode === 'date', disabled: modeDisabled }}
        disabled={modeDisabled} onPress={() => onMode('date')} style={({ pressed }) => [styles.arrow, pressed && styles.muted]}>
        <View pointerEvents="none" style={[styles.modeOutline, styles.dateModeCircle, modeBorder(mode === 'date')]}>
          <SurfaceBackground variant="card" />
          <MaterialSymbol name="calendar_month" weight={200} size={accountFormTokens.date.iconSize} color={mode === 'date' ? colors.accent : colors.textPrimary} />
        </View>
      </Pressable>
      {navigation.map(({ part, label, accessibilityLabel, previousDisabled, nextDisabled, onPrevious, onNext }) =>
      <View key={part} style={styles.navigation}>
        <Pressable accessibilityRole="button" accessibilityLabel={'Previous ' + (mode === 'year' && part === 'year' ? 'year page' : part)}
          accessibilityState={{ disabled: previousDisabled || busy }} disabled={previousDisabled || busy} onPress={part === pagePart ? () => navigatePage(-1) : onPrevious}
          style={({ pressed }) => [styles.arrow, styles.previousArrow, (pressed || previousDisabled) && styles.muted]}>
          <MaterialSymbol name={I18nManager.isRTL ? 'chevron_right' : 'chevron_left'} weight={300} size={accountFormTokens.date.arrowIconSize} color={colors.textPrimary} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={'Choose ' + part + ', ' + accessibilityLabel}
          accessibilityHint={part === 'year' && yearRange ? 'Visible years ' + yearRange : undefined}
          accessibilityState={{ selected: mode === part, disabled: modeDisabled }} disabled={modeDisabled} onPress={() => onMode(part)}
          style={({ pressed }) => [styles.navigationLabel, pressed && styles.muted]}>
          <View pointerEvents="none" style={[styles.modeOutline, styles.modePill, modeBorder(mode === part)]}>
            <SurfaceBackground variant="card" />
            <Text accessibilityLiveRegion="polite" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={accountFormTokens.date.navigationLabelMinimumFontScale}
              style={[styles.navigationText, typographyTokens.body, fontStyle('600'), { color: mode === part ? colors.accent : colors.textPrimary }]}>{label}</Text>
          </View>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={'Next ' + (mode === 'year' && part === 'year' ? 'year page' : part)}
          accessibilityState={{ disabled: nextDisabled || busy }} disabled={nextDisabled || busy} onPress={part === pagePart ? () => navigatePage(1) : onNext}
          style={({ pressed }) => [styles.arrow, styles.nextArrow, (pressed || nextDisabled) && styles.muted]}>
          <MaterialSymbol name={I18nManager.isRTL ? 'chevron_left' : 'chevron_right'} weight={300} size={accountFormTokens.date.arrowIconSize} color={colors.textPrimary} />
        </Pressable>
      </View>)}
    </View>
    <View {...panHandlers} onLayout={onViewportLayout} style={styles.viewport}>
      <Animated.View style={{ transform: [{ translateX }] }}>
        <DateChoiceGrid choices={choices} interactionBlocked={busy} viewportWidth={width} period={period} />
        {width > 0 && previousChoices && <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={[styles.neighbor, { transform: [{ translateX: previousOffset }] }]}>
          <DateChoiceGrid choices={previousChoices} interactionBlocked viewportWidth={width} period={period} />
        </View>}
        {width > 0 && nextChoices && <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={[styles.neighbor, { transform: [{ translateX: nextOffset }] }]}>
          <DateChoiceGrid choices={nextChoices} interactionBlocked viewportWidth={width} period={period} />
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
  navigationLabel: { flex: 1, minWidth: 0, minHeight: accountFormTokens.touchSize, justifyContent: 'center' },
  navigationText: { minWidth: 0, textAlign: 'center' },
  modeOutline: { minHeight: accountFormTokens.date.modeVisualSize, borderRadius: accountFormTokens.date.modeRadius, justifyContent: 'center', overflow: 'hidden' },
  dateModeCircle: { width: accountFormTokens.date.modeVisualSize, height: accountFormTokens.date.modeVisualSize, alignItems: 'center' },
  modePill: { alignSelf: 'stretch', minWidth: 0 },
  arrow: { minWidth: accountFormTokens.touchSize, minHeight: accountFormTokens.touchSize, alignItems: 'center', justifyContent: 'center' },
  // Keep separate 44dp touch targets; align the glyphs toward their pill using logical edges.
  previousArrow: { alignItems: 'flex-end', paddingEnd: accountFormTokens.date.arrowInset },
  nextArrow: { alignItems: 'flex-start', paddingStart: accountFormTokens.date.arrowInset },
  muted: { opacity: selectionRowTokens.dimOpacity },
});
