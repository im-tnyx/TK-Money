import type { PropsWithChildren } from 'react';
import { I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { layout, settingsRow, surfaceShape, typographyTokens } from '../../shared/theme/tokens';
import { SurfaceBackground } from '../../shared/ui/surface-background';

export function CurrencyCard({ children }: PropsWithChildren) {
  return <View style={styles.card}><SurfaceBackground />{children}</View>;
}
export function CurrencyHeading({ children }: PropsWithChildren) {
  const { colors, fontStyle } = useAppTheme();
  return <Text accessibilityRole="header" style={[styles.heading, fontStyle('700'), { color: colors.textSecondary }]}>{children}</Text>;
}
export function CurrencyRow({ label, value, symbol, subtitle, onPress, disabled = false, expanded, dropdown = false, separator = false, financialLabel = false, compact = false, onDelete, deleteLabel }: {
  label: string; value?: string; symbol?: string; subtitle?: string; onPress?: () => void;
  disabled?: boolean; expanded?: boolean; dropdown?: boolean; separator?: boolean; financialLabel?: boolean; compact?: boolean;
  onDelete?: () => void; deleteLabel?: string;
}) {
  const { colors, fontStyle, financialFontStyle, resolvedSurfaceStyle } = useAppTheme();
  const content = (
    <>
      {symbol !== undefined && <Text style={[styles.symbol, fontStyle('600'), { color: colors.textPrimary }]}>{symbol}</Text>}
      <View style={[styles.labelGroup, compact && styles.compactLabelGroup]}>
        <Text style={[styles.label, financialLabel ? typographyTokens.financialAmount : undefined, financialLabel ? financialFontStyle('600') : fontStyle('600'), { color: colors.textPrimary }]}>{label}</Text>
        {subtitle && <Text style={[styles.value, fontStyle('400'), { color: colors.textSecondary }]}>{subtitle}</Text>}
      </View>
      {value !== undefined && <Text style={[styles.value, fontStyle('400'), { color: colors.textSecondary }]}>{value}</Text>}
      {onPress && <View accessible={false} style={[styles.chevron, { borderColor: colors.textSecondary,
        transform: [{ rotate: dropdown && expanded ? '135deg' : I18nManager.isRTL ? '225deg' : '45deg' }] }]} />}
    </>
  );
  return (
    <>
      {separator && <View style={[styles.separator, { backgroundColor: resolvedSurfaceStyle === 'glass' ? colors.surfaceLiquidBorder : colors.surfaceBorder }]} />}
      {onPress ? <Pressable accessibilityRole="button" accessibilityLabel={[label, subtitle, value].filter(Boolean).join(', ')}
        accessibilityValue={value === undefined ? undefined : { text: value }}
        accessibilityActions={onDelete && !disabled ? [{ name: 'delete', label: deleteLabel }] : undefined}
        onAccessibilityAction={onDelete && !disabled ? (event) => { if (event.nativeEvent.actionName === 'delete') onDelete(); } : undefined}
        accessibilityState={{ disabled, expanded }} disabled={disabled} onPress={onPress}
        style={({ pressed }) => [styles.row, compact && styles.compactRow, (pressed || disabled) && styles.dim]}>{content}</Pressable>
        : <View style={[styles.row, compact && styles.compactRow]}>{content}</View>}
    </>
  );
}
export function CurrencyPreview({ label, preview }: { label: string; preview: string }) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  return <View style={styles.preview}>
    <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textSecondary, textAlign: 'center' }]}>{label}</Text>
    <Text accessibilityLabel={'Example amount: ' + preview} style={[typographyTokens.displayBalance, financialFontStyle('700'), { color: colors.textPrimary, textAlign: 'center' }]}>{preview}</Text>
  </View>;
}
export function CurrencyReferencePreview({ label, preview, mainCode, mainPreview, referenceStatus }: {
  label: string; preview: string; mainCode: string; mainPreview: string | null; referenceStatus: string;
}) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  const captionStyle = [typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary, textAlign: 'center' as const }];
  const amountStyle = [typographyTokens.displayBalance, financialFontStyle('700'), { color: colors.textPrimary, textAlign: 'center' as const }];
  return <View style={styles.referencePreview}>
    <View style={styles.referenceRow}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7} style={[...captionStyle, styles.referenceSide]}>{label}</Text>
      <View style={styles.referenceMiddle} />
      <Text style={[...captionStyle, styles.referenceSide]}>{mainCode}</Text>
    </View>
    <View style={styles.referenceRow}>
      <Text accessibilityLabel={'Example amount: ' + preview} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={[...amountStyle, styles.referenceSide]}>{preview}</Text>
      <Text accessible={false} style={[...amountStyle, styles.referenceMiddle]}>{mainPreview === null ? '' : '='}</Text>
      <Text accessibilityLabel={mainPreview === null ? 'Reference rate unavailable' : 'Reference equivalent: ' + mainPreview}
        numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.5} style={[...amountStyle, styles.referenceSide]}>{mainPreview ?? '—'}</Text>
    </View>
    <Text accessibilityLiveRegion="polite" style={captionStyle}>{referenceStatus}</Text>
  </View>;
}
export function CurrencyMessage({ message, action, onPress }: { message: string; action?: string; onPress?: () => void }) {
  const { colors, fontStyle } = useAppTheme();
  return <View style={styles.message}>
    <Text accessibilityLiveRegion="polite" style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }]}>{message}</Text>
    {action && onPress && <Pressable accessibilityRole="button" onPress={onPress} style={styles.action}>
      <Text style={[typographyTokens.button, fontStyle('600'), { color: colors.accent }]}>{action}</Text>
    </Pressable>}
  </View>;
}
export function CurrencyStatus({ isReady, isSaving, hasReadError, hasSaveError, recovered, retryRead }: {
  isReady: boolean; isSaving: boolean; hasReadError: boolean; hasSaveError: boolean; recovered: boolean; retryRead: () => void;
}) {
  return <>
    {hasReadError ? <CurrencyMessage message="Couldn’t load currency settings. Your saved settings have not been changed." action="Retry" onPress={retryRead} />
      : !isReady ? <CurrencyMessage message="Loading currency settings…" /> : null}
    {recovered && <CurrencyMessage message="Saved currency settings were invalid. Showing defaults until you make a new selection." />}
    {isSaving && <CurrencyMessage message="Saving currency settings…" />}
    {hasSaveError && <CurrencyMessage message="Couldn’t save currency settings. Your previous settings are unchanged. Try again." />}
  </>;
}
const styles = StyleSheet.create({
  card: { borderRadius: surfaceShape.cornerRadius, overflow: 'hidden' },
  heading: { ...typographyTokens.sectionHeading, paddingHorizontal: 4 },
  row: { minHeight: settingsRow.minHeight, paddingVertical: settingsRow.paddingVertical, paddingHorizontal: layout.cardHorizontalPadding, flexDirection: 'row', alignItems: 'center', columnGap: settingsRow.columnGap },
  compactRow: { paddingVertical: settingsRow.compactPaddingVertical },
  labelGroup: { flex: 1, gap: settingsRow.labelGap },
  compactLabelGroup: { gap: settingsRow.compactLabelGap },
  label: { ...typographyTokens.bodyEmphasis },
  value: { flexShrink: 1, ...typographyTokens.secondary },
  symbol: { ...typographyTokens.financialAmount, minWidth: 22, textAlign: 'center' },
  separator: { height: StyleSheet.hairlineWidth, marginHorizontal: layout.cardHorizontalPadding },
  chevron: { width: 7, height: 7, borderTopWidth: 1.5, borderRightWidth: 1.5 },
  preview: { alignItems: 'center', paddingVertical: 24, gap: 8 },
  referencePreview: { paddingVertical: 24, gap: 8 },
  referenceRow: { flexDirection: 'row', alignItems: 'center', columnGap: 8 },
  referenceSide: { flex: 1, minWidth: 0 },
  referenceMiddle: { width: 24, textAlign: 'center' },
  message: { paddingHorizontal: 4, gap: 4 },
  action: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 4 },
  dim: { opacity: 0.65 },
});
