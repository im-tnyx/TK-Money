import { AccountScreen } from '../../features/accounts/account-screen';
import { useIntegratedAccountOverview } from '../../features/accounts/use-integrated-account-overview';
import type { IntegratedOverviewAdapter } from '../../features/accounts/integrated-account-overview-presentation';
import { useV10AccountsSelection } from '../../platform/accounts/accounts-provider';

const ignoreEntry = () => {};
const entryNotice = 'V10 development storage only. Account entry navigation is not connected yet.';

// Step 02 deliberately exposes initialization, verified balances and
// recovery only. Step 03 will supply actual native entry navigation.
function V10DevelopmentOverview({ adapter }: { adapter: IntegratedOverviewAdapter }) {
  const model = useIntegratedAccountOverview(adapter, ignoreEntry, undefined, false);
  return <AccountScreen {...model} entryRoutesReady={false}
    footerNotice={model.footerNotice === null ? entryNotice : model.footerNotice + ' ' + entryNotice} />;
}

export default function AccountRoute() {
  const selection = useV10AccountsSelection();
  if (selection.status === 'selected') return <V10DevelopmentOverview adapter={selection.adapter} />;
  return <AccountScreen onAdd={ignoreEntry} addDisabled overview={null}
    message={selection.status === 'restart-required'
      ? 'Account storage is unavailable. Fully restart the app; do not reset storage.'
      : 'Account storage is not active. Saved balances are unavailable.'}
    footerNotice={null} preview={false} refreshLabel="Initialize synthetic account storage"
    onRefresh={undefined} onPullRefresh={undefined} recovery={undefined}
    onEnableSynthetic={undefined} onTogglePreview={undefined}
    refreshing={false} entryRoutesReady={false} onOpenAccount={ignoreEntry} />;
}
