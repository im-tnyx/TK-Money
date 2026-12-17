import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createDurableCloudJournal, type AtomicBackupMetadata } from '../../src/data/backup/durable-cloud-journal';
import { createNativeBackupMetadata } from '../../src/platform/backup/native-backup-metadata';
import type { CloudPending, CloudReceipt } from '../../src/data/backup/cloud-coordinator';
import { candidateAdmission, hostSqlite } from '../fixtures/backup-candidate';
const account = { provider: 'google-drive' as const, accountId: 'synthetic-account', connectionId: 'synthetic-connection' };
const at = '2026-12-13T12:00:00.000Z';
const claimed = (id = '1'.repeat(32)): CloudPending => ({ version: 1, operationId: id, ...account, phase: 'claimed', artifactId: null, digest: null, createdAt: null, remoteId: null });
const prepared = (c: CloudPending): CloudPending => ({ ...c, phase: 'prepared', artifactId: '2'.repeat(32), digest: '3'.repeat(64), createdAt: at });
const receipt = (o: CloudPending): CloudReceipt => ({ provider: o.provider, accountId: o.accountId, operationId: o.operationId, artifactId: o.artifactId!, remoteId: o.remoteId!, digest: o.digest!, createdAt: o.createdAt!, verifiedAt: at, bytes: 1024 });
function memory() {
  let raw: string | null = null, tail: Promise<unknown> = Promise.resolve();
  const port: AtomicBackupMetadata = { transact<T>(work: (raw: string | null) => { next: string; result: T }) {
    const run = tail.then(() => { const change = work(raw); raw = change.next; return change.result; }); tail = run.catch(() => {}); return run;
  } };
  return { port, get raw() { return raw; }, set raw(value) { raw = value; } };
}
const manager = (port: AtomicBackupMetadata, key = 21) => createDurableCloudJournal(candidateAdmission(), port, work => work(new Uint8Array(32).fill(key)));

test('missing inventory requires explicit genesis; atomic claim, CAS, phase validation and operation replay fail closed', async () => {
  const f = memory(), m = manager(f.port);
  await assert.rejects(m.fenceRuntime()); await m.initializeVerifiedEmpty(); await assert.rejects(m.initializeVerifiedEmpty());
  const { journal } = await m.fenceRuntime(), c = claimed(), p = prepared(c);
  const claims = await Promise.all([journal.claim(c), journal.claim(claimed('4'.repeat(32)))]);
  assert.deepEqual(claims, [true, false]);
  await assert.rejects(journal.advance(c, { ...p, accountId: 'other' }));
  await journal.advance(c, p); await assert.rejects(journal.advance(c, p));
  await assert.rejects(journal.advance(p, { ...p, phase: 'observed', remoteId: 'forged' }));
  await journal.abandonBeforeUpload(p); assert.equal(await journal.claim(c), false);
});

test('fenced restart releases only pre-upload work and suppresses all old runtime mutations', async () => {
  const f = memory(), m = manager(f.port); await m.initializeVerifiedEmpty();
  const old = await m.fenceRuntime(), c = claimed(); assert.equal(await old.journal.claim(c), true);
  assert.equal(await old.journal.recoverInactiveBeforeUpload(c), false);
  const next = await m.fenceRuntime();
  await assert.rejects(old.journal.advance(c, prepared(c)));
  await assert.rejects(old.journal.claim(claimed('a'.repeat(32))));
  assert.equal(await next.journal.recoverInactiveBeforeUpload(c), true);
  assert.equal(await next.journal.pending(), null);
});

test('scheduled Off and provider/account/connection/maintenance checks share the atomic upload transaction; manual ignores frequency', async () => {
  const f = memory(), m = manager(f.port); await m.initializeVerifiedEmpty(); const r = await m.fenceRuntime(), c = claimed(), p = prepared(c);
  await r.journal.claim(c); await r.journal.advance(c, p);
  for (const patch of [{ enabled: false }, { due: false }, { maintenance: false }, { admission: { ...account, accountId: 'other' } }, { admission: { ...account, connectionId: 'other' } }]) {
    await r.configureSchedule({ admission: account, enabled: true, due: true, maintenance: true, ...patch });
    assert.equal(await r.journal.beginUpload(p, 'scheduled'), null);
  }
  await r.configureSchedule(null); assert.equal((await r.journal.beginUpload(p, 'manual'))?.phase, 'uploading');
});

