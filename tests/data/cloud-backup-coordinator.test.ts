import assert from 'node:assert/strict';
import test from 'node:test';
import { backupDigest } from '../../src/data/backup/container';
import { createCloudBackupCoordinator, type CloudAdmission, type CloudJournal, type CloudPending,
  type CloudReceipt, type VerifiedLocalArtifact } from '../../src/data/backup/cloud-coordinator';

const at = '2026-12-13T00:00:00.000Z';
const content = 'synthetic-encrypted-fixture';
const artifact: VerifiedLocalArtifact = { id: 'a'.repeat(32), createdAt: at, content, digest: backupDigest(content),
  async verifyRemote(value) { assert.equal(value, content); } };
const admission: CloudAdmission = { provider: 'google-drive', accountId: 'account-1', connectionId: 'verified-1' };
function memoryJournal(due: () => boolean = () => true): CloudJournal & { snapshot(): CloudPending | null; expire(): void } {
  let pending: CloudPending | null = null;
  let active = false;
  const receipts = new Map<string, CloudReceipt>();
  const key = (value: Pick<CloudAdmission, 'provider' | 'accountId'>) => value.provider + ':' + value.accountId;
  const match = (expected: CloudPending) => pending === expected;
  return {
    async pending() { return pending; },
    async claim(record) { if (pending) return false; pending = record; active = true; return true; },
    async advance(expected, next) { if (!match(expected)) throw Error('CAS'); pending = next; },
    async beginUpload(expected, kind) {
      if (!match(expected) || expected.phase !== 'prepared') throw Error('CAS');
      if (kind === 'scheduled' && !due()) return null;
      pending = Object.freeze({ ...expected, phase: 'uploading' }); return pending;
    },
    async abandonBeforeUpload(expected) {
      if (!match(expected) || !['claimed', 'prepared'].includes(expected.phase)) throw Error('CAS or external effect');
      pending = null; active = false;
    },
    async recoverInactiveBeforeUpload(expected) {
      if (!match(expected) || active || !['claimed', 'prepared', 'uncertain'].includes(expected.phase)) return false;
      pending = null; return true;
    },
    async complete(expected, receipt) { if (!match(expected)) throw Error('CAS'); receipts.set(key(receipt), receipt); pending = null; active = false; },
    async latest(value) { return receipts.get(key(value)) ?? null; },
    snapshot() { return pending; },
    expire() { active = false; },
  };
}
function harness(config: { platform?: 'android' | 'ios'; journal?: ReturnType<typeof memoryJournal>;
  current?: CloudAdmission | null; due?: boolean; remote?: string; failUpload?: boolean; waitUpload?: Promise<void> } = {}) {
  let current = config.current === undefined ? admission : config.current;
  let due = config.due ?? false, remote = config.remote ?? content, failUpload = config.failUpload ?? false;
  const journal = config.journal ?? memoryJournal(() => due);
  let creates = 0, uploads = 0, dueCalls = 0, operation = 0, found: string | null = null;
  const make = () => createCloudBackupCoordinator({ platform: config.platform ?? 'android', journal,
    scheduledDue: async () => { dueCalls++; return due; }, admit: async () => current,
    operationId: async () => (++operation).toString(16).padStart(32, '0'),
    createEncrypted: async () => { creates++; return artifact; }, loadEncrypted: async id => {
      assert.equal(id, artifact.id); return artifact;
    },
    uploadOnce: async (_admission, _operationId, _artifact) => {
      uploads++; if (config.waitUpload) await config.waitUpload;
      found = 'remote-' + uploads;
      if (failUpload) throw Error('lost response');
      return found;
    },
    findRemote: async () => found,
    readRemote: async () => remote, now: () => at,
  });
  return { make, journal, setCurrent(value: CloudAdmission | null) { current = value; },
    setDue(value: boolean) { due = value; }, setRemote(value: string) { remote = value; },
    setFailUpload(value: boolean) { failUpload = value; },
    counts: () => ({ creates, uploads, dueCalls }) };
}

test('manual executes immediately with scheduled Off; cloud receipt follows authenticated remote readback', async () => {
  const h = harness(), coordinator = h.make();
  assert.equal(await coordinator.scheduled(), false);
  assert.equal(h.counts().creates, 0);
  assert.equal(await coordinator.manual(), true);
  assert.equal(h.counts().dueCalls, 1);
  assert.equal(coordinator.getSnapshot().receipt?.bytes, content.length);
  assert.equal(coordinator.getSnapshot().receipt?.digest, artifact.digest);
  assert.equal(h.journal.snapshot(), null);
});

