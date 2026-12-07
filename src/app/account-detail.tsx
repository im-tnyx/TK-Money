import { AccountDetailScreen } from '../features/accounts/account-detail-screen';
import { useAccountDetail } from '../features/accounts/use-account-detail';
import { BackdropTargetProvider } from '../shared/ui/backdrop-target';

export default function AccountDetailRoute() {
  const model = useAccountDetail();
  return <BackdropTargetProvider><AccountDetailScreen {...model} /></BackdropTargetProvider>;
}
