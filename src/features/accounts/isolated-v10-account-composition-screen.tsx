import { SceneOpeningContext } from '../../shared/ui/use-scene-presentation-ready';
import { useIntegratedAccountComposition } from './use-integrated-account-composition';
import type { IntegratedAccountCompositionNavigation } from './integrated-account-composition-navigation';
import { IsolatedV10AccountOverviewScreen } from './isolated-v10-account-overview-screen';
import { IsolatedV10IntegratedAddAccountScreen } from './isolated-v10-integrated-add-account-screen';
import { IsolatedV10IntegratedAccountDetailScreen } from './isolated-v10-integrated-account-detail-screen';
import { IsolatedV10IntegratedManageAccountsScreen } from './isolated-v10-integrated-manage-accounts-screen';

const localOpening = Object.freeze({ animation: 'none' as const, completedKey: null });

/** Explicit isolated renderer, inside an existing focused Expo route.
 * Mount only the current keyed host. Local scenes are not registered routes
 * and do not have native stack opening events. Add still waits for positive
 * layout and the existing cancellable scene-frame policy on Android. */
export function IsolatedV10AccountCompositionScreen({ coordinator }: {
  coordinator: IntegratedAccountCompositionNavigation;
}) {
  const { scene, adapter, available, isSceneCurrent, onEntry, onExit } = useIntegratedAccountComposition(coordinator);
  if (!available) return null;
  switch (scene.kind) {
    case 'overview':
      return <IsolatedV10AccountOverviewScreen key={scene.key} adapter={adapter} onEntry={onEntry} isSceneCurrent={isSceneCurrent} />;
    case 'add':
      return <SceneOpeningContext.Provider key={scene.key} value={localOpening}>
        <IsolatedV10IntegratedAddAccountScreen adapter={adapter} entry={scene.entry} onExit={onExit} isSceneCurrent={isSceneCurrent} />
      </SceneOpeningContext.Provider>;
    case 'detail':
      return <IsolatedV10IntegratedAccountDetailScreen key={scene.key} adapter={adapter} entry={scene.entry} onExit={onExit} isSceneCurrent={isSceneCurrent} />;
    case 'manage':
      return <IsolatedV10IntegratedManageAccountsScreen key={scene.key} adapter={adapter} entry={scene.entry}
        onEntry={onEntry} onExit={onExit} isSceneCurrent={isSceneCurrent} />;
  }
}
