import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createNativeSecureStoreFixture, createSecureStoreFixture, SECURE_STORE_FIXTURE_ITEM } from '../native/secure-store-fixture';

const marker = 'tk-money-public-secure-store-fixture-v1';
const inspect = { type: 'inspect' } as const;
const initialize = { type: 'initialize', freshInstallationConfirmed: true } as const;
type Scenario = { unavailable?: boolean; readError?: boolean; writeError?: boolean; lostResponse?: boolean; discard?: boolean; value?: string };
function fixture(scenario: Scenario = {}) {
  let value = scenario.value ?? null;
  let writes = 0;
  let reads = 0;
  const store = {
    available: async () => !scenario.unavailable,
    read: async (item: string) => {
      assert.equal(item, SECURE_STORE_FIXTURE_ITEM);
      reads++;
      if (scenario.readError) throw new Error('synthetic private value');
      return value;
    },
    write: async (item: string, next: string) => {
      assert.equal(item, SECURE_STORE_FIXTURE_ITEM);
      assert.equal(next, marker);
      writes++;
      if (scenario.writeError) throw new Error('synthetic private path');
      if (!scenario.discard) value = next;
      if (scenario.lostResponse) throw new Error('synthetic lost response');
    },
  };
  return { store, counts: () => [reads, writes], lose: () => { value = null; } };
}

test('inspect never writes; explicit fresh initialization verifies marker and is idempotent', async () => {
  const f = fixture(); const run = createSecureStoreFixture(f.store);
  assert.deepEqual(await run(inspect), { status: 'missing' });
  assert.deepEqual(f.counts(), [1, 0]);
  assert.deepEqual(await run(initialize), { status: 'created' });
  assert.deepEqual(await run(initialize), { status: 'verified' });
  assert.deepEqual(f.counts(), [4, 1]);
  // Simulate a new JS owner with the same store; actual native relaunch is separate.
  assert.deepEqual(await createSecureStoreFixture(f.store)(inspect), { status: 'verified' });
  assert.deepEqual(f.counts(), [5, 1]);
});

test('unavailable store and read failure cannot write or expose native errors', async () => {
  for (const [scenario, stage] of [[{ unavailable: true }, 'availability'], [{ readError: true }, 'read']] as const) {
    const f = fixture(scenario);
    assert.deepEqual(await createSecureStoreFixture(f.store)(initialize), { status: 'blocked', stage });
    assert.equal(f.counts()[1], 0);
  }
});

test('unexpected existing value never gets overwritten', async () => {
  const f = fixture({ value: 'different evidence' }); const run = createSecureStoreFixture(f.store);
  assert.deepEqual(await run(inspect), { status: 'blocked', stage: 'conflict' });
  assert.deepEqual(await run(initialize), { status: 'blocked', stage: 'conflict' });
  assert.equal(f.counts()[1], 0);
});

test('write failure or missing readback blocks reinitialization of uncertain evidence', async () => {
  for (const [scenario, stage] of [[{ writeError: true }, 'write'], [{ discard: true }, 'verify']] as const) {
    const f = fixture(scenario); const run = createSecureStoreFixture(f.store);
    assert.deepEqual(await run(initialize), { status: 'blocked', stage });
    assert.deepEqual(await run(inspect), { status: 'blocked', stage: 'lost-or-uncertain' });
    assert.deepEqual(await run(initialize), { status: 'blocked', stage: 'lost-or-uncertain' });
    assert.equal(f.counts()[1], 1);
  }
});

test('lost write response is reconciled only by reading the already stored marker', async () => {
  const f = fixture({ lostResponse: true }); const run = createSecureStoreFixture(f.store);
  assert.deepEqual(await run(initialize), { status: 'blocked', stage: 'write' });
  assert.deepEqual(await run(inspect), { status: 'verified' });
  assert.equal(f.counts()[1], 1);
});

test('a previously verified marker disappearing is not a fresh installation', async () => {
  const f = fixture({ value: marker }); const run = createSecureStoreFixture(f.store);
  assert.deepEqual(await run(inspect), { status: 'verified' }); f.lose();
  assert.deepEqual(await run(initialize), { status: 'blocked', stage: 'lost-or-uncertain' });
  assert.equal(f.counts()[1], 0);
});

test('invalid action and concurrent call cannot initialize another item', async () => {
  const f = fixture(); const run = createSecureStoreFixture(f.store);
  assert.deepEqual(await run({ type: 'initialize', freshInstallationConfirmed: false } as never), { status: 'blocked', stage: 'action' });
  const first = run(initialize);
  assert.deepEqual(await run(initialize), { status: 'blocked', stage: 'busy' });
  assert.deepEqual(await first, { status: 'created' });
  assert.equal(f.counts()[1], 1);
});

test('native wrapper refuses non-development Node runtime without accessing storage', async () => {
  const f = fixture(); const run = await createNativeSecureStoreFixture(f.store);
  assert.deepEqual(await run(initialize), { status: 'blocked', stage: 'runtime' });
  assert.deepEqual(f.counts(), [0, 0]);
});
