import assert from 'node:assert/strict';
import test from 'node:test';
import { createIsolatedResetUi, resetOperationForDialog } from '../../src/features/settings/reset-integration';
import type { MaintenanceIntent } from '../../src/data/maintenance/coordinator';
import { BACKUP_PREFERENCE_KEYS } from '../../src/data/backup/preference-keys';
const request = { id: 'a'.repeat(32), typed: 'RESET' }; // Synthetic explicit evidence, never product input.
function fixture() {
  let now = 0, active = true, calls = 0, recovery = 0;
  let intent: MaintenanceIntent | null = null, succeeds = true;
  let delay: Promise<void> | undefined;
  const timers = new Set<() => void>();
  const make = () => createIsolatedResetUi({
    kind: 'reset-financial',
    now: () => now, available: () => active,
    schedule(callback) { timers.add(callback); return () => { timers.delete(callback); }; },
    loadIntent: async () => intent,
    engine: {
      async start(input) {
        calls++; if (delay) await delay;
        if (succeeds) intent = { version: 1, kind: 'reset-financial', phase: 'complete',
          id: input.id, scope: 'synthetic-ui', createdAt: '2026-12-13T00:00:00.000Z',
          sourceDigest: 'b'.repeat(64), targetDigest: 'c'.repeat(64), artifactId: null,
          preferences: BACKUP_PREFERENCE_KEYS.map(key => [key, null]), databaseAttempted: true };
        return succeeds;
      },
      async resume() { recovery++; return succeeds; },
    },
  });
  const ui = make();
  return { ui, make, timers, calls: () => calls, recovery: () => recovery,
    disable: () => { active = false; },
    pending: () => { succeeds = false; },
    delay: (promise: Promise<void>) => { delay = promise; },
    setIntent: (value: MaintenanceIntent) => { intent = value; },
    intent: () => intent,
    finishCountdown() { now = 5000; for (const tick of [...timers]) { timers.delete(tick); tick(); } },
  };
}
test('Reset rows map only to their fixed operation kinds', () => {
  assert.equal(resetOperationForDialog('reset-financial'), 'reset-financial');
  assert.equal(resetOperationForDialog('reset-app'), 'reset-app');
  for (const value of [null, 'restore', 'reset', 'RESET']) assert.equal(resetOperationForDialog(value), null);
});
test('five seconds reaches pending confirmation with zero engine invocations', () => {
  const f = fixture(); assert.equal(f.ui.countdown(), true); f.finishCountdown();
  assert.deepEqual(f.ui.getSnapshot(), { stage: 'pending-confirmation', seconds: 0 });
  assert.equal(f.calls(), 0);
});
for (const reason of ['cancel', 'dismiss', 'focus', 'background', 'new-session']) {
  test(reason + ' invalidates timer and stale callback before admission', async () => {
    const f = fixture(); f.ui.countdown(); const tick = [...f.timers][0];
    f.ui.invalidate(); f.finishCountdown(); tick();
    assert.equal(f.timers.size, 0);
    assert.equal(await f.ui.submit(request), false);
    assert.equal(f.calls(), 0);
  });
}
test('missing confirmation and unavailable session cannot dispatch', async () => {
  const f = fixture(); f.ui.countdown(); f.finishCountdown();
  for (const typed of ['', 'reset', 'true']) assert.equal(await f.ui.submit({ ...request, typed }), false);
  f.disable(); assert.equal(await f.ui.submit(request), false); assert.equal(f.calls(), 0);
});
test('duplicate submissions and stale async completion cannot display Done', async () => {
  const f = fixture(); let release!: () => void;
  f.delay(new Promise<void>(resolve => { release = resolve; }));
  f.ui.countdown(); f.finishCountdown();
  const pending = f.ui.submit(request);
  await Promise.resolve(); await Promise.resolve();
  assert.equal(await f.ui.submit(request), false);
  f.ui.invalidate(); release(); assert.equal(await pending, false);
  assert.equal(f.ui.getSnapshot().stage, 'pending-recovery');
  assert.equal(f.calls(), 1);
});
test('resolved false and missing durable complete record never display success', async () => {
  const f = fixture(); f.pending(); f.ui.countdown(); f.finishCountdown();
  assert.equal(await f.ui.submit(request), false);
  assert.equal(f.ui.getSnapshot().stage, 'pending-recovery');
});
test('completed matching intent is required and remount recovery never fresh-starts', async () => {
  const f = fixture(); f.ui.countdown(); f.finishCountdown();
  assert.equal(await f.ui.submit(request), true);
  assert.equal(f.ui.getSnapshot().stage, 'verified-complete');
  const recovered = f.make();
  assert.equal(await recovered.recover(), true); assert.equal(f.calls(), 1); assert.equal(f.recovery(), 1);
  f.setIntent({ ...f.intent()!, kind: 'reset-app' });
  assert.equal(await f.make().recover(), false); assert.equal(f.recovery(), 1);
});
