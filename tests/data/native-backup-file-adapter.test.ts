import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes } from 'node:crypto';
import columns from '../../src/data/backup/columns.json';
import { createNativeBackupFileAdapter, type NativeBackupFileOperations } from '../../src/platform/backup/native-backup-file-adapter';
import { createBackupArtifacts } from '../../src/data/backup/artifacts';
import { createBackupSession } from '../../src/data/backup/session';
import { makeBackupPayload } from '../../src/data/backup/container';
import { BACKUP_PREFERENCE_KEYS } from '../../src/data/backup/preference-keys';
import { paymentReminderBackupSchema } from '../../src/data/sqlite/account-upgrade';

function deferred() {
  let resolve!: () => void, reject!: (error: Error) => void;
  const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
const random = async (size: number) => new Uint8Array(randomBytes(size));
const password = 'several unrelated native backup words';
const payload = () => makeBackupPayload({ schemaVersion: 11, schema: paymentReminderBackupSchema(),
  tables: Object.entries(columns).map(([name, columns]) => ({ name, columns, rows: [] })), accountCount: 0, databaseBytes: 0 },
  BACKUP_PREFERENCE_KEYS.map(key => [key, null]), '2026-12-13T00:00:00.000Z');

/** Same signature shape as pinned File.write/move: effects finish only when
 * their native promise settles, not when the JavaScript method returns. */
function fixture() {
  const values = new Map<string, string>([['earlier.tkmoneybackup', 'preserve earlier backup']]);
  const events: string[] = [];
  const writing = deferred(), moving = deferred(), writeEntered = deferred(), moveEntered = deferred();
  let rejectRead = false;
  const native: NativeBackupFileOperations = {
    file(name) {
      return {
        name, get exists() { return values.has(name); }, get size() { return values.get(name)?.length ?? 0; },
        create(options) { assert.equal(options?.overwrite, false); if (values.has(name)) throw Error('exists'); values.set(name, ''); events.push('create'); },
        async write(content) {
          assert.equal(typeof content, 'string'); events.push('write:start'); writeEntered.resolve();
          await writing.promise; values.set(name, content as string); events.push('write:done');
        },
        async text() {
          events.push(name.endsWith('.incomplete') ? 'read:temporary' : 'read:final');
          if (rejectRead) throw Error('native text rejection');
          assert.ok(values.has(name)); return values.get(name)!;
        },
      };
    },
    entries() { return [...values.keys()].map(name => native.file(name)); },
    async move(source, target, options) {
      assert.equal(options?.overwrite, false); events.push('move:start'); moveEntered.resolve();
      await moving.promise;
      if (values.has(target)) throw Error('target exists');
      values.set(target, values.get(source)!); values.delete(source); events.push('move:done');
    },
  };
  return { native, files: createNativeBackupFileAdapter(native), values, events, writing, moving, writeEntered, moveEntered,
    rejectReads() { rejectRead = true; } };
}

test('native async write and move finish before their respective authentication reads', async () => {
  const f = fixture(); const artifacts = createBackupArtifacts(f.files, random);
  let settled = false;
  const run = artifacts.create(async () => payload(), password, () => {}).finally(() => { settled = true; });
  await f.writeEntered.promise; await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(settled, false); assert.deepEqual(f.events, ['create', 'write:start']);
  f.writing.resolve(); await f.moveEntered.promise; await new Promise<void>(resolve => setImmediate(resolve));
  assert.equal(settled, false);
  assert.deepEqual(f.events, ['create', 'write:start', 'write:done', 'read:temporary', 'move:start']);
  f.moving.resolve(); const receipt = await run;
  assert.ok(receipt.bytes > 0);
  assert.deepEqual(f.events, ['create', 'write:start', 'write:done', 'read:temporary', 'move:start', 'move:done', 'read:final']);
  assert.equal(f.values.get('earlier.tkmoneybackup'), 'preserve earlier backup');
});

for (const operation of ['write', 'move'] as const) test('rejected native ' + operation + ' propagates to controlled session failure without later verification or retry', async () => {
  const f = fixture(), artifacts = createBackupArtifacts(f.files, random);
  const session = createBackupSession({ unavailableReason: () => null, verifyCapabilities: async () => {}, capture: async () => payload(),
    history: async () => [], create: (...args) => artifacts.create(...args) });
  await session.inspect();
  const run = session.create(password, password);
  await f.writeEntered.promise;
  if (operation === 'write') f.writing.reject(Error('native write rejected'));
  else { f.writing.resolve(); await f.moveEntered.promise; f.moving.reject(Error('native move rejected')); }
  assert.equal(await run, false);
  assert.equal(session.getSnapshot().receipt, null); assert.equal(session.getSnapshot().availability.status, 'unavailable');
  assert.equal(f.events.includes('read:final'), false);
  assert.equal(f.events.includes('read:temporary'), operation === 'move');
  assert.equal(await session.create(password, password), false); // Explicit inspection required, not blind retry.
  assert.equal(f.events.filter(event => event === 'write:start').length, 1);
  assert.equal(f.values.get('earlier.tkmoneybackup'), 'preserve earlier backup');
});

test('adapter adopts async File.text rejection and propagates synchronous File.create errors', async () => {
  const f = fixture(), id = 'a'.repeat(32);
  f.values.set(id + '.incomplete', 'encrypted'); f.rejectReads();
  await assert.rejects(f.files.read(id, 'incomplete'), /native text rejection/);
  await assert.rejects(f.files.create(id, 'new'), /exists/);
  assert.equal(f.events.includes('write:start'), false);
});

test('target collision never calls native move and cannot overwrite a prior artifact', async () => {
  const f = fixture(), id = 'b'.repeat(32);
  f.values.set(id + '.tkmoneybackup', 'prior finalized backup'); f.values.set(id + '.incomplete', 'new');
  await assert.rejects(f.files.finalize(id), /already exists/);
  assert.equal(f.events.includes('move:start'), false); assert.equal(f.values.get(id + '.tkmoneybackup'), 'prior finalized backup');
});
