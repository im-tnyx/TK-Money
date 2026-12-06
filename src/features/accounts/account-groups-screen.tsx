import { StyleSheet, Switch, Text, View } from 'react-native';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { layout, settingsRow, typographyTokens } from '../../shared/theme/tokens';
import { CurrencyCard, CurrencyHeading, CurrencyMessage, CurrencyRow } from '../currency/currency-ui';
import { SettingsScaffold } from '../settings/settings-scaffold';
import type { useAccountGroups } from './use-account-groups';

/** Catalogue presentation only; preference reads, writes and actions belong to the controller. */
export function AccountGroupsScreen({ rows, showDescriptions, disabled, message, onRetry, onToggleDescriptions, onBack }: ReturnType<typeof useAccountGroups>) {
  const { colors, fontStyle } = useAppTheme();
  return (
    <SettingsScaffold title="Account Groups" onBack={onBack}>
      <CurrencyCard>
        <View style={styles.row}>
          <Text style={[styles.label, typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }]}>Show Descriptions</Text>
          <Switch accessibilityRole="switch" accessibilityLabel="Show Descriptions"
            accessibilityState={{ checked: showDescriptions, disabled }}
            value={showDescriptions} disabled={disabled} onValueChange={onToggleDescriptions}
            trackColor={{ false: colors.surfaceBorder, true: colors.accent }}
            ios_backgroundColor={colors.surfaceBorder}
            thumbColor={showDescriptions ? colors.toggleThumbOn : colors.toggleThumbOff} />
        </View>
      </CurrencyCard>
      <CurrencyHeading>Account Groups</CurrencyHeading>
      <CurrencyCard>
        {rows.map(({ id, label, detail }, index) =>
          <CurrencyRow key={id} label={label} subtitle={detail} separator={index > 0} />)}
      </CurrencyCard>
      {message && <CurrencyMessage message={message} action={onRetry ? 'Retry' : undefined} onPress={onRetry} />}
    </SettingsScaffold>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: settingsRow.minHeight, paddingVertical: settingsRow.paddingVertical,
    paddingHorizontal: layout.cardHorizontalPadding, flexDirection: 'row', alignItems: 'center', columnGap: settingsRow.columnGap },
  label: { flex: 1 },
});
