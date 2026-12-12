import { AddAccountScreen } from './add-account-screen';
import { useIntegratedAddAccount } from './use-integrated-add-account';
import type { IntegratedAccountEntry, createIntegratedAccountScreenAdapter } from './integrated-account-screen-adapter';

export function IsolatedV10IntegratedAddAccountScreen({ adapter, entry, onExit, isSceneCurrent }: {
  adapter: ReturnType<typeof createIntegratedAccountScreenAdapter>;
  entry: IntegratedAccountEntry;
  onExit: (entry: IntegratedAccountEntry, toAccount: boolean) => void;
  isSceneCurrent?: () => boolean;
}) {
  return <AddAccountScreen {...useIntegratedAddAccount(adapter, entry, onExit, isSceneCurrent)} />;
}
