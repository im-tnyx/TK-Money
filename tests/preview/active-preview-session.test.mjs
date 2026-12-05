import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, symlinkSync, chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import {
  eligibleActivePR, publicApiUrl, workerEnvironment, publicGitEnvironment,
  validSession, readSession, writeSession, refreshActiveRevision, runSessionCycle, requireWorkerReady, POLL_MS,
  createMetadataReader, takeLocalMetadataToken, activeDiagnostic,
} from '../../.github/scripts/codespaces/active-preview-session.mjs';
import { buildActivePreviewProgram } from '../../.github/scripts/codespaces/build-active-preview-program.mjs';
import { requireSourceDiff } from '../../.github/scripts/codespaces/verify-preview-source-tree.mjs';

const head = 'a'.repeat(40), base = 'b'.repeat(40), next = 'c'.repeat(40);
const generation = '11111111-1111-1111-1111-111111111111';
const boot = '22222222-2222-2222-2222-222222222222:10';
const repo = { id: 1475367706, full_name: 'im-tnyx/TK-Money' };
const metro = { pid: 1234, startTicks: '42', bootId: boot.split(':')[0], port: 8081 };
const session = { generation, boot, name: 'fixture-preview', id: '42', pr: 22,
  branch: 'feat/source', platform: 'all', head, base, mergeBase: base,
  workerPid: 1235, workerTicks: '43', metro };
const pr = (sha = next, extra = {}) => ({ number: 22, state: 'open', changed_files: 1,
  user: { id: 271889561, login: 'im-tnyx' },
  head: { repo, ref: session.branch, sha }, base: { repo, ref: 'main', sha: base }, ...extra });
const selected = { number: 22, head: next, base, mergeBase: base };

function fixture(overrides = {}) {
  const events = [];
  return { events, ops: {
    requireLocal: async () => { events.push('local'); },
    read: async path => { assert.equal(path, 'pulls/22'); events.push('read'); return pr(); },
    select: async () => { events.push('select'); return selected; },
    prepare: async () => { events.push('prepare'); },
    sync: async (before, target) => { assert.equal(before, head); assert.equal(target, next); events.push('sync'); },
    verify: async () => { events.push('verify'); return metro; },
    ...overrides,
  } };
}

test('active observer reads only the activated open same-repo owner PR and revokes closed or altered identity', async () => {
  assert.equal(eligibleActivePR(pr(), 22, session.branch), true);
  for (const invalid of [pr(next, { state: 'closed' }), pr(next, { number: 23 }),
    pr(next, { user: { id: 10, login: 'im-tnyx' } }),
    pr(next, { head: { ...pr().head, ref: 'other' } }),
    pr(next, { head: { ...pr().head, repo: { ...repo, id: 1 } } }), null]) {
    const { ops } = fixture({ read: async () => invalid, sync: () => assert.fail('unauthorized sync') });
    assert.deepEqual(await refreshActiveRevision(session, ops), { kind: 'revoke' });
  }
});

test('active refresh coalesces unchanged heads and verifies the latest immutable source before and after sync', async () => {
  const idle = fixture({ read: async () => pr(head), sync: () => assert.fail('unchanged sync') });
  assert.deepEqual(await refreshActiveRevision(session, idle.ops), { kind: 'unchanged' });
  const active = fixture();
  const result = await refreshActiveRevision(session, active.ops);
  assert.equal(result.kind, 'refreshed');
  assert.equal(result.session.head, next);
  assert.equal(result.session.generation, generation);
  assert.equal(result.session.metro, metro);
  assert.deepEqual(active.events, ['local', 'read', 'select', 'prepare', 'read', 'local', 'sync', 'verify']);
  let reads = 0;
  const raced = fixture({ read: async () => pr(++reads === 1 ? next : 'd'.repeat(40)),
    sync: () => assert.fail('stale checkout') });
  assert.deepEqual(await refreshActiveRevision(session, raced.ops), { kind: 'retry' });
  const closed = fixture({ read: async () => pr(next, { state: 'closed' }),
    sync: () => assert.fail('closed checkout') });
  assert.deepEqual(await refreshActiveRevision(session, closed.ops), { kind: 'revoke' });
});

