import { ManageAccountsScreen } from '../../../features/accounts/manage-accounts-screen';
import { useManageAccounts } from '../../../features/accounts/use-manage-accounts';

export default function ManageAccountsRoute() {
  return <ManageAccountsScreen {...useManageAccounts()} />;
}
