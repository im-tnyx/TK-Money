import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test, type TestContext } from 'node:test';
import { createNativeResponseLossSession, NRL_DATABASE, NRL_DIRECTORY, NRL_MODE, NRL_RECOVERY, type NrlDependencies, type NrlIdentity, type NrlWitness } from '../native/account-native-response-loss-fixture';

const source = 'a'.repeat(40);
const provenance = { source, appId: 'com.tanik.tkstoragediagnostic.r' + source.slice(0,12), patch: 'b'.repeat(64) };
const first: NrlIdentity = { ...provenance, mode: NRL_MODE, pid: 101, nonce: '00000000-0000-4000-8000-000000000001' };
const second: NrlIdentity = { ...first, pid: 202, nonce: '00000000-0000-4000-8000-000000000002' };

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'nrl-fixture-'));
  const dir = join(root, NRL_DIRECTORY), file = join(dir, NRL_DATABASE);
  // Native path metadata is Android-shaped; SQLite remains in the disposable host directory.
  const nativeDir = "/synthetic/" + basename(root) + "/" + NRL_DIRECTORY;
  const handles = new Set<DatabaseSync>();
  let current = first, phase = 'idle', mark: NrlWitness | null = null, observed = false;
  let opens = 0, closes = 0, commits = 0;
  let settle: 'hold' | 'resolve' | 'reject' | 'no-witness' = 'hold';
  let release: (() => void) | undefined;
  let failClose = false, failConfirm = false;
  t.after(() => { for (const db of handles) db.close(); rmSync(root, { recursive: true, force: true }); });
  const deps: NrlDependencies = {
    provenance,
    nativeStatus: () => JSON.stringify({ identity: current, phase, witness: phase === 'idle' ? null : mark }),
    reserveFresh: async () => { assert.equal(phase,'idle'); mkdirSync(dir); phase = 'reserved'; return nativeDir; },
    armNative: async () => { assert.equal(phase,'writer'); phase = 'armed'; },
    confirmObserved: async () => { assert.equal(phase,'held'); if (failConfirm) throw Error('mock failure'); observed = true; phase = 'observed'; },
    invalidateObservation: async () => { phase = 'blocked'; observed = false; },
    locateExisting: async () => {
      assert.equal(phase,'idle'); assert.ok(mark && observed && existsSync(file)); phase = 'located';
      return JSON.stringify({ directory: nativeDir, witness: mark });
    },
    open: async (name, options, directory) => {
      assert.deepEqual(options, { useNewConnection: true, enableChangeListener: false });
      assert.equal(name,NRL_DATABASE); assert.equal(directory,nativeDir);
      assert.ok(phase === 'reserved' || phase === 'located');
      if (phase === 'located') assert.ok(existsSync(file));
      phase = phase === 'reserved' ? 'writer' : 'inspecting';
      const db = new DatabaseSync(file); handles.add(db); opens++;
      return {
        databasePath: nativeDir + '/' + NRL_DATABASE,
        execAsync(sql) {
          if (sql === 'COMMIT;' && phase === 'armed') {
            commits++; db.exec(sql);
            if (settle !== 'no-witness') {
              mark = { identity: current, phase: 'native-committed-reply-withheld', operation: 'synthetic-op-v1', rc: 0, autocommit: 1, executions: 1 };
              phase = 'held';
            } else phase = 'committing';
            if (settle === 'resolve') return Promise.resolve();
            if (settle === 'reject') return Promise.reject(Error('mock rejected response'));
            return new Promise<void>(resolve => { release = resolve; });
          }
          db.exec(sql); return Promise.resolve();
        },
        getAllAsync: async <T>(sql: string) => db.prepare(sql).all() as T[],
        isInTransactionAsync: async () => db.isTransaction,
        closeAsync: async () => {
          closes++;
          if (failClose) throw Error('mock ambiguous close');
          db.close(); handles.delete(db); phase = 'closed';
        },
      };
    },
    wait: async () => {},
  };
  return { deps, counts: () => ({ opens, closes, commits }), release: () => release?.(),
    settlement: (v: typeof settle) => { settle = v; }, failConfirm: () => { failConfirm = true; },
    failClose: () => { failClose = true; }, restart: (id = second) => {
      // Simulated restart only: host closes handles; actual process death is not tested here.
      for (const db of handles) db.close(); handles.clear(); current = id; phase = 'idle';
    }, mutate: (sql: string) => { const db = new DatabaseSync(file); try { db.exec(sql); } finally { db.close(); } },
    setWitness: (value: NrlWitness | null) => { mark = value; },
    getWitness: () => mark,
  };
}

