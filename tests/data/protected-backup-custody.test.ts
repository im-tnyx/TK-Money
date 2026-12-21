import assert from 'node:assert/strict';
import test from 'node:test';
import { createProtectedCustody, CustodyError } from '../../src/data/backup/protected-custody';
import { createNativeProtectedStore, type NativeSecureStore } from '../../src/platform/backup/native-protected-store';
import { prepareRecoveryEnrollment, canRetireRecoveryKey } from '../../src/data/backup/v2-recovery';
import { candidateAdmission, candidateRandom, protectedFixture } from '../fixtures/backup-candidate';

const make = (f: ReturnType<typeof protectedFixture>, now?: () => number) => createProtectedCustody(candidateAdmission(), f.store, f.random, now);
test('first Off enrollment only becomes ready after confirmed protected commit and independent restart readback', async () => {
  const f = protectedFixture(), custody = make(f);
  assert.equal(await custody.inspect(), 'unconfigured');
  const draft = await custody.begin('off');
  assert.equal(custody.getSnapshot().phase, 'recovery-confirmation-pending');
  assert.match(draft.code, /^TKR1-/);
  await assert.rejects(custody.withKeys(async () => {}));
  assert.equal(await draft.confirm('wrong'), false);
  const code = draft.code;
  assert.equal(await draft.confirm(code), true); assert.equal(draft.code, '');
  assert.equal(await draft.confirm(code), false);
  assert.equal(await make(f).inspect(), 'ready');
  assert.ok(f.generated.every(b => b.every(value => value === 0)));
  let borrowed: Uint8Array[] = [];
  await custody.withKeys(async (roots, integrity) => { borrowed = [roots.device.root, roots.recovery.root, integrity]; assert.ok(borrowed.every(b => b.some(Boolean))); });
  assert.ok(borrowed.every(b => b.every(v => v === 0)));
  await assert.rejects(custody.begin('off')); // Existing roots are not overwritten.
  assert.ok(!JSON.stringify(custody.getSnapshot()).includes(code));
});

test('On persists the derived KEK and public salt, never the password; future operations need no password input', async () => {
  const f = protectedFixture(), custody = make(f), password = 'synthetic password several words';
  const draft = await custody.begin('on', password);
  assert.equal(await draft.confirm(draft.code), true);
  assert.ok([...f.records.values()].every(v => !v.includes(password)));
  await custody.withKeys(async roots => { assert.equal(roots.password?.root.length, 32); assert.equal(roots.password?.salt.length, 16); });
  assert.equal(await make(f).inspect(), 'ready');
});

test('cancellation, invalidation, expired enrollment and stale callbacks cannot claim readiness', async () => {
  for (const action of ['cancel', 'invalidate', 'expire'] as const) {
    const f = protectedFixture(); let now = 10; const custody = make(f, () => now), draft = await custody.begin('off'), code = draft.code;
    if (action === 'cancel') draft.cancel(); else if (action === 'invalidate') custody.invalidate(); else now += 300_001;
    assert.equal(draft.code, ''); assert.equal(await draft.confirm(code), false);
    await assert.rejects(custody.withKeys(async () => {}));
    assert.equal(await make(f).inspect(), 'recovery-required');
    const before = [...f.records]; await assert.rejects(make(f).begin('off')); assert.deepEqual([...f.records], before);
  }
});

test('every protected preparation operation can be interrupted or lose its response without silently replacing persisted roots', async () => {
  const baseline = protectedFixture(); await make(baseline).begin('off'); const operations = baseline.count;
  for (const lost of [false, true]) for (let at = 1; at <= operations; at++) {
    const f = protectedFixture(); f.fault(at, lost); const custody = make(f);
    try { const draft = await custody.begin('off'); draft.cancel(); } catch { /* process stopped */ }
    f.clearFault(); const restarted = make(f), state = await restarted.inspect();
    assert.ok(state === 'unconfigured' || state === 'recovery-required', `${at}/${lost}: ${state}`);
    assert.ok(f.generated.every(b => b.every(v => v === 0)));
    if (state !== 'unconfigured') { const before = [...f.records]; await assert.rejects(restarted.begin('off')); assert.deepEqual([...f.records], before); }
  }
});

test('every confirmation storage operation recovers only a validated, durably confirmed generation', async () => {
  const baseline = protectedFixture(), original = make(baseline), initial = await original.begin('off'); baseline.fault(-1);
  await initial.confirm(initial.code); const operations = baseline.count;
  for (const lost of [false, true]) for (let at = 1; at <= operations; at++) {
    const f = protectedFixture(), custody = make(f), draft = await custody.begin('off'); f.fault(at, lost);
    const code = draft.code; await draft.confirm(code); f.clearFault();
    const resumed = make(f), phase = await resumed.inspect();
    assert.ok(['ready', 'recovery-required'].includes(phase), `${at}/${lost}: ${phase}`);
    assert.equal(await draft.confirm(code), false); assert.equal(draft.code, '');
    if (phase === 'ready') await resumed.withKeys(async roots => { assert.equal(roots.recovery.root.length, 32); });
  }
});

