import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { createSharedV12ReminderOwner } from '../../src/data/accounts/shared-v11-reminder-owner';
import { createOwnedV12ReceiptAdapter } from '../../src/data/maintenance/sqlite-receipt-adapter';
import { BACKUP_PREFERENCE_KEYS } from '../../src/data/backup/preference-keys';
import type { MaintenanceIntent } from '../../src/data/maintenance/coordinator';
import type { ReadSession, SqliteDriver } from '../../src/data/sqlite/database';
import { driver, fixture, schema, seedSix, wallet } from '../fixtures/data-backup-financial';

const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const before = 'cash', after = 'owned-v12-synthetic';
const identity = { databaseId: 'synthetic-owned-v12', generation: 4, sourceDigest: hash(before) };
const intent: MaintenanceIntent = {
  version: 1, id: 'd'.repeat(32), scope: 'synthetic-owner', kind: 'reset-financial',
  phase: 'database', createdAt: '2026-12-13T00:00:00.000Z',
  sourceDigest: identity.sourceDigest, targetDigest: hash(after), artifactId: null,
  preferences: BACKUP_PREFERENCE_KEYS.map(key => [key, null] as const),
};
const cashName = async (session: ReadSession) =>
  (await session.first<{ name: string }>("SELECT name FROM accounts WHERE id='cash'", []))?.name ?? '';
const owner = (path: string, open?: () => Promise<SqliteDriver>) =>
  createSharedV12ReminderOwner(open ?? (async () => driver(path)));
async function state(path: string) {
  const connection = driver(path);
  try {
    return { name: await cashName(connection),
      receipts: await connection.all('SELECT * FROM reset_operation_receipts', []) };
  } finally { await connection.close(); }
}
function adapter(lease: Awaited<ReturnType<ReturnType<typeof owner>['claimMaintenance']>>,
    fault: 'none' | 'after-mutation' = 'none') {
  let mutations = 0;
  const receipt = createOwnedV12ReceiptAdapter(lease, {
    async observe(session) { return { ...identity, sourceDigest: hash(await cashName(session)) }; },
    async mutate(session) {
      mutations++;
      assert.equal((await session.run("UPDATE accounts SET name=? WHERE id='cash'", [after])).changes, 1);
      if (fault === 'after-mutation') throw new Error('Synthetic mutation failure');
    },
    async verifyPost(session) { return await cashName(session) === after; },
  });
  return { receipt, mutations: () => mutations };
}

test('owned V12 session commits mutation and receipt on its existing queue, fencing ordinary calls', async () =>
  fixture(async path => {
    await seedSix(path);
    const current = owner(path);
    let retained: Awaited<ReturnType<typeof current.claimMaintenance>> | undefined;
    try {
      await current.initialize();
      const lease = await current.claimMaintenance();
      retained = lease;
      await assert.rejects(current.claimMaintenance());
      const bound = adapter(lease);
      await assert.rejects(current.stage(wallet('blocked-write')));
      assert.throws(() => current.captureBackup());
      assert.equal(await bound.receipt.run(intent, identity), 'committed');
      assert.equal(await bound.receipt.run(intent, identity), 'already-committed');
      assert.equal(bound.mutations(), 1);
      assert.equal(await bound.receipt.reconcile(intent, identity), 'committed');
      assert.equal((await lease.read(session => session.all('SELECT * FROM reset_operation_receipts', []))).length, 1);
    } finally { await current.close(); }
    assert.equal(retained?.isCurrent(), false);
    assert.throws(() => retained?.read(async () => null));
    assert.equal(schema(path).version, 12);
    assert.equal((await state(path)).name, after);
    assert.equal((await state(path)).receipts.length, 1);
  }));

test('owned V12 transaction rolls back mutation and receipt together', async () =>
  fixture(async path => {
    await seedSix(path);
    const current = owner(path);
    try {
      await current.initialize();
      const lease = await current.claimMaintenance();
      assert.equal(await adapter(lease, 'after-mutation').receipt.run(intent, identity), 'rolled-back');
    } finally { await current.close(); }
    assert.deepEqual(await state(path), { name: before, receipts: [] });
  }));

test('owned V12 claim refuses pending recovery and stale capability after close', async () =>
  fixture(async path => {
    await seedSix(path);
    const current = owner(path);
    await current.initialize();
    await current.stage(wallet('pending-owned-v12'));
    await assert.rejects(current.claimMaintenance());
    await assert.rejects(current.stage(wallet('blocked-after-claim')));
    await current.close();
    const reopened = owner(path);
    try { await reopened.initialize(); await assert.rejects(reopened.claimMaintenance()); }
    finally { await reopened.close(); }
    assert.equal(schema(path).version, 12);
  }));

test('owned V12 lost commit response stays unknown without automatic resend', async () =>
  fixture(async path => {
    await seedSix(path);
    let armed = false, commits = 0;
    const current = owner(path, async () => {
      const base = driver(path);
      return { ...base, async exec(sql) {
        await base.exec(sql);
        if (armed && sql === 'COMMIT') { commits++; throw new Error('Synthetic lost response'); }
      } };
    });
    try {
      await current.initialize();
      const lease = await current.claimMaintenance();
      const bound = adapter(lease);
      armed = true;
      assert.equal(await bound.receipt.run(intent, identity), 'unknown');
      assert.equal(bound.mutations(), 1);
      assert.equal(commits, 1);
    } finally { await current.close(); }
    assert.equal((await state(path)).receipts.length, 1);
  }));

test('owned V12 claim quarantines conflicting persisted receipt identities', async () =>
  fixture(async path => {
    await seedSix(path);
    const initial = owner(path);
    try { await initial.initialize(); } finally { await initial.close(); }
    const connection = driver(path);
    try {
      const insert = 'INSERT INTO reset_operation_receipts VALUES (1,\'committed\',?,?,?,?,?,?,?,?,NULL)';
      await connection.run(insert, ['a'.repeat(32), 'synthetic-owner', 'reset-financial',
        'database-one', 3, intent.createdAt, 'a'.repeat(64), 'b'.repeat(64)]);
      await connection.run(insert, ['b'.repeat(32), 'synthetic-owner', 'reset-financial',
        'database-two', 4, intent.createdAt, 'b'.repeat(64), 'c'.repeat(64)]);
    } finally { await connection.close(); }
    const reopened = owner(path);
    try {
      await reopened.initialize();
      await assert.rejects(reopened.claimMaintenance());
      await assert.rejects(reopened.stage(wallet('blocked-conflict')));
    } finally { await reopened.close(); }
    assert.equal((await state(path)).receipts.length, 2);
  }));