test('host contract: actual returned mock promise held, one commit, exact read-only recovery', async t => {
  const f = fixture(t), a = createNativeResponseLossSession(f.deps);
  const ready = await a.arm(); assert.equal(ready.status,'ready'); assert.equal(a.stillReady(),true);
  assert.deepEqual(f.counts(),{opens:1,closes:0,commits:1});
  assert.deepEqual(await a.arm(),{status:'blocked',stage:'process'});
  assert.deepEqual(await a.inspect(),{status:'blocked',stage:'process'});
  f.restart();
  const result = await createNativeResponseLossSession(f.deps).inspect();
  assert.deepEqual(result,{status:'pass',assertions:NRL_RECOVERY,previous:first,current:second});
  assert.deepEqual(f.counts(),{opens:2,closes:1,commits:1});
});
for (const mode of ['resolve','reject','no-witness'] as const) {
  test('host contract: ' + mode + ' cannot be readiness', async t => {
    const f = fixture(t); f.settlement(mode);
    const s = createNativeResponseLossSession(f.deps);
    assert.equal((await s.arm()).status,'blocked'); assert.equal(s.stillReady(),false);
    assert.deepEqual(f.counts(),{opens:1,closes:0,commits:1});
    assert.equal((await s.arm()).status,'blocked');
  });
}
test('host contract: unexpected settlement revokes visible readiness', async t => {
  const f = fixture(t), s = createNativeResponseLossSession(f.deps);
  assert.equal((await s.arm()).status,'ready'); f.release(); await Promise.resolve();
  assert.equal(s.stillReady(),false);
});
test('host contract: durable observation failure blocks without closing or replaying', async t => {
  const f = fixture(t); f.failConfirm();
  assert.equal((await createNativeResponseLossSession(f.deps).arm()).status,'blocked');
  f.restart(); assert.equal((await createNativeResponseLossSession(f.deps).inspect()).status,'blocked');
  assert.deepEqual(f.counts(),{opens:1,closes:0,commits:1});
});
for (const id of [first, {...second,pid:first.pid}, {...second,nonce:first.nonce}]) {
  test('host contract: same or ambiguous native process identity blocks before reopen ' + id.pid + '/' + id.nonce.slice(-1), async t => {
    const f = fixture(t); assert.equal((await createNativeResponseLossSession(f.deps).arm()).status,'ready');
    f.restart(id); assert.equal((await createNativeResponseLossSession(f.deps).inspect()).status,'blocked');
    assert.equal(f.counts().opens,1);
  });
}
test('host contract: mismatched witness blocks before reopen', async t => {
  const f = fixture(t); assert.equal((await createNativeResponseLossSession(f.deps).arm()).status,'ready');
  const mark = f.getWitness(); assert.ok(mark);
  f.setWitness({...mark,identity:{...mark.identity,patch:'c'.repeat(64)}});
  f.restart(); assert.equal((await createNativeResponseLossSession(f.deps).inspect()).status,'blocked');
  assert.equal(f.counts().opens,1);
});
test('host contract: wrong payload is blocked without replay', async t => {
  const f = fixture(t); assert.equal((await createNativeResponseLossSession(f.deps).arm()).status,'ready');
  f.restart(); f.mutate("UPDATE nrl_accounts SET balance=9999");
  assert.equal((await createNativeResponseLossSession(f.deps).inspect()).status,'blocked');
  assert.deepEqual(f.counts(),{opens:2,closes:1,commits:1});
});
test('host contract: ambiguous close is never retried', async t => {
  const f = fixture(t); assert.equal((await createNativeResponseLossSession(f.deps).arm()).status,'ready');
  f.restart(); f.failClose();
  assert.deepEqual(await createNativeResponseLossSession(f.deps).inspect(),{status:'blocked',stage:'close'});
  assert.equal(f.counts().closes,1);
});
test('host contract: malformed provenance rejected before native access', t => {
  const f = fixture(t);
  assert.throws(() => createNativeResponseLossSession({...f.deps,provenance:{...provenance,appId:'com.tanik.tkstorage'}}));
  assert.equal(f.counts().opens,0);
});
