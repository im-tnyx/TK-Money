import type { PropsWithChildren } from 'react';
import { I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { layout, surfaceShape, typographyTokens } from '../../shared/theme/tokens';
import { SurfaceBackground } from '../../shared/ui/surface-background';

export function CurrencyCard({ children }: PropsWithChildren) {
  return <View style={styles.card}><SurfaceBackground />{children}</View>;
}
export function CurrencyHeading({ children }: PropsWithChildren) {
  const { colors, fontStyle } = useAppTheme();
  return <Text accessibilityRole="header" style={[styles.heading, fontStyle('700'), { color: colors.textSecondary }]}>{children}</Text>;
}
export function CurrencyRow({ label, value, symbol, subtitle, onPress, disabled = false, expanded, dropdown = false, separator = false }: {
  label: string; value?: string; symbol?: string; subtitle?: string; onPress?: () => void;
  disabled?: boolean; expanded?: boolean; dropdown?: boolean; separator?: boolean;
}) {
  const { colors, fontStyle, resolvedSurfaceStyle } = useAppTheme();
  const content = (
    <>
      {symbol !== undefined && <Text style={[styles.symbol, fontStyle('600'), { color: colors.textPrimary }]}>{symbol}</Text>}
      <View style={styles.labelGroup}>
        <Text style={[styles.label, fontStyle('600'), { color: colors.textPrimary }]}>{label}</Text>
        {subtitle && <Text style={[styles.value, fontStyle('400'), { color: colors.textSecondary }]}>{subtitle}</Text>}
      </View>
      {value !== undefined && <Text style={[styles.value, fontStyle('400'), { color: colors.textSecondary }]}>{value}</Text>}
      {onPress && <View accessible={false} style={[styles.chevron, { borderColor: colors.textSecondary,
        transform: [{ rotate: dropdown ? '135deg' : I18nManager.isRTL ? '225deg' : '45deg' }] }]} />}
    </>
  );
  return (
    <>
      {separator && <View style={[styles.separator, { backgroundColor: resolvedSurfaceStyle === 'glass' ? colors.surfaceLiquidBorder : colors.surfaceBorder }]} />}
      {onPress ? <Pressable accessibilityRole="button" accessibilityLabel={[label, subtitle, value].filter(Boolean).join(', ')}
        accessibilityValue={value === undefined ? undefined : { text: value }}
        accessibilityState={{ disabled, expanded }} disabled={disabled} onPress={onPress}
        style={({ pressed }) => [styles.row, (pressed || disabled) && styles.dim]}>{content}</Pressable>
        : <View style={styles.row}>{content}</View>}
    </>
  );
}
export function CurrencyPreview({ label, preview }: { label: string; preview: string }) {
  const { colors, fontStyle, financialFontStyle } = useAppTheme();
  return <View style={styles.preview}>
    <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textSecondary, textAlign: 'center' }]}>{label}</Text>
    <Text accessibilityLabel={'Example amount: ' + preview} style={[typographyTokens.displayBalance, financialFontStyle('700'), { color: colors.textPrimary, textAlign: 'center' }]}>{preview}</Text>
    <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>Display preview only</Text>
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
export function CurrencyRemoveButton({ onPress, disabled }: { onPress: () => void; disabled: boolean }) {
  const { colors, fontStyle } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.action, (pressed || disabled) && styles.dim]}>
    <Text style={[typographyTokens.button, fontStyle('600'), { color: colors.textPrimary, textAlign: 'center' }]}>Remove Currency</Text>
  </Pressable>;
}
const styles = StyleSheet.create({
  card: { borderRadius: surfaceShape.cornerRadius, overflow: 'hidden' },
  heading: { ...typographyTokens.sectionHeading, paddingHorizontal: 4 },
  row: { minHeight: 56, paddingVertical: 14, paddingHorizontal: layout.cardHorizontalPadding, flexDirection: 'row', alignItems: 'center', columnGap: 12 },
  labelGroup: { flex: 1, gap: 3 },
  label: { ...typographyTokens.bodyEmphasis },
  value: { flexShrink: 1, ...typographyTokens.secondary },
  symbol: { ...typographyTokens.financialAmount, minWidth: 22, textAlign: 'center' },
  separator: { height: StyleSheet.hairlineWidth, marginHorizontal: layout.cardHorizontalPadding },
  chevron: { width: 7, height: 7, borderTopWidth: 1.5, borderRightWidth: 1.5 },
  preview: { alignItems: 'center', paddingVertical: 24, gap: 8 },
  message: { paddingHorizontal: 4, gap: 4 },
  action: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 4 },
  dim: { opacity: 0.65 },
});
