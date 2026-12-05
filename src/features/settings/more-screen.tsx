import { I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { layout, settingsRow, surfaceShape, typographyTokens } from '../../shared/theme/tokens';
import { SettingsIcon } from '../../shared/ui/settings-icon';
import { SurfaceBackground } from '../../shared/ui/surface-background';
import { CurrencyCard, CurrencyHeading, CurrencyRow } from '../currency/currency-ui';
import { SettingsScaffold } from './settings-scaffold';
import type { useMoreScreen } from './use-more-screen';

export function MoreScreen({ onOpenSettings, onOpenMainCurrency, onOpenSubCurrency, mainCurrencyValue, subCurrencyValue }: ReturnType<typeof useMoreScreen>) {
  const { colors, fontStyle } = useAppTheme();

  return (
    <SettingsScaffold title="More">
      <CurrencyHeading>Currency</CurrencyHeading>
      <CurrencyCard>
        <CurrencyRow label="Main Currency" value={mainCurrencyValue} onPress={onOpenMainCurrency} />
        <CurrencyRow label="Sub Currency" value={subCurrencyValue} onPress={onOpenSubCurrency} separator />
      </CurrencyCard>
      <CurrencyHeading>Settings</CurrencyHeading>
      <View style={styles.card}>
        <SurfaceBackground />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="App settings"
          accessibilityHint="Opens application settings"
          onPress={onOpenSettings}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <SettingsIcon color={colors.textPrimary} />
          <Text style={[styles.label, fontStyle('600'), { color: colors.textPrimary }]}>App settings</Text>
          <View style={[styles.chevron, { borderColor: colors.textSecondary }]} />
        </Pressable>
      </View>
    </SettingsScaffold>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: surfaceShape.cornerRadius, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', columnGap: settingsRow.columnGap, minHeight: settingsRow.minHeight, paddingHorizontal: layout.cardHorizontalPadding, paddingVertical: settingsRow.paddingVertical },
  pressed: { opacity: 0.75 },
  label: { flex: 1, ...typographyTokens.bodyEmphasis },
  chevron: {
    width: 7, height: 7, borderTopWidth: 1.5, borderRightWidth: 1.5,
    transform: [{ rotate: I18nManager.isRTL ? '225deg' : '45deg' }],
  },
});
