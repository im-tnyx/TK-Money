import { NativeV10AccountEntryRoute } from '../features/accounts/native-v10-account-entry-route';
import { BackdropTargetProvider } from '../shared/ui/backdrop-target';

export default function AccountDetailRoute() {
  return <BackdropTargetProvider><NativeV10AccountEntryRoute kind="detail" /></BackdropTargetProvider>;
}
