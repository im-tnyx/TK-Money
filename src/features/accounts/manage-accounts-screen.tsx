import { SettingsScaffold } from '../settings/settings-scaffold';
import { accountAddAction } from './account-entry-navigation';
import type { useManageAccounts } from './use-manage-accounts';

export function ManageAccountsScreen({ onBack, onAdd }: ReturnType<typeof useManageAccounts>) {
  // Account setup remains a transient preview; saved-account management needs its own approved contract.
  return <SettingsScaffold title="Manage Accounts" onBack={onBack} rightAction={accountAddAction(onAdd)} />;
}