test('missing or unsupported account cannot create or upload; account switch cannot expose previous receipt', async () => {
  const h = harness(), coordinator = h.make();
  assert.equal(await coordinator.manual(), true);
  h.setCurrent(null); await coordinator.inspect();
  assert.equal(coordinator.getSnapshot().receipt, null);
  h.setCurrent({ ...admission, accountId: 'account-2' }); await coordinator.inspect();
  assert.equal(coordinator.getSnapshot().receipt, null);
  assert.equal(coordinator.getSnapshot().phase, 'idle');
  const unsupported = harness({ platform: 'android', current: { provider: 'icloud', accountId: 'a', connectionId: 'c' } });
  assert.equal(await unsupported.make().manual(), false);
  assert.equal(unsupported.counts().creates, 0);
  const forgedJournal: CloudJournal = { ...h.journal,
    latest: async () => ({ provider: 'google-drive', accountId: 'account-2', remoteId: 'remote',
      operationId: 'not-an-id', artifactId: artifact.id, createdAt: at, verifiedAt: at,
      bytes: content.length, digest: artifact.digest }) };
  const forged = createCloudBackupCoordinator({ platform: 'android', journal: forgedJournal,
    scheduledDue: async () => false, admit: async () => ({ ...admission, accountId: 'account-2' }),
    operationId: async () => '9'.repeat(32), createEncrypted: async () => artifact,
    loadEncrypted: async () => artifact, uploadOnce: async () => 'remote', findRemote: async () => null,
    readRemote: async () => content, now: () => at });
  await forged.inspect();
  assert.equal(forged.getSnapshot().receipt, null);
  assert.equal(forged.getSnapshot().phase, 'unavailable');
});

test('lost upload response remains uncertain; restart reconciles exact operation without duplicate upload', async () => {
  const h = harness({ failUpload: true }), coordinator = h.make();
  assert.equal(await coordinator.manual(), false);
  assert.equal(coordinator.getSnapshot().receipt, null);
  assert.equal(h.journal.snapshot()?.phase, 'uncertain');
  assert.equal(await coordinator.manual(), false);
  const restarted = h.make();
  assert.equal(await restarted.reconcile(), true);
  assert.equal(restarted.getSnapshot().receipt?.remoteId, 'remote-1');
  assert.deepEqual(h.counts(), { creates: 1, uploads: 1, dueCalls: 0 });
});

test('tampered remote readback never gives receipt and stays uncertain across restart', async () => {
  const h = harness({ remote: content + 'tampered' }), coordinator = h.make();
  assert.equal(await coordinator.manual(), false);
  assert.equal(coordinator.getSnapshot().receipt, null);
  assert.equal(await h.make().reconcile(), false);
  assert.equal(h.journal.snapshot()?.phase, 'observed');
  assert.deepEqual(h.counts(), { creates: 1, uploads: 1, dueCalls: 0 });
});

test('scheduled Off before upload releases pre-upload claim; manual ignores Off', async () => {
  const h = harness({ due: true });
  const coordinator = createCloudBackupCoordinator({ platform: 'android', journal: h.journal,
    scheduledDue: async () => { const result = count++ === 0; return result; },
    admit: async () => admission, operationId: async () => 'b'.repeat(32),
    createEncrypted: async () => { h.setDue(false); return artifact; }, loadEncrypted: async () => artifact,
    uploadOnce: async () => { uploads++; return 'remote'; }, findRemote: async () => null,
    readRemote: async () => content, now: () => at,
  });
  let count = 0, uploads = 0;
  assert.equal(await coordinator.scheduled(), false);
  assert.equal(uploads, 0);
  assert.equal(h.journal.snapshot(), null);
  assert.equal(await coordinator.manual(), true);
  assert.equal(uploads, 1);
});

test('shared durable claim blocks another coordinator while upload is in progress', async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const h = harness({ waitUpload: gate });
  const first = h.make(), second = h.make();
  const running = first.manual();
  while (h.counts().uploads === 0) await Promise.resolve();
  assert.equal(await second.manual(), false);
  assert.equal(h.counts().uploads, 1);
  release(); assert.equal(await running, true);
});

test('missing protected credential capability fails admission before local artifact creation', async () => {
  const h = harness({ current: null });
  assert.equal(await h.make().manual(), false);
  assert.deepEqual(h.counts(), { creates: 0, uploads: 0, dueCalls: 0 });
  assert.equal(h.journal.snapshot(), null);
});

