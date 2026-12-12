import { useNavigation, useRouter } from 'expo-router';
import { openNativeV10AccountEntry } from '../../features/accounts/native-v10-account-navigation';
import { AccountScreen } from '../../features/accounts/account-screen';
import { useIntegratedAccountOverview } from '../../features/accounts/use-integrated-account-overview';
import type { IntegratedOverviewAdapter } from '../../features/accounts/integrated-account-overview-presentation';
import { useV10AccountsSelection, useAccountStorageStartupState } from '../../platform/accounts/accounts-provider';

const ignoreEntry = () => {};
function V10DevelopmentOverview({ adapter }: { adapter: IntegratedOverviewAdapter }) {
  const navigation = useNavigation(), router = useRouter();
  const startupState = useAccountStorageStartupState();
  const model = useIntegratedAccountOverview(adapter, entry => {
    openNativeV10AccountEntry(adapter, entry, () => navigation.isFocused(), router);
  });
  const message = startupState === 'timed-out' && !model.overview && !model.recovery
    ? 'Synthetic test storage only. Account storage is taking longer than expected. Wait, or fully restart the app; do not reset storage or repeat a Save.'
    : model.message;
  return <AccountScreen {...model} message={message} />;
}

export default function AccountRoute() {
  const selection = useV10AccountsSelection();
  if (selection.status === 'selected') return <V10DevelopmentOverview adapter={selection.adapter} />;
  return <AccountScreen onAdd={ignoreEntry} addDisabled overview={null}
    message={selection.status === 'restart-required'
      ? 'Account storage is unavailable. Fully restart the app; do not reset storage.'
      : 'Account storage is not active. Saved balances are unavailable.'}
    footerNotice={null} refreshLabel="Retry account storage inspection"
    onRefresh={undefined} onPullRefresh={undefined} recovery={undefined}
    refreshing={false} entryRoutesReady={false} onOpenAccount={ignoreEntry} />;
}
