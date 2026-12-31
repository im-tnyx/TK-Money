
import { beginPendingRefresh, readPendingRefresh, recoverInterruptedRefresh } from '../../.github/scripts/codespaces/active-preview-session.mjs';
import { requireIdleGit } from '../../.github/scripts/codespaces/active-preview-session.mjs';
import { ACTIVE_REFRESH_PENDING_FILE, requireNoInterruptedRefresh } from '../../scripts/codespaces/start-codespace-expo.mjs';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import {
  classifyRecord, listenerState, processStat, readManagedRecord, retryOwnership,
  currentBootId, readMetroCustodySnapshot, METRO_CUSTODY_FILE, requireSettledMetroCustody,
  kernelBootChanged, requireSupervisedMetroIdentity,
} from '../../.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs';
import {
  checkedManagedRecord, checkStartupIdentity, previewAction, requireStartupIdentity,
  retryStartup, retryStartupOwnership, signalMetroGroup, signalEventMetroGroup, stopOwnedMetro, withStartupLock,
} from '../../scripts/codespaces/start-codespace-expo.mjs';

const record = { pid: 81, startTicks: '1234', port: 8083 };
const leader = {
  ...record, state: 'S', group: 81, session: 81, uid: 1000, cwd: '/workspaces/TK-Money',
  command: 'npm run mobile',
};
const group = new Map([[81, '1234'], [82, '1235']]);

