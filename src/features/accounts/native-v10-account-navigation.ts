import type { IntegratedAccountEntry, createIntegratedAccountScreenAdapter } from './integrated-account-screen-adapter';

type Adapter = ReturnType<typeof createIntegratedAccountScreenAdapter>;
export type NativeV10EntryKind = IntegratedAccountEntry['target']['kind'];
type Destination = Readonly<{
  pathname: '/add-account' | '/account-detail' | '/(tabs)/more/manage-accounts';
  params: Readonly<{ accountEntry: string }>;
}>;
type PushRouter = { push: (href: Destination) => void };
type ExitRouter = {
  canGoBack(): boolean;
  back(): void;
  replace(href: '/(tabs)/account' | '/(tabs)/more'): void;
};

export type NativeV10EntryLease = Readonly<{
  entry: IntegratedAccountEntry;
  isCurrent(): boolean;
  suspend(): void;
  resume(): boolean;
}>;

// Correlation keys only, not authentication or financial identities. No
// account ID, command, receipt, snapshot or stored financial data in a URL.
// The in-memory pending record and adapter identity are authoritative.
const epoch = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
let sequence = 0;

/** One pending launch per adapter, consumed once by the matching focused
 * native destination. A newer launch replaces an ignored older dispatch.
 * A mounted destination owns its lease; it may survive native blur (Manage
 * underneath Add), but its controller must still enforce native focus. */
export function createNativeV10AccountNavigation(adapter: Pick<Adapter, 'isEntryCurrent'>) {
  const launched = new WeakSet<IntegratedAccountEntry>();
  let pending: Readonly<{ token: string; entry: IntegratedAccountEntry }> | null = null;

  function open(entry: IntegratedAccountEntry, focused: () => boolean, navigate: (token: string) => void): boolean {
    if (!focused() || launched.has(entry) || !adapter.isEntryCurrent(entry, focused)) return false;
    launched.add(entry);
    const request = Object.freeze({ token: epoch + '-' + (++sequence).toString(36), entry });
    pending = request;
    try {
      navigate(request.token);
      return true;
    } catch (error) {
      if (pending === request) pending = null;
      throw error;
    }
  }

  function claim(token: unknown, kind: NativeV10EntryKind, focused: () => boolean): NativeV10EntryLease | null {
    const request = pending;
    if (!request || typeof token !== 'string' || request.token !== token ||
        request.entry.target.kind !== kind || !focused()) return null;
    pending = null;
    if (!adapter.isEntryCurrent(request.entry, focused)) return null;
    let active = true;
    return Object.freeze({
      entry: request.entry,
      isCurrent: () => active,
      suspend() { active = false; },
      // Only the original route mount retains this lease. Effect replay may
      // reattach that mount, never a second consumer of the route token.
      resume() {
        if (!active && !adapter.isEntryCurrent(request.entry, () => true)) return false;
        active = true;
        return true;
      },
    });
  }
  return Object.freeze({ open, claim });
}

const coordinators = new WeakMap<Adapter, ReturnType<typeof createNativeV10AccountNavigation>>();
export function getNativeV10AccountNavigation(adapter: Adapter) {
  let coordinator = coordinators.get(adapter);
  if (!coordinator) {
    coordinator = createNativeV10AccountNavigation(adapter);
    coordinators.set(adapter, coordinator);
  }
  return coordinator;
}

export function openNativeV10AccountEntry(adapter: Adapter, entry: IntegratedAccountEntry,
    focused: () => boolean, router: PushRouter): boolean {
  const pathname = entry.target.kind === 'add' ? '/add-account'
    : entry.target.kind === 'detail' ? '/account-detail' : '/(tabs)/more/manage-accounts';
  return getNativeV10AccountNavigation(adapter).open(entry, focused,
    token => router.push({ pathname, params: { accountEntry: token } }));
}

/** Preserve the existing two-phase Add close policy: unsaved returns to
 * its origin, settled Save/recovery returns to Account. Detail and Manage
 * use their native back stack, with the established safe fallback. */
export function exitNativeV10AccountEntry(kind: NativeV10EntryKind, toAccount: boolean, router: ExitRouter) {
  if (kind === 'add' && toAccount) router.replace('/(tabs)/account');
  else if (router.canGoBack()) router.back();
  else router.replace(kind === 'manage' ? '/(tabs)/more' : '/(tabs)/account');
}
