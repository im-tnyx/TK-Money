import { NativeV10AccountEntryRoute } from '../features/accounts/native-v10-account-entry-route';
import { BackdropTargetProvider } from '../shared/ui/backdrop-target';

export default function AddAccountRoute() {
  return <BackdropTargetProvider><NativeV10AccountEntryRoute kind="add" /></BackdropTargetProvider>;
}
