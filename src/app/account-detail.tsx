import { AccountEntryUnavailable } from '../features/accounts/account-entry-unavailable';
import { BackdropTargetProvider } from '../shared/ui/backdrop-target';

export default function AccountDetailRoute() {
  return <BackdropTargetProvider><AccountEntryUnavailable kind="detail" /></BackdropTargetProvider>;
}
