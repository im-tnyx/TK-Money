import type { ReactNode } from 'react';
import { Animated, I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import { SelectionModeSurface } from '../../shared/ui/selection-mode-surface';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, selectionRowTokens, typographyTokens } from '../../shared/theme/tokens';
import { AccountDateValue, AccountFieldRow } from './account-form-fields';
import { DateChoiceGrid } from './date-choice-grid';
import { useCalendarLabelLayout, useCalendarPageSwipe, useCalendarTrackTranslation } from './use-calendar-month-swipe';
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
type CalendarTrack = ReturnType<typeof useCalendarPageSwipe>;

/** The same stable page slots drive both grid and header labels. A neighbor
 * becomes the current page without replacing its key or visual coordinate. */
function CalendarPageTrack<T>({ track, width, previous, value, next, stationary = false, render }: {
  track: CalendarTrack; width: number; previous: T | null; value: T; next: T | null;
  stationary?: boolean; render: (value: T, current: boolean) => ReactNode;
}) {
  const translateX = useCalendarTrackTranslation(track.position, width);
  const frames = [
    { page: track.page - 1, offset: track.previousOffset, value: previous, current: false },
    { page: track.page, offset: track.currentOffset, value, current: true },
    { page: track.page + 1, offset: track.nextOffset, value: next, current: false },
  ];
  return <Animated.View style={{ transform: [{ translateX: stationary ? 0 : translateX }] }}>
    {frames.map(frame => {
      if (frame.value === null || (!frame.current && (stationary || width <= 0))) return null;
      return <View key={frame.page} pointerEvents={frame.current ? 'auto' : 'none'} accessible={false}
        accessibilityElementsHidden={!frame.current} importantForAccessibility={frame.current ? 'auto' : 'no-hide-descendants'}
        style={[!frame.current && styles.neighbor, { transform: [{ translateX: stationary ? 0 : frame.offset * width }] }]}>
        {render(frame.value, frame.current)}
      </View>;
    })}
  </Animated.View>;
}

function CalendarNavigationValue({ track, label, previousLabel, nextLabel, selected }: {
  track: CalendarTrack; label: string; previousLabel: string | null; nextLabel: string | null; selected: boolean;
}) {
  const { colors, fontStyle } = useAppTheme();
  const { width, onLayout } = useCalendarLabelLayout();
  // An unchanged header value (for example the selected year while browsing
  // year pages) remains still. Only changing values slide with the grid.
  const stationary = (previousLabel === null || previousLabel === label) && (nextLabel === null || nextLabel === label);
  return <View onLayout={onLayout} style={styles.viewport}>
    <CalendarPageTrack track={track} width={width} previous={previousLabel} value={label} next={nextLabel} stationary={stationary}
      render={(value, current) => <Text accessibilityLiveRegion={current ? 'polite' : 'none'} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={accountFormTokens.date.navigationLabelMinimumFontScale}
        style={[styles.navigationText, typographyTokens.body, fontStyle('600'), { color: selected ? colors.accent : colors.textPrimary }]}>{value}</Text>} />
  </View>;
}

export function CalendarDateChoices(props: CalendarPicker) {
  return <CalendarDatePages key={props.swipe.trackKey} {...props} />;
}

function CalendarDatePages({ mode, yearRange, pagePart, onMode, navigation, choices, previousChoices, nextChoices, swipe }: CalendarPicker) {
  const { colors } = useAppTheme();
  const track = useCalendarPageSwipe(swipe);
  const { panHandlers, onViewportLayout, width, busy, navigatePage } = track;
  const modeDisabled = busy || !swipe.enabled;
  const period = mode !== 'date';
  return <View style={styles.content}>
    <View style={styles.navigationRow}>
      <Pressable accessibilityRole="button" accessibilityLabel="Show dates" accessibilityState={{ selected: mode === 'date', disabled: modeDisabled }}
        disabled={modeDisabled} onPress={() => onMode('date')} style={({ pressed }) => [styles.arrow, pressed && styles.muted]}>
        <SelectionModeSurface shape="circle" selected={mode === 'date'}>
          <MaterialSymbol name="calendar_month" weight={200} size={accountFormTokens.date.iconSize} color={mode === 'date' ? colors.accent : colors.textPrimary} />
        </SelectionModeSurface>
      </Pressable>
      {navigation.map(({ part, label, previousLabel, nextLabel, accessibilityLabel, previousDisabled, nextDisabled, onPrevious, onNext }) =>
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
          <SelectionModeSurface shape="pill" selected={mode === part}>
            <CalendarNavigationValue track={track} label={label} previousLabel={previousLabel} nextLabel={nextLabel} selected={mode === part} />
          </SelectionModeSurface>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={'Next ' + (mode === 'year' && part === 'year' ? 'year page' : part)}
          accessibilityState={{ disabled: nextDisabled || busy }} disabled={nextDisabled || busy} onPress={part === pagePart ? () => navigatePage(1) : onNext}
          style={({ pressed }) => [styles.arrow, styles.nextArrow, (pressed || nextDisabled) && styles.muted]}>
          <MaterialSymbol name={I18nManager.isRTL ? 'chevron_left' : 'chevron_right'} weight={300} size={accountFormTokens.date.arrowIconSize} color={colors.textPrimary} />
        </Pressable>
      </View>)}
    </View>
    <View {...panHandlers} onLayout={onViewportLayout} style={styles.viewport}>
      <CalendarPageTrack track={track} width={width} previous={previousChoices} value={choices} next={nextChoices}
        render={(pageChoices, current) => <DateChoiceGrid choices={pageChoices} interactionBlocked={busy || !current} viewportWidth={width} period={period} />} />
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
  arrow: { minWidth: accountFormTokens.touchSize, minHeight: accountFormTokens.touchSize, alignItems: 'center', justifyContent: 'center' },
  // Keep separate 44dp touch targets; align the glyphs toward their pill using logical edges.
  previousArrow: { alignItems: 'flex-end', paddingEnd: accountFormTokens.date.arrowInset },
  nextArrow: { alignItems: 'flex-start', paddingStart: accountFormTokens.date.arrowInset },
  muted: { opacity: selectionRowTokens.dimOpacity },
});
