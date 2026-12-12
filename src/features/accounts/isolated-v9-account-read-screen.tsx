import { AccountScreen } from './account-screen';
import { AccountDetailScreen } from './account-detail-screen';
import { useIsolatedV9AccountRead } from './use-isolated-v9-account-read';
import type { V9Runtime } from './application/loan-confirmation-interaction';

/** Explicit injected test composition, not a registered native route. */
export function IsolatedV9AccountReadScreen({ runtime }: { runtime: V9Runtime }) {
  const presentation = useIsolatedV9AccountRead(runtime);
  return presentation.kind === 'detail' ? <AccountDetailScreen {...presentation.props} />
    : <AccountScreen {...presentation.props} />;
}