test('uncertain external effects survive restart, cannot release/re-upload, and require matching observed receipt', async () => {
  const f = memory(), m = manager(f.port); await m.initializeVerifiedEmpty(); const r = await m.fenceRuntime(), c = claimed(), p = prepared(c);
  await r.journal.claim(c); await r.journal.advance(c, p); const u = (await r.journal.beginUpload(p, 'manual'))!;
  await r.journal.advance(u, { ...u, phase: 'uncertain' }); const pending = (await r.journal.pending())!;
  const next = await m.fenceRuntime(); assert.equal(await next.journal.recoverInactiveBeforeUpload(pending), false);
  await assert.rejects(next.journal.beginUpload(pending, 'manual')); await assert.rejects(next.journal.abandonBeforeUpload(pending));
  const observed: CloudPending = { ...pending, phase: 'observed', remoteId: 'synthetic-remote' };
  await next.journal.advance(pending, observed);
  await assert.rejects(next.journal.complete(observed, { ...receipt(observed), artifactId: '8'.repeat(32) }));
  await next.journal.complete(observed, receipt(observed)); assert.equal(await next.journal.pending(), null);
  assert.deepEqual(await next.journal.latest(account), receipt(observed));
  assert.equal(await next.journal.latest({ ...account, provider: 'icloud' }), null);
  assert.equal(await next.journal.latest({ ...account, accountId: 'other' }), null);
  assert.equal(await next.journal.claim(c), false);
});

test('authenticated records reject corruption, wrong integrity key and malformed signed records without replacing data', async () => {
  const f = memory(), m = manager(f.port); await m.initializeVerifiedEmpty(); const initial = f.raw!;
  await assert.rejects(manager(f.port, 22).fenceRuntime()); assert.equal(f.raw, initial);
  for (const raw of ['{', initial.replace('"version":1', '"version":2'), initial.slice(0, -5), 'a'.repeat(128 * 1024 + 1)]) {
    f.raw = raw; await assert.rejects(m.fenceRuntime()); assert.equal(f.raw, raw);
  }
  f.raw = initial; const r = await m.fenceRuntime();
  await assert.rejects(r.journal.claim({ ...claimed(), token: 'not permitted' } as CloudPending));
  await assert.rejects(r.journal.claim({ ...claimed(), accountId: '' }));
  await assert.rejects(r.configureSchedule({ admission: account, enabled: 'yes', due: true, maintenance: true } as never));
});

test('actual host SQLite adapter persists restart state, serializes claims across independent processes and rolls back rejected CAS', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'tk-backup-journal-')), path = join(directory, 'metadata.db');
  try {
    const db = hostSqlite(path), port = await createNativeBackupMetadata(db), m = manager(port);
    await m.initializeVerifiedEmpty(); await db.closeAsync();
    const run = promisify(execFile);
    const outputs = await Promise.all(['1', '4', '5', '6'].map(n => run(process.execPath,
      ['--import', 'tsx', 'tests/fixtures/backup-metadata-worker.ts', path, n.repeat(32)], { cwd: process.cwd(), timeout: 20_000 })));
    assert.equal(outputs.filter(r => r.stdout === 'claimed').length, 1);
    assert.ok(outputs.every(r => ['claimed', 'refused', 'fenced'].includes(r.stdout)));
    const restartedDb = hostSqlite(path), restarted = manager(await createNativeBackupMetadata(restartedDb));
    const current = await restarted.fenceRuntime(); assert.equal((await current.journal.pending())?.phase, 'claimed');
    const before = await current.journal.pending();
    await assert.rejects(current.journal.advance({ ...before!, operationId: 'f'.repeat(32) }, prepared(before!)));
    assert.deepEqual(await current.journal.pending(), before);
    await restartedDb.closeAsync();
  } finally { rmSync(directory, { recursive: true, force: true }); }
});
