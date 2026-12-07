import { Text } from 'react-native';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { typographyTokens } from '../../shared/theme/tokens';
import { SettingsScaffold } from '../settings/settings-scaffold';
import { accountAddAction } from './account-entry-navigation';
import type { useManageAccounts } from './use-manage-accounts';

export function ManageAccountsScreen({ onBack, onAdd }: ReturnType<typeof useManageAccounts>) {
  const { colors, fontStyle } = useAppTheme();

  return (
    <SettingsScaffold title="Manage Accounts" onBack={onBack} rightAction={accountAddAction(onAdd)}>
      <Text accessibilityRole="header" style={[typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }]}>
        Account management is not available yet.
      </Text>
      <Text style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }]}>
        Account setup is currently a preview. Saved account management will be available in a later version.
      </Text>
    </SettingsScaffold>
  );
}
