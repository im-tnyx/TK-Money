type StartupOwner = Readonly<{ initialize(): Promise<boolean> }>;
export type AccountStartupState = 'idle' | 'running' | 'timed-out' | 'settled';
type Schedule = (callback: () => void, milliseconds: number) => () => void;

/** Deadline bounds presentation only. Never close, cancel, retry or replace the
 * owner when SQLite is still running. Completion remains observed after timeout. */
export function createAccountStorageStartup(owner: StartupOwner, timeoutMs = 8000,
    schedule: Schedule = (callback, milliseconds) => {
      const timer = setTimeout(callback, milliseconds);
      return () => clearTimeout(timer);
    }) {
  let state: AccountStartupState = 'idle';
  let task: Promise<void> | undefined;
  const listeners = new Set<() => void>();
  function publish(next: AccountStartupState) {
    state = next;
    for (const listener of [...listeners]) { try { listener(); } catch { /* observer isolation */ } }
  }
  return Object.freeze({
    getSnapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    start(): Promise<void> {
      if (task) return task;
      // Install the shared task before publishing or calling any external code.
      let finish!: () => void;
      task = new Promise<void>(resolve => { finish = resolve; });
      publish('running');
      const cancel = schedule(() => { publish('timed-out'); finish(); }, timeoutMs);
      void Promise.resolve().then(() => owner.initialize()).catch(() => false).then(() => {
        cancel();
        publish('settled');
        finish();
      });
      return task;
    },
  });
}

type Startup = ReturnType<typeof createAccountStorageStartup>;
const key = Symbol.for('tk-money.v10-development.startup');
/** Retain the coordinator for the canonical owner across Fast Refresh/remounts. */
export function getAccountStorageStartup(owner: StartupOwner): Startup {
  const runtime = globalThis as typeof globalThis & { [key]?: WeakMap<StartupOwner, Startup> };
  let registry = runtime[key];
  if (!registry) {
    registry = new WeakMap();
    Object.defineProperty(runtime, key, { value: registry, configurable: false, writable: false });
  }
  let startup = registry.get(owner);
  if (!startup) { startup = createAccountStorageStartup(owner); registry.set(owner, startup); }
  return startup;
}
