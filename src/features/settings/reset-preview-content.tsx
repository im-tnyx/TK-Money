import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { iconTokens, radius, spacing, typographyTokens } from '../../shared/theme/tokens';
import { opacity, size } from '../../shared/theme/primitives';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import type { ResetPreviewState } from './reset-preview';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import { resolveButtonAppearance } from '../../shared/ui/button-appearance';

type Props = Readonly<{ completeApp: boolean; state: ResetPreviewState;
  eligible?: boolean;
  processing?: boolean;
  detailsExpanded: boolean; onToggleDetails(): void;
  hold?: { progress: number; holding: boolean; press(id: number, count: number): boolean;
    release(): void; move(id: number, inside: boolean, count: number): void } }>;

const resetDetails = {
  contents: [
    ['What gets deleted', 'Accounts, transactions, ledger history, archived financial records, metadata and Payment Reminders. One zero-balance Default Cash account uses the current Main Currency.'],
    ['What stays', 'App preferences, currencies, display formats, custom Account Groups, automatic backup settings, cloud connections and existing backups remain.'],
    ['Recovery', 'Deleted financial data can only be restored from a valid, restorable backup.'],
  ],
  complete: [
    ['What gets deleted', 'Accounts, transactions, ledger history, archived financial records, metadata and Payment Reminders. App preferences return to their current defaults, custom groups are removed, automatic backup turns off and cloud connections are disconnected safely.'],
    ['What stays', 'Existing backups, installation and OS permissions remain. Built-in groups remain and a zero-balance Default Cash account is created.'],
    ['Recovery', 'Deleted financial data can only be restored from a valid, restorable backup.'],
  ],
} as const;

