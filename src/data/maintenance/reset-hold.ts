export type ResetHoldBinding = Readonly<{
  operationId: string; kind: 'reset-financial' | 'reset-app';
  uiSession: string; databaseId: string; generation: number;
}>;
type Entry = { binding: ResetHoldBinding; expires: number; live: boolean; used: boolean; reserved?: boolean; now(): number };
type HoldPhase = 'confirm' | 'ready' | 'holding' | 'finished';
const evidence = new WeakMap<object, Entry>();
function same(a: ResetHoldBinding, b: ResetHoldBinding) {
  return a.operationId === b.operationId && a.kind === b.kind && a.uiSession === b.uiSession &&
    a.databaseId === b.databaseId && a.generation === b.generation;
}
/** Consumption only. No arbitrary completed-confirmation issuer is exported. */
export function resetHoldReady(value: unknown, expected: ResetHoldBinding): boolean {
  if (!value || typeof value !== 'object') return false;
  const entry = evidence.get(value);
  if (!entry || !entry.live || entry.used || entry.now() > entry.expires || !same(entry.binding, expected)) return false;
  return true;
}
export function consumeResetHold(value: unknown, expected: ResetHoldBinding): boolean {
  if (!resetHoldReady(value, expected)) return false;
  evidence.get(value as object)!.used = true;
  return true;
}

/** Reserve the real completed gesture before bounded native preparation.
 * Same opaque evidence, binding and invalidation; never issues confirmation. */
export function reserveResetHold(value: unknown, expected: ResetHoldBinding): boolean {
  if (!resetHoldReady(value, expected)) return false;
  const entry = evidence.get(value as object)!;
  if (entry.reserved) return false;
  entry.reserved = true;
  entry.expires = entry.now() + 15000;
  return true;
}

/** Gesture lifecycle for an isolated confirmation path, never native owner proof.
 * Clocks, binding observations and contact events are trusted composition inputs.
 * Product usage has no destructive engine/capability bound to this controller. */
export function createResetHold(ports: {
  now(): number;
  schedule(callback: () => void, ms: number): () => void;
  binding(): ResetHoldBinding | null;
  active(): boolean;
  soft(): void;
  confirmed(value: object): void;
  previewOnly?: boolean;
  previewComplete?(): void;
}) {
  let phase: HoldPhase = 'confirm';
  let progress = 0, pointer: number | null = null, started = 0, last = 0, second = 0, version = 0;
  let expected: ResetHoldBinding | null = null, cancelTimer: (() => void) | undefined, issued: Entry | undefined;
  const listeners = new Set<() => void>();
  let snapshot: { phase: HoldPhase; progress: number; seconds: number } = { phase, progress, seconds: 5 };
  const publish = () => {
    snapshot = { phase, progress, seconds: Math.max(1, 5 - second) };
    for (const listener of [...listeners]) listener();
  };
  function cancel(reset = false) {
    version++; cancelTimer?.(); cancelTimer = undefined;
    if (issued && !issued.used) issued.live = false;
    pointer = null; progress = 0; second = 0; expected = null;
    phase = reset ? 'confirm' : 'ready'; publish();
  }
  const valid = () => ports.active() && (ports.previewOnly ? true :
    expected !== null && ports.binding() !== null && same(expected, ports.binding()!));
  return Object.freeze({
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    arm() { if (phase !== 'confirm' || !ports.active()) return false; phase = 'ready'; publish(); return true; },
    invalidate: () => cancel(true),
    release() { if (phase === 'holding' || (issued && !issued.used && !issued.reserved)) cancel(); },
    move(id: number, inside: boolean, count = 1) { if (phase === 'holding' && (pointer !== id || !inside || count !== 1)) cancel(); },
    press(id: number, count = 1) {
      if (phase === 'holding') { cancel(); return false; }
      if (phase !== 'ready' || count !== 1 || !ports.active()) return false;
      const binding = ports.binding();
      if (!ports.previewOnly && (!binding || !/^[a-f0-9]{32}$/.test(binding.operationId) || !binding.uiSession || !binding.databaseId ||
          !Number.isSafeInteger(binding.generation) || binding.generation < 0)) return false;
      expected = binding ? { ...binding } : null; pointer = id; started = last = ports.now(); phase = 'holding';
      const stamp = ++version;
      function tick() {
        if (stamp !== version || phase !== 'holding') return;
        const now = ports.now();
        // Suspended/event-starved contact is uncertain. Never replay missed haptics.
        if (!valid() || now < last || now - last > 250) { cancel(); return; }
        last = now;
        const elapsed = Math.max(0, now - started), completed = Math.min(5, Math.floor(elapsed / 1000));
        progress = Math.min(1, elapsed / 5000);
        if (completed > second) {
          const one = completed === second + 1;
          second = completed;
          if (one) { try { ports.soft(); } catch { /* Best effort presentation only. */ } }
        }
        if (elapsed >= 5000) {
          phase = 'finished'; cancelTimer = undefined;
          if (ports.previewOnly) { publish(); ports.previewComplete?.(); return; }
          const token = Object.freeze({});
          issued = { binding: expected!, expires: now + 500, live: true, used: false, now: ports.now };
          evidence.set(token, issued); publish(); ports.confirmed(token); return;
        }
        publish();
        if (stamp === version) cancelTimer = ports.schedule(tick, Math.min(16, 5000 - elapsed, 1000 - elapsed % 1000));
      }
      publish(); cancelTimer = ports.schedule(tick, 16); return true;
    },
  });
}