test('missing, corrupt, transplanted or invalidated protected keys refuse operation and preserve inventory', async () => {
  for (const kind of ['missing', 'corrupt', 'transplant', 'invalidated'] as const) {
    const f = protectedFixture(), custody = make(f), draft = await custody.begin('off'); await draft.confirm(draft.code);
    const name = [...f.records.keys()].find(k => k.endsWith('.recovery'))!;
    if (kind === 'missing') f.records.delete(name);
    if (kind === 'corrupt') f.records.set(name, '{');
    if (kind === 'transplant') { const row = JSON.parse(f.records.get(name)!); row.generation = 'f'.repeat(32); f.records.set(name, JSON.stringify(row)); }
    if (kind === 'invalidated') (f.store as { read: typeof f.store.read }).read = async () => { throw new CustodyError('invalidated'); };
    const restart = make(f); assert.equal(await restart.inspect(), kind === 'invalidated' ? 'invalidated' : 'recovery-required');
    await assert.rejects(restart.withKeys(async () => {}));
  }
});

test('native adapter awaits availability/write/read, fixes strongest iOS policy, and sanitizes SDK failures', async () => {
  const calls: unknown[] = [], data = new Map<string, string>(); let available = true, error: unknown = null, locked = false;
  const sdk: NativeSecureStore = { WHEN_PASSCODE_SET_THIS_DEVICE_ONLY: 7,
    isAvailableAsync: async () => available,
    getItemAsync: async (name, policy) => { if (error) throw error; calls.push(policy); return data.get(name) ?? null; },
    setItemAsync: async (name, value, policy) => { if (error) throw error; await Promise.resolve(); calls.push(policy); data.set(name, value); },
  };
  const store = createNativeProtectedStore(sdk, { history: protectedFixture().history, exclusive: work => work(), assertWindow() { if (locked) throw new CustodyError('locked'); } });
  await store.write('test', 'synthetic'); assert.equal(await store.read('test'), 'synthetic');
  assert.deepEqual(calls[0], { keychainService: 'tkmoney.backup.candidate.v1', keychainAccessible: 7, requireAuthentication: false });
  for (const [code, state] of [['ERR_SECURESTORE_LOCKED', 'locked'], ['ERR_SECURESTORE_INVALIDATED', 'invalidated'], ['ERR_UNKNOWN', 'unavailable']]) {
    error = { code, message: 'must not leak secret' }; await assert.rejects(store.read('test'), e => e instanceof CustodyError && e.state === state && !e.message.includes('secret'));
  }
  error = null; available = false; await assert.rejects(store.read('test')); available = true;
  locked = true; await assert.rejects(store.read('test'), e => e instanceof CustodyError && e.state === 'locked');
});

test('recovery random buffer ownership, bounded lifetime and missing versus verified-empty inventory are explicit', async () => {
  let now = 0; const generated = await candidateRandom(32);
  const enrollment = await prepareRecoveryEnrollment(async () => generated, { now: () => now, lifetimeMs: 10 });
  assert.ok(generated.every(v => v === 0)); const code = enrollment.code;
  now = 11; assert.equal(enrollment.code, ''); assert.equal(enrollment.status, 'expired'); assert.equal(enrollment.confirm(code), false);
  assert.equal(canRetireRecoveryKey(null, new Set(), new Set()), false);
  assert.equal(canRetireRecoveryKey([], new Set(), new Set()), true);
});

test('mode replacement interruption at every protected operation retains prior credentials and safely reconciles a confirmed successor', async () => {
  const baseline = protectedFixture(), b = make(baseline), first = await b.begin('off'); await first.confirm(first.code);
  baseline.fault(-1); await b.changeMode('off'); const operations = baseline.count;
  for (const lost of [false, true]) for (let at = 1; at <= operations; at++) {
    const f = protectedFixture(), custody = make(f), initial = await custody.begin('off'); await initial.confirm(initial.code);
    const original = new Map([...f.records].filter(([name]) => !name.endsWith('.intent') && !name.endsWith('.commit')));
    f.fault(at, lost); try { await custody.changeMode('off'); } catch { /* synthetic process interruption */ } f.clearFault();
    const restart = make(f); assert.equal(await restart.inspect(), 'ready', `${at}/${lost}`);
    for (const [name, value] of original) assert.equal(f.records.get(name), value);
    assert.ok(f.generated.every(bytes => bytes.every(v => v === 0)));
  }
});

test('invalidation during an admitted asynchronous key operation suppresses the stale result and clears borrowed roots', async () => {
  const f = protectedFixture(), custody = make(f), draft = await custody.begin('off'); await draft.confirm(draft.code);
  let roots: Uint8Array | undefined;
  await assert.rejects(custody.withKeys(async keys => { roots = keys.device.root; custody.invalidate(); await Promise.resolve(); return 'must not publish'; }));
  assert.ok(roots?.every(v => v === 0)); assert.equal(custody.getSnapshot().phase, 'invalidated');
});

test('key loss during an admitted operation retires stale Ready and preserves enrollment history', async () => {
  for (const complete of [false, true]) {
    const f = protectedFixture(), custody = make(f), draft = await custody.begin('off'); await draft.confirm(draft.code);
    if (complete) f.records.clear(); else f.records.delete([...f.records.keys()].find(k => k.endsWith('.device'))!);
    await assert.rejects(custody.withKeys(async () => {})); assert.equal(custody.getSnapshot().phase, 'recovery-required');
    await assert.rejects(make(f).begin('off'));
  }
});
