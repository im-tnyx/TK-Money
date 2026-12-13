import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { iconTokens, spacing, typographyTokens } from '../../shared/theme/tokens';
import { size } from '../../shared/theme/primitives';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import { RESET_PREVIEW_SECONDS, type ResetPreviewState } from './reset-preview';

type Props = Readonly<{ completeApp: boolean; state: ResetPreviewState; disclosure: string }>;

/** Render-only content for the existing DataManagementSheet host. */
export function ResetPreviewContent({ completeApp, state, disclosure }: Props) {
  const { colors, fontStyle } = useAppTheme();
  const body = [typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }];
  const caption = [typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }];
  const heading = [typographyTokens.sheetTitle, fontStyle('600'), styles.centered, { color: colors.textPrimary }];
  if (state.stage === 'countdown') {
    const circumference = 2 * Math.PI * 51;
    return <View style={styles.centeredContent}>
      <View style={styles.ring} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width={size.dp88} height={size.dp88} viewBox="0 0 120 120">
          <Circle cx={60} cy={60} r={51} fill="none" stroke={colors.surfaceBorder} strokeWidth={4} />
          <Circle cx={60} cy={60} r={51} fill="none" stroke={colors.destructive} strokeWidth={4} strokeLinecap="round"
            strokeDasharray={[circumference, circumference]} strokeDashoffset={circumference * (1 - state.seconds / RESET_PREVIEW_SECONDS)} rotation={-90} originX={60} originY={60} />
        </Svg>
        <View style={[StyleSheet.absoluteFill, styles.ring]}>
          <Text style={[typographyTokens.displayBalance, fontStyle('600'), { color: colors.destructive }]}>{state.seconds}</Text>
        </View>
      </View>
      <Text accessibilityLiveRegion="polite" style={[body, styles.centered, { color: colors.destructive }]}>Reset preview in {state.seconds} {state.seconds === 1 ? 'second' : 'seconds'}...</Text>
      <Text style={[caption, styles.centered]}>You can still cancel this action. No data will be deleted in this preview.</Text>
    </View>;
  }
  if (state.stage === 'complete') return <View style={styles.centeredContent}>
    <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <MaterialSymbol name="check" size={iconTokens.emptyState} color={colors.accent} />
    </View>
    <Text accessibilityRole="header" style={heading}>Preview complete</Text>
    <Text accessibilityLiveRegion="polite" style={[body, styles.centered]}>No data deleted. Your app settings and backups are unchanged.</Text>
  </View>;
  return <>
    <View style={styles.centeredContent} accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {completeApp
        ? <MaterialSymbol name="delete" weight={200} size={iconTokens.emptyState} color={colors.destructive} />
        : <MaterialSymbol name="ink_eraser" size={iconTokens.emptyState} color={colors.destructive} />}
    </View>
    <Text accessibilityRole="header" style={heading}>{completeApp ? 'Reset financial data and app settings?' : 'Delete all financial data?'}</Text>
    <Text style={body}>{disclosure}</Text>
    <Text style={caption}>Make sure you have a recent, restorable backup before proceeding.</Text>
    <Text style={caption}>UI preview only. Actual reset is unavailable; no data or settings will be changed.</Text>
  </>;
}
const styles = StyleSheet.create({
  centeredContent: { alignItems: 'center', gap: spacing.md },
  centered: { textAlign: 'center' },
  ring: { alignItems: 'center', justifyContent: 'center' },
});