test('stale worker, previous boot, replaced PID or disarmed generation cannot invoke refresh or write state', async () => {
  const identity = { pid: session.workerPid, ticks: session.workerTicks, boot };
  const denied = { requireLocal: () => assert.fail('stale worker must not run') };
  for (const record of [null, { ...session, generation: '33333333-3333-3333-3333-333333333333' },
    { ...session, workerPid: 999 }, { ...session, workerTicks: '44' }, { ...session, boot: boot + '0' }]) {
    const io = { read: () => record, write: () => assert.fail('stale write'), revoke: () => assert.fail('stale revoke') };
    assert.equal(await runSessionCycle(generation, identity, io, denied), 'inactive');
  }
  const active = fixture();
  let saved;
  const io = { read: () => session, write: value => { saved = value; }, revoke: () => assert.fail('unexpected revoke') };
  assert.equal(await runSessionCycle(generation, identity, io, active.ops), 'refreshed');
  assert.equal(saved.head, next);
  const closed = fixture({ read: async () => null });
  let revoked = false;
  assert.equal(await runSessionCycle(generation, identity, { ...io, revoke: () => { revoked = true; } }, closed.ops), 'revoked');
  assert.equal(revoked, true);
});

test('automatic Git source policy rejects protected drift and unsafe Git tree modes', () => {
  const tree = '100644 blob ' + head + '\tsrc/index.ts\0';
  assert.doesNotThrow(() => requireSourceDiff('src/index.ts\0docs/example.md\0', tree));
  assert.doesNotThrow(() => requireSourceDiff('', tree));
  for (const path of ['.github/workflows/preview.yml', 'package.json', 'src/../package.json', 'src/a\nb', 'app.json']) {
    assert.throws(() => requireSourceDiff(path + '\0', tree), /ACTIVE_SOURCE_SCOPE_DENIED/);
  }
  assert.throws(() => requireSourceDiff('src/a', tree), /ACTIVE_SOURCE_SCOPE_DENIED/);
  assert.throws(() => requireSourceDiff('src/a\0', tree.replace('100644', '120000')), /ACTIVE_SOURCE_SCOPE_DENIED/);
  assert.throws(() => requireSourceDiff('src/a\0', tree.replace('100644 blob', '160000 commit')), /ACTIVE_SOURCE_SCOPE_DENIED/);
});

test('observer has fixed public endpoint and strips credentials and Git config injection', () => {
  assert.equal(publicApiUrl('pulls/22'), 'https://api.github.com/repos/im-tnyx/TK-Money/pulls/22');
  assert.match(publicApiUrl('compare/' + base + '...' + head + '?per_page=100'), /api\.github\.com\/repos\/im-tnyx\/TK-Money\/compare/);
  for (const path of ['https://evil.example', '/user/codespaces/foo/start', 'pulls/../user', 'pulls/22?x=1']) {
    assert.throws(() => publicApiUrl(path), /ACTIVE_PUBLIC_PATH_DENIED/);
  }
  const env = { HOME: '/fixture', PATH: '/usr/bin', CODESPACES: 'true', CODESPACE_NAME: 'fixture-preview',
    GH_TOKEN: 'fixture', GITHUB_TOKEN: 'fixture', CODESPACES_TOKEN: 'fixture', EXPO_TOKEN: 'fixture',
    GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'url.evil.insteadOf', NODE_OPTIONS: '--require evil', SSH_AUTH_SOCK: '/fixture' };
  for (const result of [workerEnvironment(env), publicGitEnvironment(env)]) {
    for (const key of ['GH_TOKEN', 'GITHUB_TOKEN', 'CODESPACES_TOKEN', 'EXPO_TOKEN', 'GIT_CONFIG_COUNT',
      'GIT_CONFIG_KEY_0', 'NODE_OPTIONS', 'SSH_AUTH_SOCK']) assert.equal(result[key], undefined);
  }
  assert.equal(publicGitEnvironment(env).GIT_CONFIG_GLOBAL, '/dev/null');
  assert.equal(publicGitEnvironment(env).GIT_TERMINAL_PROMPT, '0');
  assert.ok(POLL_MS >= 90_000);
});