/** Render-only content for the existing DataManagementSheet host. */
export function ResetPreviewContent({ completeApp, state, hold, eligible, processing, detailsExpanded, onToggleDetails }: Props) {
  const { colors, fontStyle, isDark } = useAppTheme();
  const reduceMotion = useReduceMotion();
  const body = [typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }];
  const caption = [typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }];
  const heading = [typographyTokens.sheetTitle, fontStyle('600'), styles.centered, { color: colors.textPrimary }];
  if (processing) return <View style={styles.processing} accessibilityState={{ busy: true }}>
    <Text accessibilityLiveRegion="polite" style={[body, styles.centered]}>Resetting data…</Text>
  </View>;
  if (state.stage === 'countdown') {
    const circumference = 2 * Math.PI * 51;
    const fill = resolveButtonAppearance(colors, isDark, 'filled', 'destructive');
    return <View style={styles.centeredContent}>
      <Text accessibilityLiveRegion={hold?.holding ? 'polite' : 'none'}
        accessibilityElementsHidden={!hold?.holding} importantForAccessibility={hold?.holding ? 'auto' : 'no'}
        style={[body, styles.centered, { color: colors.destructive, opacity: hold?.holding ? 1 : 0 }]}>
        {`Holding… ${state.seconds}s`}
      </Text>
      <View style={styles.ring} accessible accessibilityRole="button"
        accessibilityLabel="Hold for five seconds to confirm reset"
        accessibilityHint="Keep one finger inside the red control. Release to cancel. Reset runs only after verified admission."
        onStartShouldSetResponder={() => true}
        onResponderGrant={event => { const e = event.nativeEvent; hold?.press(e.identifier, e.touches.length); }}
        onResponderStart={event => { if (event.nativeEvent.touches.length !== 1) hold?.release(); }}
        onResponderMove={event => {
          const e = event.nativeEvent;
          hold?.move(e.identifier, e.locationX >= 0 && e.locationY >= 0 && e.locationX <= size.dp88 && e.locationY <= size.dp88, e.touches.length);
        }}
        onResponderRelease={() => hold?.release()}
        onResponderTerminate={() => hold?.release()}
        onResponderTerminationRequest={() => true}>
        <Svg width={size.dp88} height={size.dp88} viewBox="0 0 120 120">
          <Circle cx={60} cy={60} r={51} fill="none" stroke={colors.surfaceBorder} strokeWidth={4} />
          <Circle cx={60} cy={60} r={51} fill="none" stroke={colors.destructive} strokeWidth={4} strokeLinecap="round"
            strokeDasharray={[circumference, circumference]} strokeDashoffset={circumference * (1 - (hold ? reduceMotion ? Math.floor(hold.progress * 5) / 5 : hold.progress : 0))} rotation={-90} originX={60} originY={60} />
        </Svg>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.ring]}>
          <View style={[styles.holdButton, { backgroundColor: hold?.holding ? colors.destructivePressed : fill.backgroundColor }]}>
            <Text style={[typographyTokens.button, fontStyle('600'), { color: fill.foreground }]}>Hold</Text>
          </View>
        </View>
      </View>
    </View>;
  }
  if (state.stage === 'complete') return <View style={styles.centeredContent}>
    <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <MaterialSymbol name="check" size={iconTokens.emptyState} color={colors.accent} />
    </View>
    <Text accessibilityRole="header" style={heading}>Reset complete</Text>
    <Text accessibilityLiveRegion="polite" style={[body, styles.centered]}>{completeApp
      ? 'Your financial data and app settings were reset. Existing backups are unchanged.'
      : 'Your financial data was reset. Your app settings and backups are unchanged.'}</Text>
  </View>;
  return <>
    <View style={styles.centeredContent} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {completeApp
        ? <MaterialSymbol name="delete" weight={200} size={iconTokens.emptyState} color={colors.destructive} />
        : <MaterialSymbol name="ink_eraser" size={iconTokens.emptyState} color={colors.destructive} />}
    </View>
    <Text style={body}>{completeApp
      ? 'Deletes financial data and resets app settings. Existing backups remain.'
      : 'Deletes accounts, transactions and reminders.'}</Text>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: detailsExpanded }}
      accessibilityLabel={detailsExpanded ? 'Hide reset details' : 'Show reset details'} onPress={onToggleDetails}
      style={({ pressed }) => [styles.detailsAction, pressed && styles.pressed]}>
      <Text style={[typographyTokens.button, fontStyle('600'), { color: colors.textPrimary }]}>
        {detailsExpanded ? 'ⓘ  Hide details' : 'ⓘ  Details'}
      </Text>
      <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={detailsExpanded && styles.upChevron}>
        <MaterialSymbol name="keyboard_arrow_down" size={iconTokens.settingsRow} color={colors.textSecondary} />
      </View>
    </Pressable>
    {detailsExpanded && <View style={styles.detailSections}>
      {(completeApp ? resetDetails.complete : resetDetails.contents).map(([title, description]) => <View key={title} style={styles.detailSection}>
        <Text accessibilityRole="header" style={[typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }]}>{title}</Text>
        <Text style={caption}>{description}</Text>
      </View>)}
    </View>}
    <View style={[styles.warning, { backgroundColor: colors.destructiveSurface }]}>
      <Text accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={[typographyTokens.bodyEmphasis, { color: colors.destructive }]}>⚠︎</Text>
      <Text style={[caption, styles.warningText, { color: colors.textPrimary }]}>This cannot be undone without a restorable backup.</Text>
    </View>
    <Text style={caption}>{eligible ? 'Hold to reset after the safety checks complete.' : 'Reset is unavailable for the current installation state.'}</Text>
  </>;
}
const styles = StyleSheet.create({
  processing: { minHeight: size.dp88, alignItems: 'center', justifyContent: 'center' },
  centeredContent: { alignItems: 'center', gap: spacing.md },
  centered: { textAlign: 'center' },
  ring: { alignItems: 'center', justifyContent: 'center' },
  holdButton: { width: size.dp64, height: size.dp64, borderRadius: size.dp64, alignItems: 'center', justifyContent: 'center' },
  detailsAction: { minHeight: size.dp44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  upChevron: { transform: [{ rotate: '180deg' }] },
  warning: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md },
  warningText: { flex: 1 },
  pressed: { opacity: opacity.opacity75 },
  detailSections: { gap: spacing.md },
  detailSection: { gap: spacing.sm },
});
