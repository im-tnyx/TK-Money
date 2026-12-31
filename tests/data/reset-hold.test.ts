import assert from 'node:assert/strict';
import test from 'node:test';
import { createResetHold, consumeResetHold, reserveResetHold, type ResetHoldBinding } from '../../src/data/maintenance/reset-hold';
import { createHapticFeedbackController } from '../../src/platform/haptic-feedback-controller';
import { playHapticSoft } from '../../src/platform/haptic-feedback-adapter';
import { createMaintenanceCoordinator, type MaintenancePorts } from '../../src/data/maintenance/coordinator';
import { makeBackupPayload } from '../../src/data/backup/container';
import { paymentReminderBackupSchema } from '../../src/data/sqlite/account-upgrade';
import columns from '../../src/data/backup/columns.json';
import { BACKUP_PREFERENCE_KEYS } from '../../src/data/backup/preference-keys';
const initial: ResetHoldBinding = { operationId: 'a'.repeat(32), kind: 'reset-financial',
  uiSession: 'fixture-session', databaseId: 'fixture-db', generation: 3 };
function fixture() {
  let now = 0, active = true, binding = { ...initial }, haptics = 0;
  const tokens: object[] = [], timers = new Map<number, { time: number; callback: () => void }>();
  let serial = 0;
  const hold = createResetHold({
    now: () => now, active: () => active, binding: () => binding,
    soft: () => { haptics++; }, confirmed: token => tokens.push(token),
    schedule(callback, ms) { const id = ++serial; timers.set(id, { time: now + ms, callback }); return () => { timers.delete(id); }; },
  });
  function advance(ms: number) {
    const end = now + ms;
    while (true) {
      const next = [...timers].sort((a,b) => a[1].time - b[1].time)[0];
      if (!next || next[1].time > end) break;
      timers.delete(next[0]); now = next[1].time; next[1].callback();
    }
    now = end;
  }
  return { hold, tokens, timers, advance, haptics: () => haptics, binding: () => binding,
    setBinding(value: ResetHoldBinding) { binding = value; }, deactivate() { active = false; },
    delayed() { now += 3000; const callback = [...timers.values()][0]?.callback; timers.clear(); callback?.(); } };
}
test('footer arm and ordinary tap do not confirm or start unattended countdown', () => {
  const f = fixture(); assert.equal(f.hold.arm(), true); f.advance(10000);
  assert.equal(f.tokens.length, 0); assert.equal(f.timers.size, 0);
  f.hold.press(1); f.advance(100); f.hold.release(); f.advance(10000);
  assert.equal(f.tokens.length, 0); assert.equal(f.hold.getSnapshot().progress, 0);
});
test('4999ms cannot complete and continuous 5000ms issues once with five haptics', () => {
  const f = fixture(); f.hold.arm(); f.hold.press(1); f.advance(4999);
  assert.equal(f.tokens.length, 0); assert.equal(f.haptics(), 4);
  f.advance(1); assert.equal(f.tokens.length, 1); assert.equal(f.haptics(), 5);
  f.advance(10000); assert.equal(f.tokens.length, 1); assert.equal(f.haptics(), 5);
});
for (const reason of ['release', 'pointer-cancel', 'outside', 'multi-touch', 'background', 'focus', 'dismiss', 'unmount', 'supersede']) {
  test(reason + ' invalidates contact, timer and stale completion', () => {
    const f = fixture(); f.hold.arm(); f.hold.press(1); f.advance(1000);
    const stale = [...f.timers.values()][0].callback;
    if (reason === 'release' || reason === 'pointer-cancel') f.hold.release();
    else if (reason === 'outside') f.hold.move(1, false);
    else if (reason === 'multi-touch') f.hold.press(2, 2);
    else f.hold.invalidate();
    f.advance(10000); stale();
    assert.equal(f.tokens.length, 0); assert.equal(f.haptics(), 1); assert.equal(f.timers.size, 0);
  });
}
test('uncertain delayed contact cannot burst haptics or confirm', () => {
  const f = fixture(); f.hold.arm(); f.hold.press(1); f.delayed();
  assert.equal(f.tokens.length, 0); assert.equal(f.haptics(), 0);
});
test('evidence is opaque, single use and bound to operation, kind, session, DB and generation', () => {
  const f = fixture(); f.hold.arm(); f.hold.press(1); f.advance(5000);
  const token = f.tokens[0];
  for (const changed of [{ operationId: 'b'.repeat(32) }, { kind: 'reset-app' as const }, { uiSession: 'other' },
    { databaseId: 'other' }, { generation: 4 }]) assert.equal(consumeResetHold(token, { ...initial, ...changed }), false);
  assert.equal(consumeResetHold({}, initial), false);
  assert.equal(consumeResetHold({ confirmed: true, duration: 5000 }, initial), false);
  assert.equal(consumeResetHold('RESET', initial), false);
  assert.equal(consumeResetHold(token, initial), true);
  assert.equal(consumeResetHold(token, initial), false);
});
test('unconsumed evidence expires and release/completion race fails closed', () => {
  for (const mode of ['release', 'expiry']) {
    const f = fixture(); f.hold.arm(); f.hold.press(1); f.advance(5000);
    if (mode === 'release') f.hold.release(); else f.advance(501);
    assert.equal(consumeResetHold(f.tokens[0], initial), false);
  }
});
test('changed binding or inactive session during contact prevents completion', () => {
  for (const mode of ['generation', 'inactive']) {
    const f = fixture(); f.hold.arm(); f.hold.press(1); f.advance(1000);
    if (mode === 'generation') f.setBinding({ ...initial, generation: 4 }); else f.deactivate();
    f.advance(4000); assert.equal(f.tokens.length, 0);
  }
});
test('preview hold never issues destructive evidence', () => {
  let time = 0, tick: (() => void) | undefined, previews = 0, issued = 0;
  const hold = createResetHold({ now: () => time, binding: () => null, active: () => true, soft() {},
    schedule(callback) { tick = callback; return () => { tick = undefined; }; },
    previewOnly: true, previewComplete() { previews++; }, confirmed() { issued++; } });
  hold.arm(); hold.press(1);
  for (let i=0;i<313;i++) { time += i===312?8:16; tick?.(); }
  assert.equal(previews, 1); assert.equal(issued, 0);
});
test('soft haptics respect readiness, Off, read failures and best-effort adapter errors', async () => {
  for (const enabled of [false, true]) {
    let soft = 0;
    const controller = createHapticFeedbackController({ read: async () => enabled, write: async () => {},
      playTap() {}, playSoft() { soft++; } });
    controller.soft(); assert.equal(soft, 0); await controller.hydrate(); controller.soft();
    assert.equal(soft, enabled ? 1 : 0);
  }
  const failed = createHapticFeedbackController({ read: async () => { throw Error('read'); }, write: async () => {},
    playTap() {}, playSoft() { assert.fail('read error must suppress'); } });
  await failed.hydrate(); failed.soft();
  assert.doesNotThrow(() => playHapticSoft(async () => { throw Error('hardware'); }));
});

