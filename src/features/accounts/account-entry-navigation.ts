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

type AccountEditorRouter = {
  canGoBack: () => boolean;
  back: () => void;
  replace: (href: '/(tabs)/account') => void;
};

/** Toolbar Close is an explicit route exit, not an overlay dismissal.
 * Latch before preparing the exit, so rapid taps and old native callbacks
 * cannot reopen the picker or remove another route. */
export function requestAccountEditorClose(closing: { current: boolean }, router: AccountEditorRouter, prepare: () => void): boolean {
  if (closing.current) return false;
  closing.current = true;
  try {
    prepare();
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/account');
    return true;
  } catch (error) {
    closing.current = false;
    throw error;
  }
}

/** Continue only an explicitly requested editor exit. An ordinary route
 * removal attempt while an overlay is active dismisses that overlay first. */
export function accountEditorRemovalIntent(explicitClose: boolean, menuOpen: boolean) {
  return explicitClose ? 'exit' as const : menuOpen ? 'dismiss-menu' as const : 'dismiss-sheet' as const;
}
