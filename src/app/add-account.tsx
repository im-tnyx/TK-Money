import { AccountEntryUnavailable } from '../features/accounts/account-entry-unavailable';
import { BackdropTargetProvider } from '../shared/ui/backdrop-target';

export default function AddAccountRoute() {
  return <BackdropTargetProvider><AccountEntryUnavailable kind="add" /></BackdropTargetProvider>;
}
