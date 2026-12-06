import { AddAccountScreen } from '../features/accounts/add-account-screen';
import { useAddAccount } from '../features/accounts/use-add-account';

export default function AddAccountRoute() {
  return <AddAccountScreen {...useAddAccount()} />;
}
