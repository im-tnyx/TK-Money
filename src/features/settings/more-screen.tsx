import { I18nManager, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { layout, settingsRow, surfaceShape, typographyTokens } from '../../shared/theme/tokens';
import { MaterialTabIcon } from '../../shared/ui/material-tab-icon';
import { SettingsIcon } from '../../shared/ui/settings-icon';
import { SurfaceBackground } from '../../shared/ui/surface-background';
import { CurrencyCard, CurrencyHeading, CurrencyRow } from '../currency/currency-ui';
import { SettingsScaffold } from './settings-scaffold';
import type { useMoreScreen } from './use-more-screen';

export function MoreScreen({ onOpenAccountGroups, onOpenManageAccounts, onOpenSettings, onOpenMainCurrency, onOpenSubCurrency, mainCurrencyValue, subCurrencyValue }: ReturnType<typeof useMoreScreen>) {
  const { colors, fontStyle, resolvedSurfaceStyle } = useAppTheme();

  return (
    <SettingsScaffold title="More">
      <CurrencyHeading>Accounts</CurrencyHeading>
      <View style={styles.card}>
        <SurfaceBackground />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Account Groups"
          accessibilityHint="Opens account group display settings"
          onPress={onOpenAccountGroups}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <Svg accessible={false} width={24} height={24} viewBox="0 0 24 24">
            <Rect x={3} y={3} width={7} height={7} rx={1.5} fill="none" stroke={colors.textPrimary} strokeWidth={1.6} />
            <Rect x={14} y={3} width={7} height={7} rx={1.5} fill="none" stroke={colors.textPrimary} strokeWidth={1.6} />
            <Rect x={3} y={14} width={7} height={7} rx={1.5} fill="none" stroke={colors.textPrimary} strokeWidth={1.6} />
            <Rect x={14} y={14} width={7} height={7} rx={1.5} fill="none" stroke={colors.textPrimary} strokeWidth={1.6} />
          </Svg>
          <Text style={[styles.label, fontStyle('600'), { color: colors.textPrimary }]}>Account Groups</Text>
          <View accessible={false} style={[styles.chevron, { borderColor: colors.textSecondary }]} />
        </Pressable>
        <View accessible={false} style={[styles.separator, { backgroundColor: resolvedSurfaceStyle === 'glass' ? colors.surfaceLiquidBorder : colors.surfaceBorder }]} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Manage Accounts"
          accessibilityHint="Opens the account management preview"
          onPress={onOpenManageAccounts}
          style={({ pressed }) => [styles.row, pressed && styles.pressed]}
        >
          <MaterialTabIcon name="account_balance_wallet" weight={300} color={colors.textPrimary} />
          <Text style={[styles.label, fontStyle('600'), { color: colors.textPrimary }]}>Manage Accounts</Text>
          <View accessible={false} style={[styles.chevron, { borderColor: colors.textSecondary }]} />
        </Pressable>
      </View>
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
  separator: { height: StyleSheet.hairlineWidth, marginHorizontal: layout.cardHorizontalPadding },
  pressed: { opacity: 0.75 },
  label: { flex: 1, ...typographyTokens.bodyEmphasis },
  chevron: {
    width: 7, height: 7, borderTopWidth: 1.5, borderRightWidth: 1.5,
    transform: [{ rotate: I18nManager.isRTL ? '225deg' : '45deg' }],
  },
});