test('local startup clears its record when the verified child exits before tunnel readiness', { skip: process.platform !== 'linux' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-local-startup-'));
  const state = join(dir, '.cache', 'tk-money-expo-preview');
  mkdirSync(state, { recursive: true, mode: 0o700 });
  // Fake npm has the real managed command shape and exits after identity capture.
  writeFileSync(join(dir, 'npm'), `#!${process.execPath}\nsetTimeout(() => process.exit(1), 1000);\n`, { mode: 0o700 });
  const starter = new URL('../../scripts/codespaces/start-codespace-expo.mjs', import.meta.url).href;
  try {
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
      import os from 'node:os';
      import { syncBuiltinESMExports } from 'node:module';
      os.homedir = () => ${JSON.stringify(dir)};
      syncBuiltinESMExports();
      const { startAttempt, withStartupLock } = await import(${JSON.stringify(starter)});
      const result = await withStartupLock(${JSON.stringify(state)}, () => startAttempt('synthetic', false, 8084));
      if (result?.reason !== 'START_EXITED') throw Error('Expected the fixture child to exit during startup.');
    `], {
      env: { ...process.env, PATH: dir + ':' + process.env.PATH }, encoding: 'utf8', timeout: 15000,
    });
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.equal(existsSync(join(state, 'metro.json')), false, 'failed local startup must remove its verified record');
    assert.match(result.stdout, /START_EXITED/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('local Stop recovers a stale record without requiring trusted workflow configuration', { skip: process.platform !== 'linux' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-local-stop-'));
  const state = join(dir, '.cache', 'tk-money-expo-preview');
  mkdirSync(state, { recursive: true, mode: 0o700 });
  const path = join(state, 'metro.json');
  writeFileSync(path, JSON.stringify({ pid: 2147483647, startTicks: '1', port: 8084 }), { mode: 0o600 });
  const starter = fileURLToPath(new URL('../../scripts/codespaces/start-codespace-expo.mjs', import.meta.url));
  try {
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
      import os from 'node:os';
      import { syncBuiltinESMExports } from 'node:module';
      os.homedir = () => ${JSON.stringify(dir)};
      syncBuiltinESMExports();
      process.argv = [process.execPath, ${JSON.stringify(starter)}, '--stop'];
      await import(${JSON.stringify(new URL('../../scripts/codespaces/start-codespace-expo.mjs', import.meta.url).href)});
    `], { encoding: 'utf8', timeout: 15000 });
    assert.equal(result.status, 0, result.stderr + result.stdout);
    assert.equal(existsSync(path), false);
    assert.match(result.stdout, /STALE_RECORD_CLEARED/);
    assert.match(result.stdout, /Project-owned Expo server stopped/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('only a dead record with a clear process group and port is stale', () => {
  const classify = (proc, members, listener) =>
    classifyRecord(record, proc, members, listener, leader.cwd, leader.uid);
  const empty = new Map();
  assert.equal(classify(leader, group, 'OWNED'), 'OWNED_METRO');
  assert.equal(classify(null, empty, 'EMPTY'), 'STALE_RECORD');
  assert.throws(() => classify({ ...leader, state: 'Z' }, empty, 'EMPTY'), /PID_PRESENT/);
  assert.throws(() => classify(null, group, 'EMPTY'), /STALE_STATE_OCCUPIED/);
  assert.throws(() => classify(null, empty, 'FOREIGN'), /STALE_STATE_OCCUPIED/);
  assert.throws(() => classify({ ...leader, startTicks: '6000' }, empty, 'EMPTY'), /PID_REUSED/);
  assert.throws(() => classify({ ...leader, command: 'npm run mobile-other' }, group, 'EMPTY'), /OWNERSHIP_UNKNOWN/);
  assert.throws(() => classify({ ...leader, session: 83 }, group, 'EMPTY'), /OWNERSHIP_UNKNOWN/);
  assert.throws(() => classify({ ...leader, uid: 1001 }, group, 'EMPTY'), /OWNERSHIP_UNKNOWN/);
  assert.throws(() => classify(leader, group, 'FOREIGN'), /FOREIGN_LISTENER/);
  assert.equal(listenerState(new Set(['1', '2']), new Set(['1'])), 'FOREIGN');
});

test('ownership resamples transient reads only and stops after the bound', async () => {
  const transient = Object.assign(new Error('changed'), { code: 'OWNERSHIP_RACE' });
  let reads = 0;
  const pause = async () => {};
  assert.equal(await retryOwnership(() => {
    reads += 1;
    if (reads < 3) throw transient;
    return 'owned';
  }, { pause }), 'owned');
  reads = 0;
  await assert.rejects(retryOwnership(() => { reads += 1; throw transient; }, { attempts: 4, pause }), transient);
  assert.equal(reads, 4);
  reads = 0;
  await assert.rejects(retryOwnership(() => { reads += 1; throw Error('unknown'); }, { pause }), /unknown/);
  assert.equal(reads, 1);
});

test('async transient ownership races back off within a fixed budget; stable foreign listeners do not retry', async () => {
  const delays = [];
  const pause = async (ms) => { delays.push(ms); };
  const transient = Object.assign(Error('listener set changed'), { code: 'OWNERSHIP_RACE' });
  await assert.rejects(retryOwnership(async () => { throw transient; }, { pause }), transient);
  assert.deepEqual(delays, [100, 200, 400, 500]);
  delays.length = 0;
  for (const [proc, listener, error] of [
    [leader, 'FOREIGN', /FOREIGN_LISTENER/],
    [{ ...leader, startTicks: '1235' }, 'EMPTY', /PID_REUSED/],
    [{ ...leader, uid: 1001 }, 'EMPTY', /OWNERSHIP_UNKNOWN/],
  ]) {
    await assert.rejects(retryOwnership(() => classifyRecord(record, proc, group, listener, leader.cwd, leader.uid),
      { pause }), error);
  }
  assert.deepEqual(delays, []);
});

test('startup rejects PID reuse after a successful poll and checks all identity fields before record creation', () => {
  const candidate = { ...leader, uid: process.getuid(), cwd: resolve(fileURLToPath(new URL('../..', import.meta.url))) };
  assert.equal(checkStartupIdentity(record.pid, record.startTicks, candidate), true);
  requireStartupIdentity(record.pid, record.startTicks, () => candidate);
  for (const mismatch of [{ pid: 82 }, { startTicks: '999' }, { uid: candidate.uid + 1 },
    { group: 82 }, { session: 82 }, { cwd: '/other' }, { command: 'npm run dev' }]) {
    assert.throws(() => requireStartupIdentity(record.pid, record.startTicks, () => ({ ...candidate, ...mismatch })),
      /PID_REUSED|START_IDENTITY_UNKNOWN/);
  }
  assert.throws(() => requireStartupIdentity(record.pid, record.startTicks, () => null), /START_IDENTITY_UNKNOWN/);
  const starter = readFileSync(new URL('../../scripts/codespaces/start-codespace-expo.mjs', import.meta.url), 'utf8');
  // The persistent supervisor PID is not the managed Metro PID. Preserve
  // both the original identity predicates and the new pre-publication check.
  assert.match(starter, /const metroPid = launch\?\.pid \?\? child\.pid;/);
  assert.match(starter, /if \(launch && \(!started \|\| started\.startTicks !== launch\.startTicks\)\) throw Error\('ACTIVE_METRO_CUSTODY_LOST'\);/);
  assert.match(starter, /requireStartupIdentity\(metroPid, started\.startTicks\);\n\s+if \(supervisor\) requireRunningMetroCustody\(record, PID_FILE\);\n\s+writeFileSync\(pending,/);
  assert.match(starter, /pid: metroPid, startTicks: started\.startTicks,/);
});

test('only newly spawned Metro readiness resamples command-only ownership denials', async () => {
  const delays = [];
  const pause = async ms => { delays.push(ms); };
  const inspect = (proc, listener = 'OWNED') =>
    classifyRecord(record, proc, group, listener, leader.cwd, leader.uid);
  const pending = { ...leader, command: 'npm' };
  assert.throws(() => inspect(pending), { code: 'OWNERSHIP_COMMAND_UNKNOWN' });
  let reads = 0;
  await assert.rejects(retryOwnership(() => { reads += 1; return inspect(pending); }, { pause }),
    { code: 'OWNERSHIP_COMMAND_UNKNOWN' });
  assert.equal(reads, 1, 'normal ownership checks must not retry command denials');
  assert.deepEqual(delays, []);

  reads = 0;
  assert.equal(await retryStartupOwnership(() => {
    reads += 1;
    return inspect(reads <= 2 ? pending : leader);
  }, { pause }), 'OWNED_METRO');
  assert.equal(reads, 3);
  assert.deepEqual(delays, [100, 200]);

  reads = 0;
  delays.length = 0;
  await assert.rejects(retryStartupOwnership(() => { reads += 1; return inspect(pending); },
    { pause }), /START_COMMAND_UNVERIFIED/);
  assert.equal(reads, 5);
  assert.deepEqual(delays, [100, 200, 400, 500]);
});

test('new child UID transition retries only within bounded startup custody', async () => {
  const transient = Object.assign(Error('PROCESS_UID_TRANSITION'), { code: 'PROCESS_UID_TRANSITION' });
  const delays = [];
  const pause = async ms => { delays.push(ms); };
  let reads = 0;
  assert.equal(await retryStartupOwnership(() => {
    if (++reads < 3) throw transient;
    return 'OWNED_METRO';
  }, { pause }), 'OWNED_METRO');
  assert.equal(reads, 3);
  assert.deepEqual(delays, [100, 200]);
  reads = 0;
  await assert.rejects(retryOwnership(() => { reads += 1; throw transient; }, { pause }), transient);
  assert.equal(reads, 1, 'reuse and Stop cannot adopt a transitioning UID');
  reads = 0;
  await assert.rejects(retryStartupOwnership(() => { reads += 1; throw transient; },
    { attempts: 3, pause }), /START_UID_TRANSITION_PENDING/);
  assert.equal(reads, 3);
});

test('startup-only command resampling never retries a hard identity mismatch or foreign listener', async () => {
  for (const [proc, listener, denial] of [
    [{ ...leader, command: 'npm', startTicks: '9999' }, 'EMPTY', /PID_REUSED/],
    [{ ...leader, command: 'npm', uid: 1001 }, 'EMPTY', /OWNERSHIP_UNKNOWN/],
    [{ ...leader, command: 'npm', cwd: '/other' }, 'EMPTY', /OWNERSHIP_UNKNOWN/],
    [{ ...leader, command: 'npm', group: 99 }, 'EMPTY', /OWNERSHIP_UNKNOWN/],
    [{ ...leader, command: 'npm', session: 99 }, 'EMPTY', /OWNERSHIP_UNKNOWN/],
    [{ ...leader, command: 'npm', state: 'Z' }, 'EMPTY', /PID_PRESENT/],
    [{ ...leader, command: 'npm' }, 'FOREIGN', /FOREIGN_LISTENER/],
  ]) {
    let reads = 0;
    await assert.rejects(retryStartupOwnership(() => {
      reads += 1;
      return classifyRecord(record, proc, group, listener, leader.cwd, leader.uid);
    }, { pause: () => assert.fail('hard denial must not retry') }), denial);
    assert.equal(reads, 1);
  }
  let reads = 0;
  await assert.rejects(retryStartupOwnership(() => {
    reads += 1;
    return classifyRecord(record, { ...leader, command: 'npm' }, group,
      reads === 1 ? 'OWNED' : 'FOREIGN', leader.cwd, leader.uid);
  }, { pause: async () => {} }), /FOREIGN_LISTENER/);
  assert.equal(reads, 2, 'a new hard denial must stop an in-flight startup resample');
  const starter = readFileSync(new URL('../../scripts/codespaces/start-codespace-expo.mjs', import.meta.url), 'utf8');
  assert.equal((starter.match(/ownedTunnel\(record, retryStartupOwnership\)/g) ?? []).length, 1);
  assert.match(starter.slice(starter.indexOf('export async function startAttempt'), starter.indexOf('export async function retryStartup(start')),
    /ownedTunnel\(record, retryStartupOwnership\)/);
});

function shutdownFixture({ afterTerm = group, afterKill = new Map(), listener = 'OWNED',
  forceAfterTimeout = true, verificationError, signalError } = {}) {
  const events = [];
  let remaining = group;
  let time = 0;
  let verification = 0;
  const control = () => stopOwnedMetro(record, {
    verify: async () => {
      verification += 1;
      if (verificationError) throw verificationError;
      return { state: 'OWNED_METRO', group: remaining };
    },
    readGroup: () => remaining,
    readListener: () => listener,
    send: (_pid, targets, signal) => {
      events.push({ signal, targets: [...targets.keys()], time });
      if (signalError) throw signalError;
      remaining = signal === 'SIGTERM' ? afterTerm : afterKill;
    },
    ensureFree: async (port) => { events.push({ port }); },
    forceAfterTimeout,
    pause: async (ms) => { time += ms; },
    now: () => time,
    log: () => {},
  });
  return { control, events, verifications: () => verification };
}

test('graceful stop waits for the whole group and rechecks the selected port', async () => {
  const { control, events } = shutdownFixture({ afterTerm: new Map() });
  await control();
  assert.deepEqual(events, [{ signal: 'SIGTERM', targets: [81, 82], time: 0 }, { port: 8083 }]);
});

test('KILL requires a TERM timeout and a fresh verified identity', async () => {
  const { control, events, verifications } = shutdownFixture();
  await control();
  assert.deepEqual(events, [
    { signal: 'SIGTERM', targets: [81, 82], time: 0 },
    { signal: 'SIGKILL', targets: [81, 82], time: 10_000 },
    { port: 8083 },
  ]);
  assert.equal(verifications(), 2);
});

test('shutdown lets the verified exited leader be reaped before reusing its port', async () => {
  let time = 0, reads = 0;
  const events = [];
  await stopOwnedMetro(record, {
    verify: async () => ({ state: 'OWNED_METRO', group }),
    readGroup: () => new Map(), readListener: () => 'EMPTY',
    readLeader: () => ++reads <= 2 ? { startTicks: record.startTicks, state: 'Z' } : null,
    send: (_pid, _members, signal) => events.push(signal),
    ensureFree: async port => events.push(port),
    pause: async ms => { time += ms; }, now: () => time, log: () => {},
  });
  assert.equal(time, 500);
  assert.deepEqual(events, ['SIGTERM', 8083]);
});

test('after leader exit only original verified survivors can be escalated', async () => {
  const { control, events } = shutdownFixture({ afterTerm: new Map([[82, '1235']]) });
  await control();
  assert.deepEqual(events[1], { signal: 'SIGKILL', targets: [82], time: 10_000 });
  for (const afterTerm of [new Map([[82, '9999']]), new Map([[83, '1236']])]) {
    const unknown = shutdownFixture({ afterTerm });
    await assert.rejects(unknown.control(), /GROUP_UNKNOWN/);
    assert.deepEqual(unknown.events.map(({ signal }) => signal), ['SIGTERM']);
  }
});

test('failed or unsafe termination cannot advance to replacement', async () => {
  for (const [settings, error, signals] of [
    [{ verificationError: Error('OWNERSHIP_UNKNOWN') }, /OWNERSHIP_UNKNOWN/, []],
    [{ signalError: Error('SIGNAL_FAILED') }, /SIGNAL_FAILED/, ['SIGTERM']],
    [{ afterTerm: new Map([[81, 'reused']]) }, /PID_REUSED/, ['SIGTERM']],
    [{ listener: 'FOREIGN' }, /FOREIGN_LISTENER/, ['SIGTERM']],
    [{ forceAfterTimeout: false }, /STOP_TIMEOUT/, ['SIGTERM']],
    [{ afterKill: group }, /STOP_TIMEOUT/, ['SIGTERM', 'SIGKILL']],
  ]) {
    const { control, events } = shutdownFixture(settings);
    await assert.rejects(control(), error);
    assert.deepEqual(events.map(({ signal }) => signal), signals);
  }
});

test('manual startup retries a cleaned transient failure once and preserves terminal reason', async () => {
  const timeout = { reason: 'START_TIMEOUT', category: 'NETWORK' };
  const exits = [timeout, null];
  const messages = [];
  await retryStartup(async () => exits.shift(), true, async () => {}, (line) => messages.push(line));
  assert.deepEqual(exits, []);
  assert.match(messages[0], /METRO_START_RETRY.*START_TIMEOUT/);
  let attempts = 0;
  await assert.rejects(retryStartup(async () => { attempts += 1; return timeout; },
    true, async () => {}, () => {}), /START_TIMEOUT.*second attempt/);
  assert.equal(attempts, 2);
  for (const [manual, category] of [[false, 'NETWORK'], [true, 'PORT_CONFLICT'], [true, 'EXPO_AUTH']]) {
    attempts = 0;
    await assert.rejects(retryStartup(async () => {
      attempts += 1;
      return { reason: 'START_EXITED', category };
    }, manual, async () => {}, () => {}), /START_EXITED/);
    assert.equal(attempts, 1);
  }
  attempts = 0;
  await assert.rejects(retryStartup(async () => {
    attempts += 1;
    throw Error('STOP_TIMEOUT');
  }, true), /STOP_TIMEOUT/);
  assert.equal(attempts, 1);
});

test('symlink, malformed PID record and records using unsupported ports fail closed', { skip: process.platform !== 'linux' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-money-record-'));
  try {
    const path = join(dir, 'metro.json');
    assert.equal(readManagedRecord(path), null);
    writeFileSync(path, JSON.stringify(record), { mode: 0o600 });
    assert.deepEqual(readManagedRecord(path), record);
    const alias = join(dir, 'alias.json');
    symlinkSync(path, alias);
    assert.throws(() => readManagedRecord(alias), /RECORD_UNSAFE/);
    writeFileSync(path, '{');
    assert.throws(() => readManagedRecord(path), /RECORD_INVALID/);
    writeFileSync(path, JSON.stringify({ ...record, port: 8086 }));
    assert.throws(() => readManagedRecord(path), /RECORD_INVALID/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('concurrent lifecycle runs serialize, including after a stale legacy lock', { skip: process.platform !== 'linux' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-money-lock-'));
  const marker = join(dir, 'startup.lock');
  writeFileSync(marker, '2147483647', { mode: 0o600 });
  const earlier = new Date(Date.now() - 10_000);
  utimesSync(marker, earlier, earlier);
  try {
    let release;
    let entered;
    const held = new Promise((done) => { entered = done; });
    const finish = new Promise((done) => { release = done; });
    const first = withStartupLock(dir, async () => { entered(); await finish; });
    await Promise.race([held, first]);
    try {
      await assert.rejects(withStartupLock(dir, () => assert.fail('concurrent writer entered'), 0.1), /LOCK_TIMEOUT/);
    } finally {
      release();
      await first;
    }
    assert.equal(await withStartupLock(dir, () => 'next'), 'next');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('stale-record cleanup refuses replaced records, occupied ports and reused PIDs', { skip: process.platform !== 'linux' }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-money-stale-record-'));
  const path = join(dir, 'metro.json');
  const stale = { ...record, pid: 2147483647 };
  const saved = JSON.stringify(stale);
  const write = (value, file = path) => writeFileSync(file, value, { mode: 0o600 });
  try {
    await withStartupLock(dir, async () => {
      write(saved);
      await assert.rejects(checkedManagedRecord(false, path), /STALE_RECORD/);
      await assert.rejects(checkedManagedRecord(true, path, async () => {
        const replacement = join(dir, 'replacement');
        write(saved, replacement);
        renameSync(replacement, path);
      }), /RECORD_CHANGED/);
      assert.equal(readFileSync(path, 'utf8'), saved, 'replacement with identical bytes must survive');
      await assert.rejects(checkedManagedRecord(true, path, async () => {
        write(JSON.stringify({ ...stale, port: 8084 }));
      }), /RECORD_CHANGED/);
      assert.equal(readManagedRecord(path).port, 8084);
      await assert.rejects(checkedManagedRecord(true, path, async () => {
        throw Error('PORT_OCCUPIED');
      }), /PORT_OCCUPIED/);
      assert.equal(readManagedRecord(path).port, 8084);
      const reused = { ...stale, pid: process.pid, bootId: '00000000-0000-0000-0000-000000000000' };
      write(JSON.stringify(reused));
      await assert.rejects(checkedManagedRecord(true, path, () => assert.fail('unverified PID cannot reach cleanup')), /PID_REUSED/);
      assert.deepEqual(readManagedRecord(path), reused);
    });
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('manual recovery and a simultaneous push share the lock, then the push reuses healthy Metro', { skip: process.platform !== 'linux' }, async () => {
  const workflow = readFileSync(new URL('../../.github/workflows/expo-pr-preview.yml', import.meta.url), 'utf8');
  assert.match(workflow, /concurrency:\s+group: tk-money-codespaces-pr-preview\s+cancel-in-progress: false/);
  assert.match(workflow, /cancel-in-progress: false/);
  const dir = mkdtempSync(join(tmpdir(), 'tk-money-manual-push-'));
  const path = join(dir, 'metro.json');
  writeFileSync(path, JSON.stringify({ ...record, pid: 2147483647 }), { mode: 0o600 });
  const events = [];
  let announceCleanup;
  let finishManual;
  const checking = new Promise((done) => { announceCleanup = done; });
  const manualMayFinish = new Promise((done) => { finishManual = done; });
  let managed;
  try {
    const manual = withStartupLock(dir, async () => {
      await checkedManagedRecord(true, path, async () => {
        events.push('manual-checks-port');
        announceCleanup();
        await manualMayFinish;
      });
      managed = record;
      events.push('manual-started-metro');
    });
    await Promise.race([checking, manual]);
    await assert.rejects(withStartupLock(dir, () => assert.fail('push entered during manual cleanup'), 0.1), /LOCK_TIMEOUT/);
    const push = withStartupLock(dir, async () => {
      assert.equal(previewAction(managed, true, true), 'reuse');
      events.push('push-reused-metro');
    });
    finishManual();
    await Promise.all([manual, push]);
    assert.deepEqual(events, ['manual-checks-port', 'manual-started-metro', 'push-reused-metro']);
  } finally {
    finishManual();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('pidfd rejects mismatched process start time before signaling the real fixture', { skip: process.platform !== 'linux' }, async () => {
  const fixture = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { detached: true });
  const stopped = once(fixture, 'exit');
  try {
    await once(fixture, 'spawn');
    const ticks = processStat(fixture.pid).startTicks;
    assert.throws(() => signalMetroGroup(fixture.pid, new Map([[fixture.pid, ticks + '0']]), 'SIGTERM'), /SIGNAL_IDENTITY_CHANGED/);
    assert.equal(fixture.signalCode, null);
    signalMetroGroup(fixture.pid, new Map([[fixture.pid, ticks]]), 'SIGTERM');
    assert.deepEqual(await stopped, [null, 'SIGTERM']);
  } finally {
    if (fixture.exitCode === null && fixture.signalCode === null) fixture.kill();
    await stopped;
  }
});

test('missing Git LFS preserves healthy Metro; restored runtime allows manual refresh and stale recovery',
  { skip: process.platform !== 'linux' }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'tk-manual-live-'));
    const root = join(dir, 'project'), home = join(dir, 'home'), bin = join(dir, 'bin');
    const write = (path, data, mode) => {
      mkdirSync(join(path, '..'), { recursive: true });
      writeFileSync(path, data, mode ? { mode } : undefined);
    };
    const starter = join(root, 'scripts/codespaces/start-codespace-expo.mjs');
    // The Cloud machine reserves 8081-8083/8085 for system services. Limit
    // this isolated fixture's candidate ports to 8084; lifecycle code is real.
    const source = readFileSync(new URL('../../scripts/codespaces/start-codespace-expo.mjs', import.meta.url), 'utf8');
    assert.ok(source.includes('[8081, 8082, 8083, 8084, 8085]'));
    write(starter, source.replace('[8081, 8082, 8083, 8084, 8085]', '[8084]'));
    write(join(root, '.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs'),
      readFileSync(new URL('../../.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs', import.meta.url)));
    write(join(root, 'config/expo-project.json'), JSON.stringify({ owner: 'tnyx-23' }));
    write(join(root, 'config/expo-project.cjs'), readFileSync(new URL('../../config/expo-project.cjs', import.meta.url)));
    write(join(root, 'package.json'), JSON.stringify({ type: 'module', scripts: { mobile: 'expo start --tunnel --go' } }));
    write(join(root, '.gitignore'), 'node_modules/\n');
    write(join(root, 'node_modules/.bin/expo'), `#!${process.execPath}\nconsole.log('tnyx-23');\n`, 0o700);
    write(join(root, 'node_modules/.package-lock.json'), '{}');
    write(join(bin, 'npm'), `#!${process.execPath}
if (process.argv[2] === 'ci') process.exit(0);
require('node:http').createServer((req, res) => {
  if (req.url === '/status') res.end('packager-status:running');
  else { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ url: 'exps://synthetic.exp.direct' })); }
}).listen(Number(process.argv.at(-1)), '127.0.0.1');
`, 0o700);
    const realGit = execFileSync('which', ['git'], { encoding: 'utf8' }).trim();
    // Exercise the actual sync guard independently of the host's LFS package.
    // Every non-LFS Git command is forwarded unchanged to the real executable.
    write(join(bin, 'git'), `#!${process.execPath}
const { spawnSync } = require('node:child_process');
const args = process.argv.slice(2);
if (args[0] === 'lfs' && args[1] === 'version') {
  if (process.env.TK_TEST_LFS_MISSING === '1') process.exit(1);
  console.log('git-lfs/3.3.0 (fixture)');
  process.exit(0);
}
const result = spawnSync(${JSON.stringify(realGit)}, args, { stdio: 'inherit' });
process.exit(result.status ?? 1);
`, 0o700);
    const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
    git('init', '-q'); git('add', '.');
    git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'synthetic preview');
    const head = git('rev-parse', 'HEAD');
    git('fetch', '-q', '.', head);
    const recordPath = join(home, '.cache/tk-money-expo-preview/metro.json');
    try {
      // Keep the parent alive to reap its real synthetic Metro children.
      const result = spawnSync(process.execPath, ['--input-type=module', '-e', `
        import os from 'node:os';
        import assert from 'node:assert/strict';
        import { existsSync, readFileSync, writeFileSync } from 'node:fs';
        import { syncBuiltinESMExports } from 'node:module';
        os.homedir = () => ${JSON.stringify(home)};
        syncBuiltinESMExports();
        const { syncSelected, stopManaged, withStartupLock } = await import(${JSON.stringify(pathToFileURL(starter).href)});
        const path = ${JSON.stringify(recordPath)};
        const head = ${JSON.stringify(head)};
        const read = () => JSON.parse(readFileSync(path, 'utf8'));
        await withStartupLock(${JSON.stringify(join(home, '.cache/tk-money-expo-preview'))}, async () => {
          try {
            await syncSelected(head, head, true);
            const first = read();
            process.env.TK_TEST_LFS_MISSING = '1';
            try {
              await assert.rejects(syncSelected(head, head, true), /GIT_LFS_REQUIRED/);
              assert.deepEqual(read(), first, 'missing LFS must leave the managed record unchanged');
              process.kill(first.pid, 0);
              const status = await fetch('http://127.0.0.1:' + first.port + '/status');
              assert.equal(await status.text(), 'packager-status:running');
            } finally {
              delete process.env.TK_TEST_LFS_MISSING;
            }
            await syncSelected(head, head, true);
            const second = read();
            assert.notEqual(first.pid, second.pid, 'same-SHA manual run must replace healthy Metro');
            assert.equal(second.port, 8084);
            await stopManaged(second, true);
            writeFileSync(path, JSON.stringify(second), { mode: 0o600 });
            await syncSelected(head, head, true);
            assert.notEqual(read().pid, second.pid);
            assert.equal(read().port, 8084);
          } finally {
            if (existsSync(path)) await stopManaged(read(), true);
          }
        });
      `], { cwd: root, env: { ...process.env, PATH: bin + ':' + process.env.PATH,
        EXPO_OWNER: 'tnyx-23', EXPO_SLUG: 'tanik',
        EAS_PROJECT_ID: '2c9820da-ab05-4bd0-9cf5-f6c646667cc5' },
      encoding: 'utf8', timeout: 25000 });
      assert.equal(result.status, 0, result.stderr + result.stdout);
      assert.match(result.stdout, /MANUAL_REFRESH/);
      assert.match(result.stdout, /STALE_RECORD_CLEARED/);
      assert.equal(existsSync(recordPath), false);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

test('event startup retry and shutdown admission stop before another mutation', async () => {
  const controller = new AbortController();
  const checkpoint = async () => { if (controller.signal.aborted) throw Error('ACTIVE_REFRESH_ABORTED'); };
  let attempts = 0;
  await assert.rejects(retryStartup(async () => {
    attempts++;
    return { reason: 'START_TIMEOUT', category: 'NETWORK' };
  }, true, async () => controller.abort(), () => {}, checkpoint), /^Error: ACTIVE_REFRESH_ABORTED$/);
  assert.equal(attempts, 1);
  let sends = 0;
  await assert.rejects(stopOwnedMetro(record, {
    verify: async () => ({ state: 'OWNED_METRO', group }),
    send: () => { sends++; },
    checkpoint,
  }), /^Error: ACTIVE_REFRESH_ABORTED$/);
  assert.equal(sends, 0);
});

test('event shutdown keeps settling an admitted TERM before rejecting cancellation', async () => {
  const controller = new AbortController();
  const checkpoint = async () => { if (controller.signal.aborted) throw Error('ACTIVE_REFRESH_ABORTED'); };
  const events = [];
  let time = 0, remaining = group;
  await assert.rejects(stopOwnedMetro(record, {
    verify: async () => ({ state: 'OWNED_METRO', group: remaining }),
    readGroup: () => remaining,
    readLeader: () => null,
    send: async (_pid, _group, name) => { events.push(name); controller.abort(); },
    ensureFree: async () => events.push('port-checked'),
    pause: async ms => { time += ms; remaining = new Map(); },
    now: () => time, log: () => {}, checkpoint,
  }), /^Error: ACTIVE_REFRESH_ABORTED$/);
  assert.deepEqual(events, ['SIGTERM', 'port-checked']);
  assert.equal(time, 250);
});

test('event pidfd helper fails closed on wrong start ticks and settles real TERM',
  { skip: process.platform !== 'linux', timeout: 10000 }, async () => {
    const fixture = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { detached: true });
    const stopped = once(fixture, 'exit');
    const checkpoint = async () => {};
    try {
      await once(fixture, 'spawn');
      const ticks = processStat(fixture.pid).startTicks;
      await assert.rejects(signalEventMetroGroup(fixture.pid, new Map([[fixture.pid, ticks + '0']]), 'SIGTERM', checkpoint),
        /^Error: ACTIVE_COMMAND_EXIT_FAILED$/);
      assert.equal(fixture.signalCode, null);
      await assert.rejects(signalEventMetroGroup(fixture.pid, new Map([[fixture.pid, ticks]]), 'SIGKILL', checkpoint),
        /^Error: ACTIVE_EVENT_INPUT_DENIED$/);
      assert.equal(fixture.signalCode, null);
      await signalEventMetroGroup(fixture.pid, new Map([[fixture.pid, ticks]]), 'SIGTERM', checkpoint);
      assert.deepEqual(await stopped, [null, 'SIGTERM']);
    } finally {
      if (fixture.exitCode === null && fixture.signalCode === null) fixture.kill();
      await stopped;
    }
  });

test('real managed startup cancellation and TERM settlement retain custody under flock',
  { skip: process.platform !== 'linux', timeout: 30000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'tk-event-metro-'));
    const state = join(dir, '.cache', 'tk-money-expo-preview');
    const pidPath = join(state, 'metro.json'), marker = join(state, 'startup.lock');
    const journalPath = join(state, METRO_CUSTODY_FILE);
    const started = join(dir, 'started'), status = join(dir, 'status'), term = join(dir, 'term');
    const tunnel = join(dir, 'tunnel'), exited = join(dir, 'exited');
    mkdirSync(state, { recursive: true, mode: 0o700 });
    // Same fake npm command shape as the existing Linux startup fixture.
    // A real loopback server holds the readiness response body open.
    // Independent fixture expiry bounds cleanup even if an assertion fails.
    const fake = [
      'const fs = require("node:fs");',
      'const http = require("node:http");',
      'fs.writeFileSync(' + JSON.stringify(started) + ', "started");',
      'process.on("SIGTERM", () => { fs.writeFileSync(' + JSON.stringify(term) + ', "term");',
      '  setTimeout(() => { fs.writeFileSync(' + JSON.stringify(exited) + ', "exited"); process.exit(0); }, 500); });',
      'setTimeout(() => process.exit(0), 12000).unref();',
      'http.createServer((req, res) => {',
      '  if (req.url === "/status") { res.writeHead(200); res.write("packager-");',
      '    fs.writeFileSync(' + JSON.stringify(status) + ', "status"); }',
      '  else { fs.writeFileSync(' + JSON.stringify(tunnel) + ', "tunnel"); res.end("{}"); }',
      '}).listen(Number(process.argv.at(-1)), "127.0.0.1");',
    ].join('\n');
    writeFileSync(join(dir, 'npm'), '#!' + process.execPath + '\n' + fake + '\n', { mode: 0o700 });
    const starter = new URL('../../scripts/codespaces/start-codespace-expo.mjs', import.meta.url).href;
    const program = [
      'import os from "node:os";',
      'import assert from "node:assert/strict";',
      'import { existsSync, readFileSync } from "node:fs";',
      'import { syncBuiltinESMExports } from "node:module";',
      'import { setTimeout as wait } from "node:timers/promises";',
      'os.homedir = () => ' + JSON.stringify(dir) + '; syncBuiltinESMExports();',
      'const { startAttempt, stopManaged, withStartupLock } = await import(' + JSON.stringify(starter) + ');',
      'const path = ' + JSON.stringify(pidPath) + ';',
      'const read = () => JSON.parse(readFileSync(path, "utf8"));',
      'const checkpoint = signal => async () => { if (signal.aborted) throw Error("ACTIVE_REFRESH_ABORTED"); };',
      'const until = async path => { const deadline = Date.now() + 7000; while (!existsSync(path)) {',
      '  if (Date.now() >= deadline) throw Error("FIXTURE_FILE_TIMEOUT"); await wait(10); } };',
      'const attempt = c => startAttempt("synthetic", false, 8084, checkpoint(c.signal), c.signal);',
      'await withStartupLock(' + JSON.stringify(state) + ', async () => {',
      '  try {',
      '    const before = new AbortController(); before.abort();',
      '    await assert.rejects(attempt(before), /^Error: ACTIVE_REFRESH_ABORTED$/);',
      '    assert.equal(existsSync(' + JSON.stringify(started) + '), false);',
      '    assert.equal(existsSync(path), false);',
      '    const startup = new AbortController();',
      '    const startupOutcome = attempt(startup).then(() => null, error => error);',
      '    try { await until(' + JSON.stringify(status) + '); }',
      '    finally { startup.abort(); assert.equal((await startupOutcome)?.message, "ACTIVE_REFRESH_ABORTED"); }',
      '    const custody = read();',
      '    assert.equal(custody.port, 8084);',
      '    const journalPath = ' + JSON.stringify(journalPath) + ';',
      '    const receipts = () => readFileSync(journalPath, "utf8").trim().split("\\n").map(JSON.parse);',
      '    assert.equal(receipts()[0].id, custody.custodyId);',
      '    assert.equal(receipts()[1].pid, custody.pid);',
      '    assert.notEqual(receipts()[1].supervisorPid, custody.pid);',
      '    assert.equal(existsSync(' + JSON.stringify(tunnel) + '), false);',
      '    const stop = new AbortController();',
      '    const stopOutcome = stopManaged(custody, false, checkpoint(stop.signal)).then(() => null, error => error);',
      '    try { await until(' + JSON.stringify(term) + '); stop.abort();',
      '      assert.equal(existsSync(' + JSON.stringify(marker) + '), true);',
      '      assert.deepEqual(read(), custody);',
      '    } finally { stop.abort(); assert.equal((await stopOutcome)?.message, "ACTIVE_REFRESH_ABORTED"); }',
      '    assert.equal(existsSync(' + JSON.stringify(exited) + '), true);',
      '    assert.equal(receipts()[2].kind, "settled");',
      '    assert.deepEqual(read(), custody);',
      '    assert.equal(existsSync(' + JSON.stringify(tunnel) + '), false);',
      '  } finally { if (existsSync(path)) await stopManaged(read()); }',
      '});',
    ].join('\n');
    try {
      const result = spawnSync(process.execPath, ['--input-type=module', '-e', program], {
        env: { ...process.env, PATH: dir + ':' + process.env.PATH }, encoding: 'utf8', timeout: 25000,
      });
      assert.equal(result.status, 0, result.stderr + result.stdout);
      assert.equal(existsSync(pidPath), false);
      assert.equal(existsSync(marker), false);
      assert.equal(existsSync(journalPath), false);
      assert.match(result.stdout, /METRO_SIGTERM/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

test('event Metro shutdown denies a surviving session member without expanding signaling', async () => {
  const events = [];
  await assert.rejects(stopOwnedMetro(record, {
    verify: async () => ({ state: 'OWNED_METRO', group }),
    readGroup: () => new Map(),
    readLeader: () => null,
    send: (_pid, targets, name) => { events.push(name); assert.deepEqual(targets, group); },
    ensureFree: async () => events.push('port-checked'),
    readSessionMembers: pid => { assert.equal(pid, record.pid); return true; },
    checkpoint: async () => {}, log: () => {},
  }), /^Error: ACTIVE_COMMAND_UNSETTLED$/);
  assert.deepEqual(events, ['SIGTERM', 'port-checked']);
});

test('persistent custody reservation blocks same-kernel recovery and permits explicit previous-kernel cleanup',
  { skip: process.platform !== 'linux' }, async () => {
    const dir = mkdtempSync(join(tmpdir(), 'tk-metro-journal-'));
    const path = join(dir, 'metro.json'), journal = join(dir, METRO_CUSTODY_FILE);
    const header = { version: 1, id: '11111111-1111-4111-8111-111111111111',
      bootId: currentBootId(), initTicks: processStat(1).startTicks, port: 8084 };
    const save = value => writeFileSync(journal, JSON.stringify(value) + '\n', { mode: 0o600 });
    try {
      save(header);
      assert.equal(readMetroCustodySnapshot(path).header.id, header.id);
      await assert.rejects(checkedManagedRecord(false, path), /^Error: ACTIVE_METRO_CUSTODY_PENDING$/);
      await assert.rejects(checkedManagedRecord(true, path, () => assert.fail('must not reach port recovery')),
        /^Error: ACTIVE_METRO_CUSTODY_LOST$/);
      assert.equal(existsSync(journal), true);
      save({ ...header, initTicks: header.initTicks + '0' });
      await assert.rejects(checkedManagedRecord(true, path), /^Error: ACTIVE_METRO_CUSTODY_LOST$/);
      assert.equal(existsSync(journal), true);
      const previous = { ...header, bootId: '22222222-2222-4222-8222-222222222222' };
      assert.notEqual(previous.bootId, currentBootId());
      save(previous);
      await assert.rejects(checkedManagedRecord(true, path, async () => { throw Error('PORT_OCCUPIED'); }), /PORT_OCCUPIED/);
      assert.equal(existsSync(journal), true);
      assert.equal(await checkedManagedRecord(true, path, async port => assert.equal(port, 8084)), null);
      assert.equal(existsSync(journal), false);
      writeFileSync(journal, JSON.stringify(header), { mode: 0o600 });
      assert.throws(() => readMetroCustodySnapshot(path), /^Error: ACTIVE_METRO_CUSTODY_INVALID$/);
      rmSync(journal);
      const target = join(dir, 'foreign');
      writeFileSync(target, JSON.stringify(header) + '\n', { mode: 0o600 });
      symlinkSync(target, journal);
      assert.throws(() => readMetroCustodySnapshot(path), /^Error: ACTIVE_METRO_CUSTODY_UNSAFE$/);
      assert.equal(existsSync(target), true);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

test('persistent Metro supervisor loss and escaped descendant settlement use actual Linux fixtures',
  { skip: process.platform !== 'linux', timeout: 40000 }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'tk-metro-supervisor-'));
    const state = join(dir, '.cache', 'tk-money-expo-preview'), path = join(state, 'metro.json');
    const journal = join(state, METRO_CUSTODY_FILE), release = join(dir, 'release'), adopted = join(dir, 'adopted');
    const childDone = join(dir, 'child-done'), descendantReady = join(dir, 'descendant-ready');
    mkdirSync(state, { recursive: true, mode: 0o700 });
    const descendant = [
      'import os, time',
      'parent = os.getppid()',
      'open(' + JSON.stringify(descendantReady) + ', "w").close()',
      'deadline = time.monotonic() + 12',
      'while not os.path.exists(' + JSON.stringify(release) + ') and time.monotonic() < deadline:',
      '    if os.getppid() != parent: open(' + JSON.stringify(adopted) + ', "w").close()',
      '    time.sleep(0.02)',
      'open(' + JSON.stringify(childDone) + ', "w").close()',
    ].join('\n');
    const fake = [
      'const fs=require("node:fs");const {spawn}=require("node:child_process");',
      'if(!fs.existsSync(' + JSON.stringify(release) + ')){const child=spawn("/usr/bin/python3",["-I","-c",' +
        JSON.stringify(descendant) + '],{detached:true,stdio:"ignore"});child.unref();}',
      'process.on("SIGTERM",()=>process.exit(0));',
      'const deadline=Date.now()+12000;const marker='+JSON.stringify(join(dir,'finish-metro'))+';',
      'setInterval(()=>{if(fs.existsSync(marker)||Date.now()>deadline)process.exit(0)},50).unref();',
      'require("node:http").createServer((req,res)=>{if(req.url==="/status")res.end("packager-status:running");',
      'else res.end(JSON.stringify({url:"exps://synthetic.exp.direct"}));}).listen(Number(process.argv.at(-1)),"127.0.0.1");',
    ].join('\n');
    writeFileSync(join(dir, 'npm'), '#!' + process.execPath + '\n' + fake + '\n', { mode: 0o700 });
    const starter = new URL('../../scripts/codespaces/start-codespace-expo.mjs', import.meta.url).href;
    const preflight = new URL('../../.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs', import.meta.url).href;
    const program = [
      'import os from "node:os"; import assert from "node:assert/strict";',
      'import { existsSync, readFileSync, writeFileSync } from "node:fs";',
      'import { syncBuiltinESMExports } from "node:module"; import { setTimeout as wait } from "node:timers/promises";',
      'os.homedir=()=>'+JSON.stringify(dir)+';syncBuiltinESMExports();',
      'const { startAttempt, stopManaged, checkedManagedRecord, withStartupLock }=await import('+JSON.stringify(starter)+');',
      'const { processStat, readMetroCustodySnapshot, requireSettledMetroCustody, requirePreviewListenerNow }=await import('+JSON.stringify(preflight)+');',
      'const projectRoot='+JSON.stringify(fileURLToPath(new URL('../..', import.meta.url)).replace(/\/$/, ''))+';',
      'const path='+JSON.stringify(path)+',release='+JSON.stringify(release)+',adopted='+JSON.stringify(adopted)+',done='+JSON.stringify(childDone)+';',
      'const read=()=>JSON.parse(readFileSync(path,"utf8"));const checkpoint=async()=>{};',
      'const until=async predicate=>{const end=Date.now()+7000;while(!predicate()){if(Date.now()>end)throw Error("FIXTURE_TIMEOUT");await wait(20)}};',
      'await withStartupLock('+JSON.stringify(state)+',async()=>{',
      '  try {',
      '    await startAttempt("synthetic",false,8084,checkpoint);const first=read();',
      '    await until(()=>existsSync('+JSON.stringify(descendantReady)+'));',
      '    let finished=false;const stopping=stopManaged(first,false,checkpoint).finally(()=>{finished=true});',
      '    stopping.catch(()=>{});',
      '    try {await until(()=>existsSync(adopted));assert.equal(finished,false);assert.equal(existsSync(path),true);',
      '      assert.equal(readMetroCustodySnapshot(path).settled,undefined);}',
      '    finally {writeFileSync(release,"release");await stopping;}',
      '    assert.equal(existsSync(done),true);assert.equal(existsSync(path),false);',
      '    assert.equal(readMetroCustodySnapshot(path),null);',
      '    await startAttempt("synthetic",false,8084,checkpoint);const second=read();const j=readMetroCustodySnapshot(path);',
      '    const {pid,startTicks,bootId,port,custodyId}=second;',
      '    const expected={pid,startTicks,bootId,port,custodyId};',
      '    assert.deepEqual(requirePreviewListenerNow(expected,path,projectRoot),expected);',
      '    assert.throws(()=>requirePreviewListenerNow({...expected,custodyId:"55555555-5555-4555-8555-555555555555"},path,projectRoot),/Managed Metro instance changed/);',
      '    const proc=processStat(j.launch.supervisorPid);assert.equal(proc.startTicks,j.launch.supervisorTicks);',
      '    assert.equal(processStat(second.pid).parent,j.launch.supervisorPid);',
      '    assert.equal(proc.session,j.launch.supervisorPid);assert.equal(proc.group,j.launch.supervisorPid);',
      '    // Fault injection targets only the exact synthetic supervisor spawned above.',
      '    process.kill(j.launch.supervisorPid,"SIGKILL");',
      '    await until(()=>{const p=processStat(j.launch.supervisorPid);return !p||p.state==="Z"});',
      '    assert.equal(processStat(second.pid).startTicks,second.startTicks);',
      '    assert.throws(()=>requirePreviewListenerNow(expected,path,projectRoot),/ACTIVE_METRO_CUSTODY_LOST/);',
      '    await assert.rejects(stopManaged(second,false,checkpoint),/ACTIVE_METRO_CUSTODY_LOST/);',
      '    await assert.rejects(checkedManagedRecord(true,path),/ACTIVE_METRO_CUSTODY_LOST/);',
      '    assert.deepEqual(read(),second);assert.equal(readMetroCustodySnapshot(path).settled,undefined);',
      '    // Do not use production cleanup to signal the now-uncertain child.',
      '    // Release the fixture through its own bounded local marker, not a signal.',
      '    writeFileSync('+JSON.stringify(join(dir,'finish-metro'))+',"finish");',
      '    await until(()=>{const p=processStat(second.pid);return !p||p.state==="Z"});',
      '    assert.throws(()=>requireSettledMetroCustody(second,path,true),/ACTIVE_METRO_CUSTODY_LOST/);',
      '    await assert.rejects(checkedManagedRecord(true,path),/ACTIVE_METRO_CUSTODY_LOST|PID_PRESENT/);',
      '  } finally {writeFileSync(release,"release");writeFileSync('+JSON.stringify(join(dir,'finish-metro'))+',"finish");}',
      '});',
    ].join('\n');
    try {
      const result = spawnSync(process.execPath, ['--input-type=module','-e',program], {
        env: { ...process.env, PATH: dir + ':' + process.env.PATH }, encoding: 'utf8', timeout: 30000,
      });
      assert.equal(result.status, 0, result.stderr + result.stdout);
      assert.equal(existsSync(path), true);
      assert.equal(existsSync(journal), true);
      // The bounded synthetic child has exited before the successful
      // fixture return; no production process or state was used.
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });


test('shared kernel recovery policy rejects malformed boot values and legacy event identity', () => {
  const first = '11111111-1111-4111-8111-111111111111';
  const next = '22222222-2222-4222-8222-222222222222';
  assert.equal(kernelBootChanged(first, first), false);
  assert.equal(kernelBootChanged(first, next), true);
  for (const malformed of [undefined, '', first + ':1', [first]]) {
    assert.throws(() => kernelBootChanged(malformed, next), /ACTIVE_BOOT_DENIED/);
    assert.throws(() => kernelBootChanged(first, malformed ?? ''), /ACTIVE_BOOT_DENIED/);
  }
  assert.throws(() => requireSupervisedMetroIdentity(record), /ACTIVE_SUPERVISED_METRO_REQUIRED/);
  const supervised = { ...record, bootId: first, custodyId: next };
  assert.equal(requireSupervisedMetroIdentity(supervised), supervised);
});


test('abrupt controller loss after persistent launch receipt blocks restart until positive settlement',
  { skip: process.platform !== 'linux', timeout: 30000 }, async () => {
    const dir = mkdtempSync(join(tmpdir(), 'tk-metro-controller-loss-'));
    const state = join(dir, '.cache', 'tk-money-expo-preview');
    const path = join(state, 'metro.json'), release = join(dir, 'release');
    const journal = join(state, METRO_CUSTODY_FILE);
    const starter = new URL('../../scripts/codespaces/start-codespace-expo.mjs', import.meta.url).href;
    const preflight = new URL('../../.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs', import.meta.url).href;
    mkdirSync(state, { recursive: true, mode: 0o700 });
    const fake = [
      'const fs=require("node:fs");const until=Date.now()+12000;',
      'setInterval(()=>{if(fs.existsSync('+JSON.stringify(release)+')||Date.now()>until)process.exit(0)},20);',
    ].join('\n');
    writeFileSync(join(dir, 'npm'), '#!'+process.execPath+'\n'+fake+'\n', { mode: 0o700 });
    const program = [
      'import os from "node:os";import {syncBuiltinESMExports} from "node:module";',
      'import {existsSync} from "node:fs";',
      'os.homedir=()=>'+JSON.stringify(dir)+';syncBuiltinESMExports();',
      'const {startAttempt,withStartupLock}=await import('+JSON.stringify(starter)+');',
      'const {readMetroCustodySnapshot}=await import('+JSON.stringify(preflight)+');',
      'const path='+JSON.stringify(path)+';',
      'await withStartupLock('+JSON.stringify(state)+',()=>startAttempt("synthetic",false,8084,async()=>{',
      '  const j=readMetroCustodySnapshot(path);if(j?.launch&&!existsSync(path)){',
      '    process.send("launch-receipt");await new Promise(()=>setInterval(()=>{},1000));',
      '  }',
      '}));',
    ].join('\n');
    let child;
    const until = async predicate => {
      const deadline = Date.now()+9000;
      while (!predicate()) {
        if (Date.now()>deadline) throw Error('FIXTURE_TIMEOUT');
        await new Promise(resolve => setTimeout(resolve,25));
      }
    };
    try {
      child = spawn(process.execPath,['--input-type=module','-e',program], {
        env:{...process.env,PATH:dir+':'+process.env.PATH},stdio:['ignore','ignore','ignore','ipc'],
      });
      const exited = once(child,'exit');
      const [message] = await once(child,'message',{signal:AbortSignal.timeout(8000)});
      assert.equal(message,'launch-receipt');
      assert.equal(existsSync(path),false);
      const reservation = readMetroCustodySnapshot(path);
      assert.ok(reservation.launch);
      assert.equal(reservation.settled,undefined);
      // Only the spawned disposable controller handle is fault-injected.
      assert.equal(child.kill('SIGKILL'),true);
      assert.deepEqual(await exited,[null,'SIGKILL']);
      await assert.rejects(checkedManagedRecord(false,path), /ACTIVE_METRO_CUSTODY_PENDING/);
      assert.equal(existsSync(journal),true);
      assert.equal(processStat(reservation.launch.pid)?.startTicks,reservation.launch.startTicks);
      writeFileSync(release,'release');
      await until(()=>{
        try {return Boolean(requireSettledMetroCustody(null,path));}
        catch(error){if(error?.code==='OWNERSHIP_RACE')return false;throw error;}
      });
      await withStartupLock(state,async()=>{
        assert.equal(await checkedManagedRecord(true,path),null);
        assert.equal(existsSync(journal),false);
      },15);
    } finally {
      writeFileSync(release,'release');
      if(child&&child.exitCode===null&&child.signalCode===null){const exited=once(child,'exit');child.kill();await exited;}
      rmSync(dir,{recursive:true,force:true});
    }
  });

// Real fixed-port Metro fixtures share this file's sequential lifecycle.
// Other Preview files still execute in parallel. Keep all recovery assertions.
{
const boot = '22222222-2222-2222-2222-222222222222:10';
const metro = { pid: 1234, startTicks: '42', bootId: boot.split(':')[0], port: 8081, custodyId: '66666666-6666-4666-8666-666666666666' };
const session = { generation: '11111111-1111-4111-8111-111111111111', boot, name: 'fixture-preview', id: '42', pr: 22, branch: 'feat/source', platform: 'all', head: 'a'.repeat(40), base: 'b'.repeat(40), mergeBase: 'b'.repeat(40), workerPid: 1235, workerTicks: '43', metro };
test('hard interruption under real flock leaves a durable recovery checkpoint; only exact clean new-boot state may recover', { skip: process.platform !== 'linux', timeout: 20000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-active-interrupted-'));
  const root = join(dir, 'repo'), state = join(dir, 'state');
  mkdirSync(root); mkdirSync(state, { mode: 0o700 });
  const path = join(state, ACTIVE_REFRESH_PENDING_FILE);
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  let child;
  try {
    git('init', '-q');
    git('remote', 'add', 'origin', 'https://github.com/im-tnyx/TK-Money');
    writeFileSync(join(root, 'source.txt'), 'before\n');
    git('add', '.'); git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'before');
    const before = git('rev-parse', 'HEAD');
    writeFileSync(join(root, 'source.txt'), 'after\n');
    git('add', '.'); git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'after');
    const target = git('rev-parse', 'HEAD');
    git('switch', '--detach', before);
    const actual = { ...session, head: before };
    const workerUrl = new URL('../../.github/scripts/codespaces/active-preview-session.mjs', import.meta.url).href;
    const starterUrl = new URL('../../scripts/codespaces/start-codespace-expo.mjs', import.meta.url).href;
    // Synthetic hard service interruption: kill a real process while it holds
    // the lifecycle lock, after a real checkout but before session/marker commit.
    const script = [
      'import { beginPendingRefresh } from ' + JSON.stringify(workerUrl) + ';',
      'import { withStartupLock } from ' + JSON.stringify(starterUrl) + ';',
      'import { execFileSync } from "node:child_process";',
      'await withStartupLock(' + JSON.stringify(state) + ', async () => {',
      'beginPendingRefresh(' + JSON.stringify(path) + ',' + JSON.stringify(actual) + ',' + JSON.stringify({ head: target }) + ');',
      'execFileSync("git", ["switch", "--detach", ' + JSON.stringify(target) + '], { cwd: ' + JSON.stringify(root) + ', stdio: "ignore" });',
      'process.send("mutated"); await new Promise(() => setInterval(() => {}, 1000)); });',
    ].join('\n');
    child = spawn(process.execPath, ['--input-type=module', '-e', script],
      { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
    const exited = once(child, 'exit', { signal: AbortSignal.timeout(10000) });
    exited.catch(() => {});
    const [message] = await once(child, 'message', { signal: AbortSignal.timeout(8000) });
    assert.equal(message, 'mutated');
    assert.equal(child.kill('SIGKILL'), true);
    assert.deepEqual(await exited, [null, 'SIGKILL']);
    assert.equal(readPendingRefresh(path).target, target);
    assert.equal(git('rev-parse', 'HEAD'), target);
    assert.throws(() => requireNoInterruptedRefresh(state), /ACTIVE_INTERRUPTED_REFRESH/);
    const newBoot = '33333333-3333-3333-3333-333333333333:11';
    // The legacy PID marker may need its existing five-second stale grace.
    await withStartupLock(state, () => {
      assert.throws(() => recoverInterruptedRefresh(path, session.name, session.id, root, boot), /ACTIVE_RECOVERY_REQUIRES_NEW_BOOT/);
      assert.throws(() => recoverInterruptedRefresh(path, session.name, session.id, root, boot.split(':')[0] + ':11'), /ACTIVE_RECOVERY_REQUIRES_NEW_BOOT/);
      assert.throws(() => recoverInterruptedRefresh(path, session.name, session.id, root, 'invalid:11'), /ACTIVE_BOOT_DENIED/);
      assert.equal(existsSync(path), true);
      assert.throws(() => recoverInterruptedRefresh(path, 'other-preview', session.id, root, newBoot), /ACTIVE_RECOVERY_IDENTITY_DENIED/);
      writeFileSync(join(root, 'source.txt'), 'unsaved owner work\n');
      assert.throws(() => recoverInterruptedRefresh(path, session.name, session.id, root, newBoot), /ACTIVE_RECOVERY_OWNER_REQUIRED/);
      assert.equal(readFileSync(join(root, 'source.txt'), 'utf8'), 'unsaved owner work\n');
      assert.equal(existsSync(path), true);
      git('restore', '--', 'source.txt'); // explicit repair of synthetic fixture only
      const lock = git('rev-parse', '--path-format=absolute', '--git-path', 'index.lock');
      writeFileSync(lock, 'fixture lock');
      assert.throws(() => requireIdleGit(root), /ACTIVE_GIT_NOT_IDLE/);
      assert.throws(() => recoverInterruptedRefresh(path, session.name, session.id, root, newBoot), /ACTIVE_RECOVERY_OWNER_REQUIRED/);
      assert.equal(readFileSync(lock, 'utf8'), 'fixture lock');
      rmSync(lock); // fixture owner, never production recovery
      assert.doesNotThrow(() => requireIdleGit(root));
      const journalPath = join(state, 'metro-custody.jsonl');
      const reservation = { version: 1, id: metro.custodyId, bootId: newBoot.split(':')[0], initTicks: '10', port: 8084 };
      writeFileSync(journalPath, JSON.stringify(reservation) + '\n', { mode: 0o600 });
      assert.throws(() => recoverInterruptedRefresh(path, session.name, session.id, root, newBoot), /ACTIVE_RECOVERY_CUSTODY_DENIED/);
      assert.equal(existsSync(path), true);
      writeFileSync(journalPath, JSON.stringify({ ...reservation, bootId: boot.split(':')[0] }) + '\n');
      assert.equal(recoverInterruptedRefresh(path, session.name, session.id, root, newBoot), true);
      assert.equal(existsSync(journalPath), true, 'source recovery must not remove Metro evidence');
      assert.doesNotThrow(() => requireNoInterruptedRefresh(state));
      assert.equal(git('rev-parse', 'HEAD'), target);
      assert.equal(git('status', '--porcelain=v1'), '');
    }, 12);
  } finally {
    if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    rmSync(dir, { recursive: true, force: true });
  }
});
}