test('disconnect during remote verification suppresses stale success and preserves evidence', async () => {
  const h = harness();
  let checks = 0;
  const coordinator = createCloudBackupCoordinator({ platform: 'android', journal: h.journal,
    scheduledDue: async () => false,
    admit: async () => ++checks < 4 ? admission : null,
    operationId: async () => 'c'.repeat(32),
    createEncrypted: async () => artifact, loadEncrypted: async () => artifact,
    uploadOnce: async () => 'remote', findRemote: async () => 'remote',
    readRemote: async () => content, now: () => at,
  });
  assert.equal(await coordinator.manual(), false);
  assert.equal(coordinator.getSnapshot().receipt, null);
  assert.ok(h.journal.snapshot());
});

test('active claimed operation survives another coordinator reconciliation; fenced stale claim releases only after expiry', async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const h = harness();
  const first = createCloudBackupCoordinator({ platform: 'android', journal: h.journal,
    scheduledDue: async () => false, admit: async () => admission,
    operationId: async () => 'd'.repeat(32), createEncrypted: async () => { await gate; return artifact; },
    loadEncrypted: async () => artifact, uploadOnce: async () => 'remote', findRemote: async () => null,
    readRemote: async () => content, now: () => at });
  const active = first.manual();
  while (!h.journal.snapshot()) await Promise.resolve();
  assert.equal(await h.make().reconcile(), false);
  assert.equal(h.journal.snapshot()?.phase, 'claimed');
  release(); assert.equal(await active, true);

  const stale = harness();
  const pending: CloudPending = { version: 1, operationId: 'e'.repeat(32), provider: 'google-drive',
    accountId: admission.accountId, connectionId: admission.connectionId, phase: 'claimed',
    artifactId: null, digest: null, createdAt: null, remoteId: null };
  assert.equal(await stale.journal.claim(pending), true);
  assert.equal(await stale.make().reconcile(), false);
  assert.ok(stale.journal.snapshot());
  stale.journal.expire();
  assert.equal(await stale.make().reconcile(), false);
  assert.equal(stale.journal.snapshot(), null);
});

test('scheduled Off during atomic upload admission prevents new external effect', async () => {
  let release!: () => void, entered!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const started = new Promise<void>(resolve => { entered = resolve; });
  const h = harness({ due: true });
  const journal: CloudJournal = { ...h.journal, async beginUpload(expected, kind) {
    entered(); await gate; return h.journal.beginUpload(expected, kind);
  } };
  let uploads = 0;
  const coordinator = createCloudBackupCoordinator({ platform: 'android', journal,
    scheduledDue: async () => true, admit: async () => admission, operationId: async () => 'f'.repeat(32),
    createEncrypted: async () => artifact, loadEncrypted: async () => artifact,
    uploadOnce: async () => { uploads++; return 'remote'; }, findRemote: async () => null,
    readRemote: async () => content, now: () => at });
  const running = coordinator.scheduled(); await started;
  h.setDue(false); release();
  assert.equal(await running, false);
  assert.equal(uploads, 0);
  assert.equal(h.journal.snapshot(), null);
});

test('account invalidation during durable completion preserves original receipt but suppresses stale success', async () => {
  for (const path of ['manual', 'reconcile'] as const) {
    let release!: () => void, entered!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const started = new Promise<void>(resolve => { entered = resolve; });
    const h = harness({ failUpload: path === 'reconcile' });
    const journal: CloudJournal = { ...h.journal, async complete(expected, receipt) {
      entered(); await gate; return h.journal.complete(expected, receipt);
    } };
    const coordinator = createCloudBackupCoordinator({ platform: 'android', journal,
      scheduledDue: async () => false, admit: async () => current,
      operationId: async () => '1'.repeat(32), createEncrypted: async () => artifact,
      loadEncrypted: async () => artifact, uploadOnce: async () => {
        if (path === 'reconcile') throw Error('lost response');
        return 'remote';
      }, findRemote: async () => 'remote', readRemote: async () => content, now: () => at });
    let current: CloudAdmission | null = admission;
    if (path === 'reconcile') assert.equal(await coordinator.manual(), false);
    const running = path === 'manual' ? coordinator.manual() : coordinator.reconcile();
    await started;
    current = { ...admission, accountId: 'account-2', connectionId: 'verified-2' };
    coordinator.invalidateConnection(); release();
    assert.equal(await running, false);
    assert.equal(coordinator.getSnapshot().receipt, null);
    assert.ok(await h.journal.latest(admission));
    assert.equal(await h.journal.latest(current), null);
  }
});
