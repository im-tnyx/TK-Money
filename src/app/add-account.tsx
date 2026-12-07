import { AddAccountScreen } from '../features/accounts/add-account-screen';
import { useAddAccount } from '../features/accounts/use-add-account';
import { BackdropTargetProvider } from '../shared/ui/backdrop-target';

export default function AddAccountRoute() {
  const model = useAddAccount();
  return <BackdropTargetProvider><AddAccountScreen {...model} /></BackdropTargetProvider>;
}
