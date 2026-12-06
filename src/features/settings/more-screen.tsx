import Svg, { Rect } from 'react-native-svg';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { MaterialTabIcon } from '../../shared/ui/material-tab-icon';
import { SettingsIcon } from '../../shared/ui/settings-icon';
import { Card } from '../../shared/ui/card';
import { SelectionRow } from '../../shared/ui/selection-row';
import { CurrencyHeading } from '../currency/currency-ui';
import { SettingsScaffold } from './settings-scaffold';
import type { useMoreScreen } from './use-more-screen';

export function MoreScreen({ onOpenAccountGroups, onOpenManageAccounts, onOpenSettings, onOpenMainCurrency, onOpenSubCurrency, mainCurrencyValue, subCurrencyValue }: ReturnType<typeof useMoreScreen>) {
  const { colors } = useAppTheme();

  return (
    <SettingsScaffold title="More">
      <CurrencyHeading>Accounts</CurrencyHeading>
      <Card>
        <SelectionRow label="Account Groups" accessibilityLabel="Account Groups"
          accessibilityHint="Opens account group display settings" feedback="subtle" onPress={onOpenAccountGroups}
          leading={<Svg accessible={false} width={24} height={24} viewBox="0 0 24 24">
            <Rect x={3} y={3} width={7} height={7} rx={1.5} fill="none" stroke={colors.textPrimary} strokeWidth={1.6} />
            <Rect x={14} y={3} width={7} height={7} rx={1.5} fill="none" stroke={colors.textPrimary} strokeWidth={1.6} />
            <Rect x={3} y={14} width={7} height={7} rx={1.5} fill="none" stroke={colors.textPrimary} strokeWidth={1.6} />
            <Rect x={14} y={14} width={7} height={7} rx={1.5} fill="none" stroke={colors.textPrimary} strokeWidth={1.6} />
          </Svg>} />
        <SelectionRow label="Manage Accounts" accessibilityLabel="Manage Accounts" separator
          accessibilityHint="Opens the account management preview" feedback="subtle" onPress={onOpenManageAccounts}
          leading={<MaterialTabIcon name="account_balance_wallet" weight={300} color={colors.textPrimary} />} />
      </Card>
      <CurrencyHeading>Currency</CurrencyHeading>
      <Card>
        <SelectionRow label="Main Currency" value={mainCurrencyValue} onPress={onOpenMainCurrency} />
        <SelectionRow label="Sub Currency" value={subCurrencyValue} onPress={onOpenSubCurrency} separator />
      </Card>
      <CurrencyHeading>Settings</CurrencyHeading>
      <Card>
        <SelectionRow label="App settings" accessibilityLabel="App settings"
          accessibilityHint="Opens application settings" feedback="subtle" onPress={onOpenSettings}
          leading={<SettingsIcon color={colors.textPrimary} />} />
      </Card>
    </SettingsScaffold>
  );
}
