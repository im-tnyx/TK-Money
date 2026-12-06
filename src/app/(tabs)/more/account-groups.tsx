import { AccountGroupsScreen } from '../../../features/accounts/account-groups-screen';
import { useAccountGroups } from '../../../features/accounts/use-account-groups';

export default function AccountGroupsRoute() {
  return <AccountGroupsScreen {...useAccountGroups()} />;
}
