import { AccountScreen } from './account-screen';
import { useIntegratedAccountOverview } from './use-integrated-account-overview';
import type { IntegratedOverviewAdapter } from './integrated-account-overview-presentation';
import type { IntegratedAccountEntry } from './integrated-account-screen-adapter';

/** Explicit isolated composition host; the caller owns the single adapter
 * and consumes in-memory entry tickets. No registered route or live activation. */
export function IsolatedV10AccountOverviewScreen({ adapter, onEntry, isSceneCurrent }: {
  adapter: IntegratedOverviewAdapter; onEntry: (entry: IntegratedAccountEntry) => void;
  isSceneCurrent?: () => boolean;
}) {
  return <AccountScreen {...useIntegratedAccountOverview(adapter, onEntry, isSceneCurrent)} />;
}
