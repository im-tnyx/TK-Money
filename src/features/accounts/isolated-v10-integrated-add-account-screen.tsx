import { AddAccountScreen } from './add-account-screen';
import { useIntegratedAddAccount } from './use-integrated-add-account';
import type { IntegratedAccountEntry, createIntegratedAccountScreenAdapter } from './integrated-account-screen-adapter';

export function IsolatedV10IntegratedAddAccountScreen({ adapter, entry, onExit }: {
  adapter: ReturnType<typeof createIntegratedAccountScreenAdapter>;
  entry: IntegratedAccountEntry;
  onExit: (entry: IntegratedAccountEntry) => void;
}) {
  return <AddAccountScreen {...useIntegratedAddAccount(adapter, entry, onExit)} />;
}
