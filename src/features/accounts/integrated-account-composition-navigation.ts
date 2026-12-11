import type { IntegratedV10Snapshot } from '../../platform/accounts/isolated-account-upgrade-orchestrator';
import type { IntegratedAccountEntry, createIntegratedAccountScreenAdapter } from './integrated-account-screen-adapter';

type Adapter = ReturnType<typeof createIntegratedAccountScreenAdapter>;
type Destination = 'add' | 'detail' | 'manage';
export type IntegratedAccountScene = Readonly<{ key: number; kind: 'overview' }> |
  Readonly<{ key: number; kind: Destination; entry: IntegratedAccountEntry; origin: 'overview' | 'manage' }>;

/** Isolated, in-memory coordination of four existing hosts. The caller
 * supplies the one adapter and retains ownership of the runtime/database.
 * A scene change synchronously invalidates every callback from its origin. */
export function createIntegratedAccountCompositionNavigation(adapter: Adapter) {
  let key = 0;
  const overview = (): IntegratedAccountScene => Object.freeze({ key: ++key, kind: 'overview' });
  let scene = overview();
  let attached: object | null = null;
  const consumed = new WeakSet<IntegratedAccountEntry>();
  const listeners = new Set<() => void>();
  function publish(next: IntegratedAccountScene) {
    scene = next;
    for (const listener of [...listeners]) {
      try { listener(); } catch { /* A subscriber cannot roll back a scene claim. */ }
    }
  }
  function current(token: object, from: IntegratedAccountScene) {
    return attached === token && scene === from;
  }
  function enter(token: object, from: IntegratedAccountScene, entry: IntegratedAccountEntry,
      focused: () => boolean): boolean {
    const allowed = from.kind === 'overview' || (from.kind === 'manage' && entry.target.kind === 'add');
    if (!current(token, from) || !allowed || consumed.has(entry) ||
        !adapter.isEntryCurrent(entry, focused) || !current(token, from)) return false;
    consumed.add(entry);
    publish(Object.freeze({ key: ++key, kind: entry.target.kind, entry,
      origin: from.kind === 'manage' ? 'manage' : 'overview' }));
    return true;
  }
  function attach() {
    if (attached) return null;
    const token = {};
    attached = token;
    publish(overview());
    return Object.freeze({
      isCurrent: (from: IntegratedAccountScene) => current(token, from),
      enter: (from: IntegratedAccountScene, entry: IntegratedAccountEntry, focused: () => boolean) =>
        enter(token, from, entry, focused),
      exit(from: IntegratedAccountScene, entry: IntegratedAccountEntry, focused: () => boolean) {
        if (!current(token, from) || from.kind === 'overview' || from.entry !== entry || !focused() ||
            !current(token, from) || entry.snapshot.runtime.getSnapshot().busy) return false;
        // A verified Save or recovery must return to Account. An ordinary
        // unsaved Add from Manage may return to a freshly admitted Manage
        // scene; never resurrect an old list ticket or an attached editor.
        const shown = adapter.getSnapshot();
        if (from.kind === 'add' && from.origin === 'manage' && shown.status === 'runtime' &&
            adapter.getRuntime(shown) === entry.snapshot.runtime && shown.value.revision === entry.snapshot.value.revision) {
          const next = adapter.captureEntry(shown, { kind: 'manage' }, focused);
          if (next && current(token, from)) {
            consumed.add(next);
            publish(Object.freeze({ key: ++key, kind: 'manage', entry: next, origin: 'overview' }));
            return true;
          }
        }
        if (!current(token, from)) return false;
        publish(overview());
        return true;
      },
      release() {
        if (attached !== token) return false;
        attached = null;
        publish(overview());
        return true;
      },
    });
  }
  return Object.freeze({ adapter, attach,
    getSnapshot: () => scene,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    // The isolated caller's existing Manage entry action supplies the
    // displayed Account scene/snapshot and its live focus gate. No new UI
    // affordance, registered route or serialized navigation parameter.
    openManage(from: IntegratedAccountScene, shown: IntegratedV10Snapshot, focused: () => boolean) {
      const token = attached;
      if (!token || from.kind !== 'overview' || !current(token, from) || !focused()) return false;
      const entry = adapter.captureEntry(shown, { kind: 'manage' }, focused);
      return entry ? enter(token, from, entry, focused) : false;
    },
  });
}
export type IntegratedAccountCompositionNavigation = ReturnType<typeof createIntegratedAccountCompositionNavigation>;
