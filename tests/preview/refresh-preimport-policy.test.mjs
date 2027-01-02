import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { beginPendingRefresh, finishPendingRefresh, prepareSource,
  readPendingRefresh, recoverInterruptedRefresh, refreshRetryDelay, runSessionCycle }
  from '../../.github/scripts/codespaces/active-preview-session.mjs';
import { ACTIVE_REFRESH_PENDING_FILE } from '../../scripts/codespaces/start-codespace-expo.mjs';

const head = 'a'.repeat(40), base = 'b'.repeat(40), next = 'c'.repeat(40);
const generation = '11111111-1111-1111-1111-111111111111';
const boot = '22222222-2222-2222-2222-222222222222:10';
const repo = { id: 1475367706, owner: { id: 271889561 }, full_name: 'im-tnyx/TK-Money' };
const metro = { pid: 1234, startTicks: '42', bootId: boot.split(':')[0], port: 8081 };
const session = { generation, boot, name: 'fixture-preview', id: '42', pr: 22,
  branch: 'feat/source', platform: 'all', head, base, mergeBase: base,
  workerPid: 1235, workerTicks: '43', metro };
const identity = { pid: session.workerPid, ticks: session.workerTicks, boot };
const selected = { number: 22, head: next, base, mergeBase: base };
const pr = { number: 22, state: 'open', changed_files: 1, user: { id: 271889561, login: 'im-tnyx' },
  head: { repo, ref: session.branch, sha: next }, base: { repo, ref: 'main', sha: base } };

async function withState(task) {
  const state = mkdtempSync(join(tmpdir(), 'tk-preimport-size-'));
  const path = join(state, ACTIVE_REFRESH_PENDING_FILE);
  let checks = 0, finished = 0;
  const io = { read: () => session, begin: (active, target) => beginPendingRefresh(path, active, target),
    finish: pending => { finished++; assert.equal(checks, 2); finishPendingRefresh(path, pending); },
    write: () => assert.fail('failed revision cannot publish a session'),
    revoke: () => assert.fail('runWorker, not this failed cycle, owns revocation') };
  const ops = { requireLocal: async value => { assert.deepEqual(value, session); checks++; },
    read: async value => { assert.equal(value, 'pulls/22'); return pr; },
    select: async () => selected,
    sync: () => assert.fail('rejected revision must not sync'),
    verify: () => assert.fail('rejected revision must not reach Metro verification') };
  try { await task({ path, io, ops, stats: () => ({ checks, finished }) }); }
  finally { rmSync(state, { recursive: true, force: true }); }
}

function isolatedPrepare(inventory, onImport = () => assert.fail('denial before any managed Git import')) {
  let temporary, imported = false;
  const prepare = (active, target) => {
    try {
      return prepareSource(active, target, (cwd, args, options) => {
        if (args[0] === 'init') {
          temporary = cwd;
          assert.equal(options.env.HOME, temporary);
          return '';
        }
        if (cwd === temporary) {
          if (args.includes('fetch')) return '';
          if (args[0] === 'rev-parse') return (args[1].includes('selected') ? target.head : target.base) + '\n';
          if (args[0] === 'count-objects') return inventory;
          assert.fail('unexpected isolated Git command');
        }
        if (args[0] === 'ls-remote') return temporary + '\n';
        assert.ok(args.includes('fetch') && args.includes('protocol.file.allow=always'));
        imported = true;
        return onImport();
      });
    } finally {
      assert.ok(temporary);
      assert.equal(existsSync(temporary), false, 'isolated temporary repo must be cleaned');
    }
  };
  return { prepare, imported: () => imported };
}

test('actual pre-import oversized or malformed inventory denial clears checkpoint after verified local state without retry or reboot', async () => {
  for (const inventory of [
    'size: 1\nsize-pack: 131072\n',
    'size: 131073\nsize-pack: 0\n',
    'size: 0\nsize-pack: 9007199254740993\n',
    'size: 1\n', 'size: invalid\nsize-pack: 1\n',
    'size: 1\nsize: 2\nsize-pack: 1\n',
  ]) {
    await withState(async ({ path, io, ops, stats }) => {
      const f = isolatedPrepare(inventory);
      ops.prepare = (active, target) => {
        assert.equal(readPendingRefresh(path).before, head);
        f.prepare(active, target);
      };
      let failure;
      await assert.rejects(runSessionCycle(generation, identity, io, ops), error => {
        failure = error;
        return error.message === 'ACTIVE_FETCH_SIZE_DENIED';
      });
      assert.equal(f.imported(), false);
      assert.deepEqual(stats(), { checks: 2, finished: 1 });
      assert.equal(readPendingRefresh(path), null);
      assert.equal(refreshRetryDelay(failure, null, 0), null);
      // No retained marker, so same-boot manual recovery needs no reboot.
      assert.equal(recoverInterruptedRefresh(path, session.name, session.id, '/synthetic', boot), false);
    });
  }
});

test('verified size denial cannot clear the checkpoint if original local state revalidation fails', async () => {
  await withState(async ({ path, io, ops, stats }) => {
    const requireLocal = ops.requireLocal;
    ops.requireLocal = async value => {
      await requireLocal(value);
      if (stats().checks === 2) throw Error('ACTIVE_WORKTREE_DENIED');
    };
    const f = isolatedPrepare('size: 1\nsize-pack: 131072\n');
    ops.prepare = f.prepare;
    await assert.rejects(runSessionCycle(generation, identity, io, ops), /ACTIVE_WORKTREE_DENIED/);
    assert.equal(f.imported(), false);
    assert.deepEqual(stats(), { checks: 2, finished: 0 });
    assert.equal(readPendingRefresh(path).before, head);
    assert.throws(() => recoverInterruptedRefresh(path, session.name, session.id, '/synthetic', boot),
      /ACTIVE_RECOVERY_REQUIRES_NEW_BOOT/);
  });
});

test('exact inventory cap reaches managed import; a local-import lookalike error retains checkpoint and is not retryable', async () => {
  await withState(async ({ path, io, ops, stats }) => {
    const f = isolatedPrepare('size: 1\nsize-pack: 131071\n',
      () => { throw Error('ACTIVE_FETCH_SIZE_DENIED'); });
    ops.prepare = f.prepare;
    await assert.rejects(runSessionCycle(generation, identity, io, ops), error => {
      assert.equal(error.message, 'ACTIVE_FETCH_SIZE_DENIED');
      assert.equal(refreshRetryDelay(error, null, 0), null);
      return true;
    });
    assert.equal(f.imported(), true);
    assert.deepEqual(stats(), { checks: 1, finished: 0 });
    assert.equal(readPendingRefresh(path).target, next);
  });
});

test('generic prepare or entered sync errors cannot clear the checkpoint by matching the size-denial message', async () => {
  for (const stage of ['prepare', 'sync']) {
    await withState(async ({ path, io, ops, stats }) => {
      const fail = () => { throw Error('ACTIVE_FETCH_SIZE_DENIED'); };
      ops.prepare = stage === 'prepare' ? fail : async () => {};
      if (stage === 'sync') ops.sync = fail;
      await assert.rejects(runSessionCycle(generation, identity, io, ops), /ACTIVE_FETCH_SIZE_DENIED/);
      assert.equal(stats().finished, 0);
      assert.equal(readPendingRefresh(path).before, head);
    });
  }
});
