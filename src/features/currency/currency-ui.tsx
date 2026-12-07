import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { settingsLayoutTokens, typographyTokens } from '../../shared/theme/tokens';
// Compatibility export only; new consumers import Card from shared UI.
export { Card as CurrencyCard } from '../../shared/ui/card';
export function CurrencyHeading({ children }: PropsWithChildren) {
  const { colors, fontStyle } = useAppTheme();
  return <Text accessibilityRole="header" style={[styles.heading, fontStyle('700'), { color: colors.textSecondary }]}>{children}</Text>;
}
// Compatibility export only; new consumers import SelectionRow from shared UI.
export { SelectionRow as CurrencyRow } from '../../shared/ui/selection-row';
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
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={settingsLayoutTokens.referenceCaptionMinimumFontScale} style={[...captionStyle, styles.referenceSide]}>{label}</Text>
      <View style={styles.referenceMiddle} />
      <Text style={[...captionStyle, styles.referenceSide]}>{mainCode}</Text>
    </View>
    <View style={styles.referenceRow}>
      <Text accessibilityLabel={'Example amount: ' + preview} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={settingsLayoutTokens.referenceAmountMinimumFontScale} style={[...amountStyle, styles.referenceSide]}>{preview}</Text>
      <Text accessible={false} style={[...amountStyle, styles.referenceMiddle]}>{mainPreview === null ? '' : '='}</Text>
      <Text accessibilityLabel={mainPreview === null ? 'Reference rate unavailable' : 'Reference equivalent: ' + mainPreview}
        numberOfLines={1} adjustsFontSizeToFit minimumFontScale={settingsLayoutTokens.referenceAmountMinimumFontScale} style={[...amountStyle, styles.referenceSide]}>{mainPreview ?? '—'}</Text>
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
  heading: { ...typographyTokens.sectionHeading, paddingHorizontal: settingsLayoutTokens.sectionHeadingInset },
  preview: { alignItems: 'center', paddingVertical: settingsLayoutTokens.previewPadding, gap: settingsLayoutTokens.previewGap },
  referencePreview: { paddingVertical: settingsLayoutTokens.previewPadding, gap: settingsLayoutTokens.previewGap },
  referenceRow: { flexDirection: 'row', alignItems: 'center', columnGap: settingsLayoutTokens.previewGap },
  referenceSide: { flex: 1, minWidth: 0 },
  referenceMiddle: { width: settingsLayoutTokens.referenceMiddleWidth, textAlign: 'center' },
  message: { paddingHorizontal: settingsLayoutTokens.sectionHeadingInset, gap: settingsLayoutTokens.messageGap },
  action: { minHeight: settingsLayoutTokens.retryMinHeight, justifyContent: 'center', paddingHorizontal: settingsLayoutTokens.sectionHeadingInset },
});
