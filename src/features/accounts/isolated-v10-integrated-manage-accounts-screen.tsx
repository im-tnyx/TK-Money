import { ManageAccountsScreen } from './manage-accounts-screen';
import { useIntegratedManageAccounts } from './use-integrated-manage-accounts';
import type { IntegratedAccountEntry, createIntegratedAccountScreenAdapter } from './integrated-account-screen-adapter';

/** Explicit isolated host; the caller owns navigation and the single adapter. */
export function IsolatedV10IntegratedManageAccountsScreen({ adapter, entry, onEntry, onExit, isSceneCurrent }: {
  adapter: ReturnType<typeof createIntegratedAccountScreenAdapter>;
  entry: IntegratedAccountEntry;
  onEntry: (entry: IntegratedAccountEntry) => void;
  onExit: (entry: IntegratedAccountEntry) => void;
  isSceneCurrent?: () => boolean;
}) {
  return <ManageAccountsScreen {...useIntegratedManageAccounts(adapter, entry, onEntry, onExit, isSceneCurrent)} />;
}
