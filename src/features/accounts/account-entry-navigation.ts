import type { TopBarAction } from '../../shared/ui/top-bar';
import { createSettingsNavigationGate } from '../settings/settings-navigation';
import { scheduleAfterSceneLayout } from '../../shared/ui/scene-presentation-policy';
import type { AccountDetailTarget } from './application/account-history';

type AccountEntryRouter = {
  push: (href: '/add-account') => void;
  canGoBack: () => boolean;
  back: () => void;
  replace: (href: '/(tabs)/more') => void;
};

type AccountDetailRouter = {
  push: (href: { pathname: '/account-detail'; params: AccountDetailTarget }) => void;
};

/** One focus-scoped gate per entry screen; Add, Account Detail and Manage Back cannot race. */
export function createAccountEntryNavigation() {
  const gate = createSettingsNavigationGate();
  return {
    reset: gate.reset,
    add: (router: AccountEntryRouter) => gate.open(() => router.push('/add-account'), () => {}),
    openDetail: (router: AccountDetailRouter, target: AccountDetailTarget, tap: () => void) => gate.open(() => router.push({ pathname: '/account-detail', params: target }), tap),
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

/** One automatic exit attempt per settled successful editor. Failed or ignored
 * navigation leaves the toolbar Close available rather than retrying in a loop. */
export function requestSavedAccountEditorClose(
  attempted: { current: string | null }, editorId: string | null,
  isEligible: (id: string) => boolean, close: () => void,
): boolean {
  if (editorId === null || attempted.current === editorId || !isEligible(editorId)) return false;
  attempted.current = editorId;
  close();
  return true;
}

type AccountEditorRouter = {
  isFocused: () => boolean;
  canGoBack: () => boolean;
  back: () => void;
  replace: (href: '/(tabs)/account') => void;
};

/** The exit latch blocks input, but must never block its own route removal. */
export function accountEditorInteraction(sheetRequested: boolean, menuOpen: boolean, exitRequested: boolean) {
  const overlayRequested = sheetRequested || menuOpen;
  return {
    interactionBlocked: exitRequested || overlayRequested,
    preventRemove: !exitRequested && overlayRequested,
  };
}

/** Phase one: latch, dismiss the keyboard and request a committed render
 * that hides the overlays and releases usePreventRemove. No navigation yet. */
export function requestAccountEditorClose(closing: { current: boolean }, prepare: () => void): boolean {
  if (closing.current) return false;
  closing.current = true;
  try {
    prepare();
    return true;
  } catch (error) {
    closing.current = false;
    throw error;
  }
}

/** Phase two: called only after the exit render committed. Yield through the
 * existing cancellable scene-frame policy so the navigation provider and
 * native overlay receive the released guard. Dispatch one focused route
 * action. If it is ignored, restore the same editor rather than locking it.
 * Focus loss/unmount cancels queued callbacks; refocus clears a stale exit. */
export function scheduleAccountEditorClose(
  closing: { current: boolean }, router: AccountEditorRouter,
  requestFrame: (callback: () => void) => number, cancelFrame: (id: number) => void,
  onRestore: () => void,
): () => void {
  let active = true;
  let cancelRecovery: (() => void) | undefined;
  const restore = () => {
    if (!active || !closing.current) return;
    closing.current = false;
    onRestore();
  };
  const cancelExit = scheduleAfterSceneLayout(requestFrame, cancelFrame, () => {
    if (!active || !closing.current || !router.isFocused()) return;
    try {
      if (router.canGoBack()) router.back();
      else router.replace('/(tabs)/account');
    } catch {
      restore();
      return;
    }
    if (!active) return;
    // Focus reflects navigation state, not the visual transition duration.
    cancelRecovery = scheduleAfterSceneLayout(requestFrame, cancelFrame, () => {
      if (router.isFocused()) restore();
    });
  });
  return () => { active = false; cancelExit(); cancelRecovery?.(); };
}
