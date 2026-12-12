import { AccountDetailScreen } from './account-detail-screen';
import { useIntegratedAccountDetail } from './use-integrated-account-detail';
import type { IntegratedAccountEntry, createIntegratedAccountScreenAdapter } from './integrated-account-screen-adapter';

/** Explicit isolated host; the caller owns the one adapter and navigation. */
export function IsolatedV10IntegratedAccountDetailScreen({ adapter, entry, onExit, isSceneCurrent }: {
  adapter: ReturnType<typeof createIntegratedAccountScreenAdapter>;
  entry: IntegratedAccountEntry;
  onExit: (entry: IntegratedAccountEntry) => void;
  isSceneCurrent?: () => boolean;
}) {
  return <AccountDetailScreen {...useIntegratedAccountDetail(adapter, entry, onExit, isSceneCurrent)} />;
}