test('haptic failure cannot shortcut or fail a continuous valid hold', () => {
  let now = 0, tick: (() => void) | undefined, confirmations = 0;
  const hold = createResetHold({ now: () => now, binding: () => initial, active: () => true,
    soft() { throw Error('unavailable actuator'); },
    schedule(next) { tick = next; return () => { tick = undefined; }; },
    confirmed() { confirmations++; } });
  hold.arm(); hold.press(1);
  for (let i=0;i<313;i++) { now += i===312?8:16; tick?.(); }
  assert.equal(confirmations, 1);
});

test('coordinator refuses legacy typed Reset while Restore still requires typed RESTORE', async () => {
  let claims = 0;
  const ports = {
    prerequisites: async () => [], claimExclusive: async () => { claims++; },
    isCurrent: () => true, loadIntent: async () => { throw Error('stop after admission observation'); },
  } as unknown as MaintenancePorts;
  const coordinator = createMaintenanceCoordinator(ports);
  const target = makeBackupPayload({ schemaVersion: 11, schema: paymentReminderBackupSchema(),
    tables: Object.entries(columns).map(([name, fields]) => ({ name, columns: fields, rows: [] })),
    accountCount: 0, databaseBytes: 0 }, BACKUP_PREFERENCE_KEYS.map(key => [key, null]), '2026-12-13T00:00:00.000Z');
  const request = { id: initial.operationId, kind: 'reset-financial' as const, typed: 'RESET', createdAt: target.createdAt, artifactId: null };
  assert.equal(await coordinator.start(request, target), false); assert.equal(claims, 0);
  assert.equal(await coordinator.start({ ...request, kind: 'restore' }, target), false); assert.equal(claims, 0);
  assert.equal(await coordinator.start({ ...request, kind: 'restore', typed: 'RESTORE' }, target), false);
  assert.equal(claims, 1);
});

test('native preparation reserves completed hold once and preserves expiry and invalidation', () => {
  const f = fixture(); f.hold.arm(); f.hold.press(1); f.advance(5000);
  const token = f.tokens[0];
  assert.equal(reserveResetHold(token, initial), true);
  assert.equal(reserveResetHold(token, initial), false);
  f.hold.release(); // The completed gesture is now owned by bounded preparation.
  f.advance(1000);
  assert.equal(consumeResetHold(token, initial), true);
  assert.equal(consumeResetHold(token, initial), false);
  const cancelled = fixture(); cancelled.hold.arm(); cancelled.hold.press(1); cancelled.advance(5000);
  assert.equal(reserveResetHold(cancelled.tokens[0], initial), true);
  cancelled.hold.invalidate();
  assert.equal(consumeResetHold(cancelled.tokens[0], initial), false);
  const expired = fixture(); expired.hold.arm(); expired.hold.press(1); expired.advance(5000);
  assert.equal(reserveResetHold(expired.tokens[0], initial), true); expired.advance(15001);
  assert.equal(consumeResetHold(expired.tokens[0], initial), false);
});
