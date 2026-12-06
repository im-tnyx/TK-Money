import { AccountScreen } from '../../features/accounts/account-screen';
import { useAccountTab } from '../../features/accounts/use-account-tab';

export default function AccountRoute() {
  return <AccountScreen {...useAccountTab()} />;
}
