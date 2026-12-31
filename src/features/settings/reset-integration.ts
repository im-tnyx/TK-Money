import { createResetPreview } from './reset-preview';
import { validateMaintenanceIntent, type MaintenanceIntent } from '../../data/maintenance/coordinator';
import type { ResetHoldBinding } from '../../data/maintenance/reset-hold';

export const resetOperationForDialog = (dialog: string | null) =>
  dialog === 'reset-financial' || dialog === 'reset-app' ? dialog : null;
type Kind = NonNullable<ReturnType<typeof resetOperationForDialog>>;
type Stage = 'preview' | 'countdown' | 'pending-confirmation' | 'executing' | 'pending-recovery' | 'blocked' | 'verified-complete';

/** Isolated lifecycle adapter. Not registered by the product hook. A caller
 * supplies the selected isolated engine and actual durable intent observation.
 * No confirmation is synthesized, retained across countdowns or issued here. */
export function createIsolatedResetUi(ports: {
  kind: Kind;
  engine: { start(request: { id: string; typed?: string; hold?: unknown }): Promise<boolean>; resume(): Promise<boolean> };
  holdBinding?(): ResetHoldBinding | null;
  loadIntent(): Promise<MaintenanceIntent | null>;
  available(): boolean;
  now(): number;
  schedule(callback: () => void, delayMs: number): () => void;
}) {
  const preview = createResetPreview(ports);
  let stage: Stage = 'preview', generation = 0, busy = false;
  const listeners = new Set<() => void>();
  function publish(next: Stage) {
    stage = next;
    for (const listener of [...listeners]) listener();
  }
  preview.subscribe(() => {
    if (busy) return;
    const value = preview.getSnapshot();
    publish(value.stage === 'complete' ? 'pending-confirmation' : value.stage === 'countdown' ? 'countdown' : 'preview');
  });
  async function complete(issued: number, id: string, ok: boolean) {
    const intent = await ports.loadIntent();
    if (issued !== generation) return false;
    if (!ports.available()) { publish('pending-recovery'); return false; }
    if (intent) validateMaintenanceIntent(intent);
    // Engine true means coordinator verified the full lifecycle. The retained
    // record must independently match this operation and its completed phase.
    const verified = ok && intent?.id === id && intent.kind === ports.kind &&
      intent.databaseAttempted === true && intent.phase === 'complete';
    publish(verified ? 'verified-complete' : 'pending-recovery');
    return !!verified;
  }
  return Object.freeze({
    kind: ports.kind,
    getSnapshot: () => ({ stage, seconds: preview.getSnapshot().seconds }),
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    countdown() {
      if (busy || !['preview', 'blocked'].includes(stage) || !ports.available()) return false;
      generation++;
      return preview.start(ports.available);
    },
    invalidate() {
      generation++;
      preview.cancel();
      publish(busy ? 'pending-recovery' : 'preview');
    },
    async holdConfirmed(value: object) {
      const binding = ports.holdBinding?.();
      if (!binding || busy || binding.kind !== ports.kind || !ports.available()) return false;
      publish('pending-confirmation');
      return this.submit({ id: binding.operationId, hold: value });
    },
    async submit(request: { id: string; typed?: string; hold?: unknown }) {
      if (busy || stage !== 'pending-confirmation' || (ports.holdBinding ? !request.hold : request.typed !== 'RESET') ||
          !/^[a-f0-9]{32}$/.test(request.id) || !ports.available()) return false;
      const issued = generation;
      busy = true;
      publish('executing');
      try {
        // A remount with pending intent must recover, never issue a fresh start.
        const pending = await ports.loadIntent();
        if (pending) validateMaintenanceIntent(pending);
        if (pending && pending.phase !== 'complete') { publish('pending-recovery'); return false; }
        if (issued !== generation || !ports.available()) { publish('blocked'); return false; }
        return await complete(issued, request.id, await ports.engine.start(request));
      } catch { if (issued === generation) publish('pending-recovery'); return false; }
      finally { busy = false; }
    },
    async recover() {
      if (busy || !ports.available()) return false;
      busy = true;
      const issued = generation;
      try {
        const intent = await ports.loadIntent();
        if (intent) validateMaintenanceIntent(intent);
        if (!intent || intent.kind !== ports.kind || issued !== generation) { publish('blocked'); return false; }
        publish('pending-recovery');
        return await complete(issued, intent.id, await ports.engine.resume());
      } catch { if (issued === generation) publish('pending-recovery'); return false; }
      finally { busy = false; }
    },
  });
}
