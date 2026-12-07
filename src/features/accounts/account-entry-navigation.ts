import type { TopBarAction } from '../../shared/ui/top-bar';
import { createSettingsNavigationGate } from '../settings/settings-navigation';

type AccountEntryRouter = {
  push: (href: '/add-account') => void;
  canGoBack: () => boolean;
  back: () => void;
  replace: (href: '/(tabs)/more') => void;
};

/** One focus-scoped gate per entry screen; Add and Manage Back cannot race. */
export function createAccountEntryNavigation() {
  const gate = createSettingsNavigationGate();
  return {
    reset: gate.reset,
    add: (router: AccountEntryRouter) => gate.open(() => router.push('/add-account'), () => {}),
    backFromManage: (router: AccountEntryRouter) => gate.open(() => {
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)/more');
    }, () => {}),
  };
}

/** Same toolbar action and accessible label on Account and Manage Accounts. */
export function accountAddAction(onPress: () => void): TopBarAction {
  return { label: '+', icon: 'add', accessibilityLabel: 'Add Account', onPress };
}