test('private active state is generation-bound and rejects unsafe state files', { skip: process.platform !== 'linux' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-active-state-'));
  const path = join(dir, 'active.json');
  try {
    assert.equal(readSession(path), null);
    assert.equal(validSession(session), true);
    assert.equal(validSession({ ...session, name: 'automatic-orbit-jjxwq55wqr5gcj7gj' }), false);
    writeSession(path, session);
    assert.deepEqual(readSession(path), session);
    writeSession(path, { ...session, head: next });
    assert.equal(readSession(path).head, next);
    chmodSync(path, 0o644);
    assert.throws(() => readSession(path), /ACTIVE_STATE_UNSAFE/);
    chmodSync(path, 0o600);
    symlinkSync(path, join(dir, 'link'));
    assert.throws(() => readSession(join(dir, 'link')), /ACTIVE_STATE_UNSAFE/);
    assert.throws(() => writeSession(join(dir, 'link'), session), /ACTIVE_STATE_UNSAFE/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('trusted packed worker is built from infrastructure files and never starts from PR events or boot', () => {
  const root = new URL('../../', import.meta.url);
  const read = path => readFileSync(new URL(path, root), 'utf8');
  const program = buildActivePreviewProgram(read);
  assert.match(program, /^import \{ control, activeDiagnostic \} from "data:text\/javascript;base64,/);
  assert.equal(spawnSync(process.execPath, ['--input-type=module', '--check'], { input: program }).status, 0);
  const worker = read('.github/scripts/codespaces/active-preview-session.mjs');
  assert.doesNotMatch(worker, /gh codespace|\/user\/codespaces\/|StartCodespace|--start|EXPO_TOKEN:/);
  assert.match(worker, /withStartupLock\(STATE/);
  assert.match(worker, /syncSelected\(before, target, false, true\)/);
  assert.match(worker, /verifyServedSource\(selected.head, platform, selected.mergeBase\)/);
  const workflow = createRequire(import.meta.url)('js-yaml').load(read('.github/workflows/expo-pr-preview.yml'));
  assert.deepEqual(Object.keys(workflow.on), ['workflow_dispatch']);
  const live = workflow.jobs.codespaces_live.steps.map(step => step.run ?? '').join('\n');
  assert.ok(live.indexOf(' - disarm ') < live.indexOf('codespace cp') && live.includes(' - disarm '));
  assert.ok(live.indexOf('trusted-metro-source-probe.mjs"\n') < live.lastIndexOf(' - activate '));
  assert.match(live, /build-active-preview-program\.mjs/);
  const stop = workflow.jobs.codespaces_stop;
  assert.doesNotMatch(JSON.stringify(stop), /codespace ssh|codespace cp|\/start/);
  assert.doesNotMatch(read('.devcontainer/devcontainer.json'), /active-preview|--activate/);
});

test('worker readiness must attest the exact generation, boot, PID and process start time', () => {
  const ack = { generation, boot, pid: session.workerPid, ticks: session.workerTicks };
  const proc = { startTicks: session.workerTicks, group: session.workerPid, session: session.workerPid, state: 'S' };
  assert.equal(requireWorkerReady(ack, generation, boot, session.workerPid, proc), session.workerTicks);
  for (const invalid of [null, { ...ack, generation: 'other' }, { ...ack, boot: 'other' },
    { ...ack, pid: 1 }, { ...ack, ticks: '99' }]) {
    assert.throws(() => requireWorkerReady(invalid, generation, boot, session.workerPid, proc), /ACTIVE_WORKER_START_FAILED/);
  }
  for (const invalid of [null, { ...proc, startTicks: '99' }, { ...proc, group: 1 }, { ...proc, state: 'Z' }]) {
    assert.throws(() => requireWorkerReady(ack, generation, boot, session.workerPid, invalid), /ACTIVE_WORKER_START_FAILED/);
  }
});

test('packed controller executes its full import graph and disarms under real Linux flock', { skip: process.platform !== 'linux' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-packed-controller-'));
  const project = join(dir, 'project'), home = join(dir, 'home');
  try {
    mkdirSync(join(project, 'config'), { recursive: true });
    mkdirSync(home, { mode: 0o700 });
    writeFileSync(join(project, 'config/expo-project.json'), '{"owner":"tnyx-23"}');
    const root = new URL('../../', import.meta.url);
    // The production program uses a fixed Codespace path. Only this fixture
    // replaces it in the packed graph with an isolated synthetic workspace.
    const program = buildActivePreviewProgram(path =>
      readFileSync(new URL(path, root), 'utf8').replaceAll('/workspaces/TK-Money', project));
    const result = spawnSync(process.execPath, ['--input-type=module', '-', 'disarm', 'fixture-preview', '42'], {
      input: program, cwd: project, env: { HOME: home, PATH: process.env.PATH, CODESPACES: 'true',
        CODESPACE_NAME: 'fixture-preview' }, encoding: 'utf8', timeout: 15000, maxBuffer: 4 * 1024 * 1024,
    });
    assert.equal(result.status, 0, 'trusted packed controller failed to load/disarm');
    assert.match(result.stdout, /ACTIVE_SESSION_DISARMED/);
    const bad = spawnSync(process.execPath, ['--input-type=module', '-', 'disarm', 'different-preview', '42'], {
      input: program, cwd: project, env: { HOME: home, PATH: process.env.PATH, CODESPACES: 'true',
        CODESPACE_NAME: 'fixture-preview' }, encoding: 'utf8', timeout: 15000, maxBuffer: 4 * 1024 * 1024,
    });
    assert.equal(bad.status, 1);
    assert.doesNotMatch(bad.stdout, /ACTIVE_SESSION_DISARMED/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('metadata authentication uses only fixed GET routes and never falls back to a PAT or other secret', async () => {
  const token = 'ghu_' + 'a'.repeat(36);
  const env = { GITHUB_TOKEN: token, GH_TOKEN: 'other-fixture', EXPO_TOKEN: 'other-fixture',
    CODESPACES_TOKEN: 'other-fixture', PR_READ_TOKEN: 'other-fixture', HOME: '/fixture' };
  assert.equal(takeLocalMetadataToken(env), token);
  assert.deepEqual(env, { HOME: '/fixture' });
  let calls = 0;
  const read = createMetadataReader(token, async (url, options) => {
    calls++;
    assert.equal(url, publicApiUrl('pulls/22'));
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.authorization, 'Bearer ' + token);
    return new Response(JSON.stringify(pr()), { status: 200 });
  });
  assert.deepEqual(await read('pulls/22'), pr());
  await assert.rejects(read('/user/codespaces/fixture/start'), /ACTIVE_PUBLIC_PATH_DENIED/);
  assert.equal(calls, 1);
  for (const invalid of [undefined, '', 'ghp_' + 'a'.repeat(36), 'github_pat_fixture']) {
    assert.throws(() => createMetadataReader(invalid), /ACTIVE_LOCAL_AUTH_REQUIRED/);
  }
  assert.equal(activeDiagnostic(Error('untrusted raw detail ' + token)), 'ACTIVE_INTERNAL_FAILED');
});

test('authenticated metadata respects exhausted quota and distinguishes denied and expired credentials', async () => {
  const token = 'ghu_' + 'b'.repeat(36);
  const now = 1_800_000_000_000;
  const reader = (status, headers = {}) => createMetadataReader(token,
    async () => new Response('{}', { status, headers }), () => now);
  await assert.rejects(reader(403, { 'x-ratelimit-remaining': '0',
    'x-ratelimit-reset': String(now / 1000 + 240) })('pulls/22'),
    error => error.message === 'ACTIVE_METADATA_RATE_LIMITED' && error.retryMs === 241000);
  await assert.rejects(reader(429, { 'retry-after': '120' })('pulls/22'),
    error => error.message === 'ACTIVE_METADATA_RATE_LIMITED' && error.retryMs === 120000);
  await assert.rejects(reader(403, { 'x-ratelimit-remaining': '0' })('pulls/22'),
    /ACTIVE_METADATA_RATE_LIMIT_REACTIVATE/);
  await assert.rejects(reader(401)('pulls/22'), /ACTIVE_LOCAL_AUTH_EXPIRED/);
  await assert.rejects(reader(403)('pulls/22'), /ACTIVE_LOCAL_AUTH_DENIED/);
  assert.equal(await reader(404)('pulls/22'), null);
  const broken = createMetadataReader(token, async () => { throw Error(token); });
  await assert.rejects(broken('pulls/22'), error =>
    error.message === 'ACTIVE_METADATA_NETWORK_FAILED' && !String(error).includes(token));
});

test('packed detached worker accepts a synthetic credential only by IPC and exits when no generation exists',
  { skip: process.platform !== 'linux', timeout: 20000 }, async () => {
    const dir = mkdtempSync(join(tmpdir(), 'tk-active-ipc-'));
    const project = join(dir, 'project'), home = join(dir, 'home');
    let child;
    try {
      mkdirSync(join(project, 'config'), { recursive: true });
      mkdirSync(home, { mode: 0o700 });
      writeFileSync(join(project, 'config/expo-project.json'), '{"owner":"tnyx-23"}');
      const root = new URL('../../', import.meta.url);
      const program = buildActivePreviewProgram(path =>
        readFileSync(new URL(path, root), 'utf8').replaceAll('/workspaces/TK-Money', project)
          .replace('export const POLL_MS = 90_000;', 'export const POLL_MS = 20;'));
      const moduleUrl = JSON.parse(program.split('\n')[0].split(' from ')[1].slice(0, -1));
      const source = 'import { runWorker } from ' + JSON.stringify(moduleUrl) +
        ';\nif (process.env.GITHUB_TOKEN || process.env.GH_TOKEN) process.exit(9);\nawait runWorker(process.argv.slice(2));\n';
      const file = join(dir, 'worker.mjs');
      writeFileSync(file, source, { mode: 0o600 });
      child = spawn(process.execPath, [file, generation], { cwd: project, detached: true,
        env: workerEnvironment({ HOME: home, PATH: process.env.PATH, GITHUB_TOKEN: 'synthetic' }),
        stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
      const exited = once(child, 'exit', { signal: AbortSignal.timeout(15000) });
      // Attach rejection handler even if an earlier assertion fails.
      exited.catch(() => {});
      const [ack] = await Promise.all([
        once(child, 'message', { signal: AbortSignal.timeout(10000) }),
        new Promise((resolve, reject) => child.send({ generation, metadataToken: 'ghu_' + 'c'.repeat(36) },
          error => error ? reject(error) : resolve())),
      ]).then(([message]) => message);
      assert.equal(ack.generation, generation);
      assert.equal(ack.pid, child.pid);
      assert.equal(Object.hasOwn(ack, 'metadataToken'), false);
      child.disconnect();
      assert.deepEqual(await exited, [0, null]);
    } finally {
      if (child?.connected) child.disconnect();
      if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGTERM');
      rmSync(dir, { recursive: true, force: true });
    }
  });

test('base-only movement must validate the actual new base before updating the active session', async () => {
  const movedBase = 'd'.repeat(40);
  const snapshot = pr(head, { base: { ...pr().base, sha: movedBase } });
  const moved = { ...selected, head, base: movedBase };
  const denied = fixture({
    read: async () => snapshot,
    select: async () => moved,
    prepare: async () => { throw Error('ACTIVE_SOURCE_SCOPE_DENIED'); },
    sync: () => assert.fail('unsafe base must not sync or restart Metro'),
  });
  await assert.rejects(refreshActiveRevision(session, denied.ops), /ACTIVE_SOURCE_SCOPE_DENIED/);
  const valid = fixture({
    read: async () => snapshot,
    select: async () => moved,
    sync: () => assert.fail('unchanged head must not restart Metro'),
  });
  const result = await refreshActiveRevision(session, valid.ops);
  assert.equal(result.kind, 'updated');
  assert.equal(result.session.base, movedBase);
  assert.equal(result.session.head, head);
  assert.deepEqual(valid.events, ['local', 'prepare', 'local']);
  let reads = 0;
  const raced = fixture({
    read: async () => ++reads === 1 ? snapshot : pr(head),
    select: async () => moved,
    sync: () => assert.fail('moved base must not sync'),
  });
  assert.deepEqual(await refreshActiveRevision(session, raced.ops), { kind: 'retry' });
});
