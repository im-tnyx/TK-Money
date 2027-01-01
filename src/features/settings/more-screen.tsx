import { MaterialSymbol } from '../../shared/ui/material-symbol';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { iconTokens } from '../../shared/theme/tokens';
import { MaterialTabIcon } from '../../shared/ui/material-tab-icon';
import { SettingsIcon } from '../../shared/ui/settings-icon';
import { Card } from '../../shared/ui/card';
import { SelectionRow } from '../../shared/ui/selection-row';
import { CurrencyHeading } from '../currency/currency-ui';
import { SettingsScaffold } from './settings-scaffold';
import type { useMoreScreen } from './use-more-screen';

export function MoreScreen({ onOpenAccountGroups, onOpenManageAccounts, onOpenSettings, onOpenDataBackup, onOpenMainCurrency, onOpenSubCurrency, mainCurrencyValue, subCurrencyValue }: ReturnType<typeof useMoreScreen>) {
  const { colors } = useAppTheme();

  return (
    <SettingsScaffold title="More">
      <CurrencyHeading>Accounts</CurrencyHeading>
      <Card>
        <SelectionRow label="Account Groups" accessibilityLabel="Account Groups"
          accessibilityHint="Opens account groups" feedback="subtle" onPress={onOpenAccountGroups}
          leading={<MaterialSymbol name="grid_view" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
        <SelectionRow label="Manage Accounts" accessibilityLabel="Manage Accounts" separator
          accessibilityHint="Opens the account management preview" feedback="subtle" onPress={onOpenManageAccounts}
          leading={<MaterialTabIcon name="database" weight={200} size={iconTokens.settingsRow} color={colors.textPrimary} />} />
      </Card>
      <CurrencyHeading>Currency</CurrencyHeading>
      <Card>
        <SelectionRow label="Main Currency" value={mainCurrencyValue} onPress={onOpenMainCurrency}
          leading={<MaterialSymbol name="universal_currency_alt" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
        <SelectionRow label="Sub Currency" value={subCurrencyValue} onPress={onOpenSubCurrency} separator
          leading={<MaterialSymbol name="toll" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
      </Card>
      <CurrencyHeading>Settings</CurrencyHeading>
      <Card>
        <SelectionRow label="App settings" accessibilityLabel="App settings"
          accessibilityHint="Opens application settings" feedback="subtle" onPress={onOpenSettings}
          leading={<SettingsIcon color={colors.textPrimary} />} />
        <SelectionRow label="Data & Backup" accessibilityLabel="Data & Backup" separator
          accessibilityHint="Opens local backups and storage information" feedback="subtle" onPress={onOpenDataBackup}
          leading={<MaterialSymbol name="home_storage" size={iconTokens.settingsRow} color={colors.textPrimary} />} />
      </Card>
    </SettingsScaffold>
  );
}
