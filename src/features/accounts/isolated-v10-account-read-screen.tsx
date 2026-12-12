import { AccountScreen } from './account-screen';
import { AccountDetailScreen } from './account-detail-screen';
import { useIsolatedV9AccountRead } from './use-isolated-v9-account-read';
import type { V10Runtime } from './application/investment-confirmation-interaction';

/** Explicit injected test composition only, with no live route or writer. */
export function IsolatedV10AccountReadScreen({ runtime }: { runtime: V10Runtime }) {
  const presentation = useIsolatedV9AccountRead(runtime);
  return presentation.kind === 'detail' ? <AccountDetailScreen {...presentation.props} />
    : <AccountScreen {...presentation.props} />;
}
