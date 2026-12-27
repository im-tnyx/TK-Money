import assert from 'node:assert/strict';
import { existsSync, readFileSync, mkdtempSync, rmSync, symlinkSync, chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import {
  eligibleActivePR, publicApiUrl, workerEnvironment, publicGitEnvironment,
  validSession, readSession, writeSession, refreshActiveRevision, runSessionCycle, requireWorkerReady, runWorker,
  createMetadataReader, createScopedMetadataReader, requireScopedMetadataToken, takeLocalMetadataToken, activeDiagnostic, requireManualDisarmContext,
  readPendingRefresh, recoverInterruptedRefresh, beginPendingRefresh, finishPendingRefresh, retargetPendingRefresh,
  prepareSource, prepareEventSource, refreshRetryDelay, requireIdleGit, createEventCycleCallbacks, createEventReceiverBinding,
  parseEventActivationPayload, activateEventSession, runEventDaemon, settlePriorEventController, sendControllerPidfdTerm,
} from '../../.github/scripts/codespaces/active-preview-session.mjs';
import { buildActivePreviewProgram } from '../../.github/scripts/codespaces/build-active-preview-program.mjs';
import { openActiveEventLifecycle, openControllerEventLifecycle, openTrustedEventLifecycle } from '../../.github/scripts/codespaces/event-relay/lifecycle.mjs';
import { createManualIssuer } from '../../.github/scripts/codespaces/event-relay/issuer.mjs';
import { base64url } from '../../.github/scripts/codespaces/event-relay/protocol.mjs';
import { createHash, webcrypto } from 'node:crypto';
import { createServer } from 'node:http';
import { activatePreviewEvent, buildFramedActivationInput, ghChildEnv, posixQuote, requireAvailableCodespace, SSH_DEMUX } from '../../.github/scripts/codespaces/activate-pr-preview-event.mjs';
import { requireSourceDiff } from '../../.github/scripts/codespaces/verify-preview-source-tree.mjs';
import { ACTIVE_REFRESH_PENDING_FILE, installLockedDependencies,
  requireCompleteDependencies, requireNoInterruptedRefresh, withStartupLock } from '../../scripts/codespaces/start-codespace-expo.mjs';

const head = 'a'.repeat(40), base = 'b'.repeat(40), next = 'c'.repeat(40);
const generation = '11111111-1111-4111-8111-111111111111';
const boot = '22222222-2222-2222-2222-222222222222:10';
const repo = { id: 1475367706, full_name: 'im-tnyx/TK-Money' };
const metro = { pid: 1234, startTicks: '42', bootId: boot.split(':')[0], port: 8081,
  custodyId: '66666666-6666-4666-8666-666666666666' };
const session = { generation, boot, name: 'fixture-preview', id: '42', pr: 22,
  branch: 'feat/source', platform: 'all', head, base, mergeBase: base,
  workerPid: 1235, workerTicks: '43', metro };
const pr = (sha = next, extra = {}) => ({ number: 22, state: 'open', changed_files: 1,
  user: { id: 271889561, login: 'im-tnyx' },
  head: { repo, ref: session.branch, sha }, base: { repo, ref: 'main', sha: base }, ...extra });
const selected = { number: 22, head: next, base, mergeBase: base };

test('manual disarm validates runner-supplied identity syntax and managed checkout without a local token', () => {
  const root = '/var/lib/tk-money-preview/checkout';
  const accept = () => root;
  assert.doesNotThrow(() => requireManualDisarmContext('studious-system-q7wgpqqg9rwp3rqp', '54599444', accept));
  assert.doesNotThrow(() => requireManualDisarmContext('another-dedicated-preview', '123', accept));
  assert.throws(() => requireManualDisarmContext('bad;name', '54599444', accept), /IDENTITY_DENIED/);
  assert.throws(() => requireManualDisarmContext('studious-system-q7wgpqqg9rwp3rqp', '01', accept), /IDENTITY_DENIED/);
  assert.throws(() => requireManualDisarmContext('studious-system-q7wgpqqg9rwp3rqp', '54599444', () => '/tmp'),
    /WORKSPACE_DENIED/);
});

function fixture(overrides = {}) {
  const events = [];
  return { events, ops: {
    requireLocal: async () => { events.push('local'); },
    requireEventAdmission: () => true,
    requirePublicationCustody: () => { events.push('publication-custody'); return true; },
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
  assert.deepEqual(active.events, ['local', 'read', 'select', 'prepare', 'read', 'local', 'sync', 'verify', 'read']);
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
  const pending = { fixture: true };
  const io = { read: () => session, write: value => { saved = value; }, revoke: () => assert.fail('unexpected revoke'),
    begin: () => pending, finish: value => assert.equal(value, pending) };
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
  assert.match(worker, /syncSelected\(before, target, false, true, event\.checkpoint, event\.signal\)/);
  assert.match(worker, /verifyServedSource\(selected.head, platform, selected.mergeBase\)/);
  assert.match(worker, /verifyServedSource\(selected.head, platform, selected.mergeBase, event\.signal, event\.checkpoint\)/);
  const workflow = createRequire(import.meta.url)('js-yaml').load(read('.github/workflows/expo-pr-preview.yml'));
  assert.deepEqual(Object.keys(workflow.on), ['workflow_dispatch']);
  const live = workflow.jobs.codespaces_live.steps.map(step => step.run ?? '').join('\n');
  const disarm = 'node --input-type=module - disarm "$CODESPACE_NAME" "$CODESPACE_ID"';
  const activate = 'node --input-type=module - activate';
  assert.ok(live.includes(disarm) && live.indexOf(disarm) < live.indexOf('codespace cp'));
  assert.doesNotMatch(live, /run-active-preview-login\.mjs disarm/);
  assert.ok(!live.includes(activate));
  assert.match(live, /trusted-metro-source-probe\.mjs/);
  assert.doesNotMatch(worker, /POLL_MS|active-preview-worker\.mjs|for\s*\(\s*;;\s*\)/);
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
    const fixtureCode = path => readFileSync(new URL(path, root), 'utf8')
      .replaceAll('/var/lib/tk-money-preview/checkout', project)
      .replaceAll('studious-system-q7wgpqqg9rwp3rqp', 'fixture-preview')
      .replaceAll('54599444', '42');
    const program = buildActivePreviewProgram(fixtureCode);
    const context = { HOME: home, PATH: process.env.PATH, CODESPACES: 'true',
      CODESPACE_NAME: 'fixture-preview' };
    const execute = (name, id, env, input = program) =>
      spawnSync(process.execPath, ['--input-type=module', '-', 'disarm', name, id], {
        input, cwd: project, env, encoding: 'utf8', timeout: 15000, maxBuffer: 4 * 1024 * 1024,
      });
    const assertDenied = (result, code) => {
      assert.equal(result.status, 1, code);
      assert.equal(result.stdout, '');
      assert.equal(result.stderr.trim(), 'ACTIVE_CONTROL_FAILED: ' + code);
      assert.equal(existsSync(join(home, '.cache', 'tk-money-expo-preview')), false);
    };
    const without = key => {
      const env = { ...context };
      delete env[key];
      return env;
    };
    for (const [name, id, env, code] of [
      ['invalid/name', '42', context, 'ACTIVE_MANUAL_IDENTITY_DENIED'],
      ['automatic-orbit-jjxwq55wqr5gcj7gj', '42',
        context, 'ACTIVE_MANUAL_IDENTITY_DENIED'],
      ['fixture-preview', '0', context, 'ACTIVE_MANUAL_IDENTITY_DENIED'],
      ['fixture-preview', '9007199254740992', context, 'ACTIVE_MANUAL_IDENTITY_DENIED'],
    ]) {
      assertDenied(execute(name, id, env), code);
    }
    assertDenied(spawnSync(process.execPath, ['--input-type=module', '-', 'activate',
      'fixture-preview', '42', '22', head, base, session.mergeBase, 'all'], {
      input: program, cwd: project, env: context, encoding: 'utf8', timeout: 15000,
      maxBuffer: 4 * 1024 * 1024,
    }), 'ACTIVE_POLLING_DISABLED');
    const alias = join(dir, 'alias');
    symlinkSync(project, alias, 'dir');
    const aliasedProgram = buildActivePreviewProgram(path => fixtureCode(path).replaceAll(project, alias));
    assertDenied(execute('fixture-preview', '42', context, aliasedProgram), 'ACTIVE_WORKSPACE_DENIED');
    // Only the controller's root is absent. Its packed dependencies still load
    // from the valid fixture so the realpath exception reaches assertContext.
    const missing = join(dir, 'missing-workspace');
    assert.equal(existsSync(missing), false);
    const missingProgram = buildActivePreviewProgram(path => fixtureCode(path).replaceAll(project,
      path === '.github/scripts/codespaces/active-preview-session.mjs' ? missing : project));
    assertDenied(execute('fixture-preview', '42', context, missingProgram), 'ACTIVE_WORKSPACE_DENIED');
    assert.equal(existsSync(missing), false);
    // Override the platform only in the isolated test child, before control().
    // The genuine packed controller performs the unchanged platform predicate.
    const unsupportedProgram = "Object.defineProperty(process, 'platform', { value: 'win32' });\n" + program;
    assertDenied(execute('fixture-preview', '42', context, unsupportedProgram), 'ACTIVE_PLATFORM_DENIED');
    const result = execute('fixture-preview', '42', context);
    assert.equal(result.status, 0, 'trusted packed controller failed to load/disarm');
    assert.match(result.stdout, /ACTIVE_SESSION_DISARMED/);
    const withoutCodespacesContext = { ...without('CODESPACES') };
    delete withoutCodespacesContext.CODESPACE_NAME;
    assert.equal(execute('fixture-preview', '42', withoutCodespacesContext).status, 0,
      'manual disarm must not depend on provider-local token or environment flags');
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

test('retired periodic worker fails closed without launching or waiting', async () => {
  await assert.rejects(runWorker([generation]), /ACTIVE_POLLING_DISABLED/);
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

test('post-sync PR close revokes; moved head/base never emits successful stale refresh and next cycle starts from verified local SHA', async () => {
  const identity = { pid: session.workerPid, ticks: session.workerTicks, boot };
  const laterHead = 'd'.repeat(40), laterBase = 'e'.repeat(40);
  for (const latest of [pr(next, { state: 'closed' }), null,
    pr(next, { head: { ...pr().head, ref: 'other' } })]) {
    let count = 0, revoked = false, finished = false;
    const ops = fixture({ read: async () => ++count < 3 ? pr() : latest }).ops;
    const io = { read: () => session, begin: () => 'checkpoint',
      finish: () => { finished = true; }, write: () => assert.fail('closed PR must not save success'),
      revoke: () => { revoked = true; } };
    assert.equal(await runSessionCycle(generation, identity, io, ops), 'revoked');
    assert.equal(revoked && finished, true);
  }
  for (const latest of [pr(laterHead), pr(next, { base: { ...pr().base, sha: laterBase } })]) {
    let count = 0, saved, finished = false;
    const ops = fixture({ read: async () => ++count < 3 ? pr() : latest }).ops;
    const io = { read: () => session, begin: () => 'checkpoint',
      finish: () => { assert.equal(saved.head, next); finished = true; },
      write: value => { saved = value; }, revoke: () => assert.fail('eligible superseded PR must not revoke') };
    assert.equal(await runSessionCycle(generation, identity, io, ops), 'superseded');
    assert.equal(finished, true);
    assert.equal(saved.head, next);
    assert.equal(saved.base, base);
    const subsequent = fixture({
      requireLocal: async value => assert.equal(value.head, next),
      read: async () => latest,
      select: async () => ({ ...selected, head: latest.head.sha, base: latest.base.sha }),
      sync: async (before, target) => { assert.equal(before, next); assert.equal(target, latest.head.sha); },
    });
    const result = await refreshActiveRevision(saved, subsequent.ops);
    assert.equal(result.kind, latest.head.sha === next ? 'updated' : 'refreshed');
    assert.equal(result.session.head, latest.head.sha);
    assert.equal(result.session.base, latest.base.sha);
  }
  let reads = 0;
  const changedCount = fixture({ read: async () => ++reads < 3 ? pr() : pr(next, { changed_files: 2 }) });
  assert.deepEqual(await refreshActiveRevision(session, changedCount.ops), { kind: 'revoke' });
});

test('final base-only recheck rejects movement and late closure without writing stale tuple', async () => {
  const changed = pr(head, { base: { ...pr().base, sha: next } });
  for (const [latest, kind] of [[pr(head), 'retry'], [pr(head, { state: 'closed' }), 'revoke']]) {
    let count = 0;
    const { ops } = fixture({
      read: async () => ++count < 3 ? changed : latest,
      select: async () => ({ ...selected, head, base: next }),
      sync: () => assert.fail('base-only movement must not switch source'),
    });
    assert.deepEqual(await refreshActiveRevision(session, ops), { kind });
  }
});

test('checkpoint is written before prepare; late metadata or sync failure retains it without stale success', async () => {
  const identity = { pid: session.workerPid, ticks: session.workerTicks, boot };
  for (const stage of ['prepare', 'pre-read', 'sync', 'post-read']) {
    let pending = false, count = 0, mutated = false;
    const { ops } = fixture({
      prepare: async () => {
        assert.equal(pending, true);
        if (stage === 'prepare') throw Error('fixture failure');
      },
      read: async () => {
        count++;
        if ((stage === 'pre-read' && count === 2) || (stage === 'post-read' && count === 3)) throw Error('fixture failure');
        return pr();
      },
      sync: async () => {
        assert.equal(pending, true);
        mutated = true;
        if (stage === 'sync') throw Error('fixture failure');
      },
    });
    const io = { read: () => session, begin: () => { pending = true; return 'checkpoint'; },
      finish: () => { assert.equal(mutated, false); pending = false; },
      write: () => assert.fail('failed cycle must not publish success'), revoke: () => assert.fail('caller owns error disposition') };
    await assert.rejects(runSessionCycle(generation, identity, io, ops), /fixture failure/);
    assert.equal(pending, stage !== 'pre-read');
  }
});

// The actual prepareSource boundary is exercised with an injected Git
// runner, not by guessing an error message from an arbitrary failing stage.
function failIsolatedFetch(active, target) {
  let isolated;
  try {
    prepareSource(active, target, (cwd, args, options) => {
      if (args[0] === 'init') {
        isolated = cwd;
        assert.equal(options.env.HOME, cwd);
        return '';
      }
      assert.equal(cwd, isolated);
      assert.ok(args.includes('fetch'));
      assert.ok(args.includes('https://github.com/im-tnyx/TK-Money'));
      throw Error('ACTIVE_GIT_OPERATION_FAILED');
    });
  } finally {
    assert.ok(isolated);
    assert.equal(existsSync(isolated), false);
  }
}

test('isolated fetch failure revalidates unchanged local state, clears the real checkpoint and retries the same generation', { skip: process.platform !== 'linux' }, async () => {
  const state = mkdtempSync(join(tmpdir(), 'tk-active-fetch-retry-'));
  const path = join(state, ACTIVE_REFRESH_PENDING_FILE);
  const identity = { pid: session.workerPid, ticks: session.workerTicks, boot };
  let saved = session, checks = 0, fetchError;
  const io = { read: () => saved, begin: (active, target) => beginPendingRefresh(path, active, target),
    finish: pending => { assert.equal(checks, 2); finishPendingRefresh(path, pending); },
    write: () => assert.fail('failed fetch cannot publish a session'),
    revoke: () => assert.fail('safe fetch retry must not revoke') };
  try {
    const { ops } = fixture({
      requireLocal: async value => { assert.deepEqual(value, session); checks++; },
      prepare: (active, target) => {
        assert.equal(readPendingRefresh(path).before, session.head);
        failIsolatedFetch(active, target);
      },
      sync: () => assert.fail('public fetch failure must not import or sync source'),
    });
    await assert.rejects(runSessionCycle(generation, identity, io, ops), error => {
      fetchError = error;
      return error.message === 'ACTIVE_PUBLIC_FETCH_FAILED';
    });
    assert.equal(readPendingRefresh(path), null);
    assert.equal(saved, session);
    for (let failures = 0; failures < 3; failures++) assert.equal(refreshRetryDelay(fetchError, null, failures), 0);
    assert.equal(refreshRetryDelay(fetchError, null, 3), null);
    assert.equal(refreshRetryDelay(fetchError, { pending: true }, 0), null);
    assert.equal(refreshRetryDelay(Error('ACTIVE_PUBLIC_FETCH_FAILED'), null, 0), null);
    const metadata = createMetadataReader('ghu_' + 'a'.repeat(36),
      async () => new Response('{}', { status: 429, headers: { 'retry-after': '120' } }));
    await assert.rejects(metadata('pulls/22'), error => {
      assert.equal(refreshRetryDelay(error, null, 0), 120000);
      assert.equal(refreshRetryDelay(error, null, 3), null);
      assert.equal(refreshRetryDelay(error, { pending: true }, 0), null);
      return true;
    });
    const nextCycle = fixture();
    assert.equal(await runSessionCycle(generation, identity, {
      ...io, finish: pending => finishPendingRefresh(path, pending), write: value => { saved = value; },
    }, nextCycle.ops), 'refreshed');
    assert.equal(saved.head, next);
    assert.equal(saved.generation, generation);
    assert.equal(readPendingRefresh(path), null);
  } finally { rmSync(state, { recursive: true, force: true }); }
});

test('public fetch failure retains the checkpoint when original local verification fails', async () => {
  const identity = { pid: session.workerPid, ticks: session.workerTicks, boot };
  for (const reason of ['ACTIVE_WORKTREE_DENIED', 'ACTIVE_GIT_NOT_IDLE', 'ACTIVE_BOOT_CHANGED',
    'DEPENDENCY_INSTALL_INCOMPLETE', 'Metro listener ownership is uncertain.']) {
    let pending = false, checks = 0;
    const { ops } = fixture({
      requireLocal: async () => { if (++checks === 2) throw Error(reason); },
      prepare: failIsolatedFetch,
      sync: () => assert.fail('must not sync after fetch failure'),
    });
    const io = { read: () => session, begin: () => { pending = true; return 'checkpoint'; },
      finish: () => assert.fail('unverified state must retain checkpoint'),
      write: () => assert.fail('must not publish success'), revoke: () => assert.fail('caller owns revocation') };
    await assert.rejects(runSessionCycle(generation, identity, io, ops), error => {
      assert.equal(error.message, reason);
      assert.equal(refreshRetryDelay(error, pending, 0), null);
      return true;
    });
    assert.equal(pending, true);
    assert.equal(checks, 2);
  }
});

test('local Git import failure is not a public fetch retry and retains the checkpoint', async () => {
  const identity = { pid: session.workerPid, ticks: session.workerTicks, boot };
  let pending = false, localImport = false, isolated;
  const { ops } = fixture({
    prepare: (active, target) => prepareSource(active, target, (cwd, args) => {
      if (args[0] === 'init') { isolated = cwd; return ''; }
      if (cwd === isolated) {
        if (args.includes('fetch')) return '';
        if (args[0] === 'rev-parse') return (args[1].includes('selected') ? target.head : target.base) + '\n';
        if (args[0] === 'count-objects') return 'size: 1\nsize-pack: 1\n';
      }
      if (args[0] === 'ls-remote') return isolated + '\n';
      assert.ok(args.includes('fetch') && args.includes('protocol.file.allow=always'));
      localImport = true;
      throw Error('ACTIVE_GIT_OPERATION_FAILED');
    }),
    sync: () => assert.fail('uncertain local import must not sync'),
  });
  const io = { read: () => session, begin: () => { pending = true; return 'checkpoint'; },
    finish: () => assert.fail('uncertain import must retain checkpoint'),
    write: () => assert.fail('must not publish success'), revoke: () => assert.fail('caller owns revocation') };
  await assert.rejects(runSessionCycle(generation, identity, io, ops), error => {
    assert.equal(error.message, 'ACTIVE_GIT_OPERATION_FAILED');
    assert.equal(refreshRetryDelay(error, null, 0), null);
    return true;
  });
  assert.equal(localImport, true);
  assert.equal(pending, true);
  assert.equal(existsSync(isolated), false);
});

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

test('dependency success stamp is invalidated before installation and incomplete state blocks local startup after failure', { skip: process.platform !== 'linux' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-dependency-stamp-'));
  const marker = join(dir, 'stamp'), stamp = 'a'.repeat(64);
  try {
    for (const result of [{ status: 1 }, { status: null, signal: 'SIGKILL' }, { error: { code: 'ETIMEDOUT' } }]) {
      writeFileSync(marker, stamp + '\n', { mode: 0o600 });
      assert.throws(() => installLockedDependencies(marker, stamp, dir, (cmd, args) => {
        assert.equal(cmd, 'npm'); assert.equal(args[0], 'ci');
        assert.equal(readFileSync(marker, 'utf8'), 'INCOMPLETE\n');
        assert.throws(() => requireCompleteDependencies(marker), /DEPENDENCY_INSTALL_INCOMPLETE/);
        return result;
      }), /Unable to install|DEPENDENCY_TIMEOUT/);
      assert.equal(readFileSync(marker, 'utf8'), 'INCOMPLETE\n');
      assert.throws(() => requireCompleteDependencies(marker), /DEPENDENCY_INSTALL_INCOMPLETE/);
    }
    installLockedDependencies(marker, stamp, dir, () => ({ status: 0 }));
    assert.equal(readFileSync(marker, 'utf8'), stamp + '\n');
    assert.doesNotThrow(() => requireCompleteDependencies(marker));
    const unsafe = join(dir, 'unsafe');
    symlinkSync(marker, unsafe);
    assert.throws(() => installLockedDependencies(unsafe, stamp, dir, () => assert.fail('unsafe marker must not install')), /DEPENDENCY_STAMP_UNSAFE/);
    assert.equal(readFileSync(marker, 'utf8'), stamp + '\n');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

const eventIdentity = { pid: session.workerPid, ticks: session.workerTicks, boot };
function eventFixture(overrides = {}, lock = async task => task()) {
  const controller = new AbortController();
  const { ops, events } = fixture(overrides);
  let record = structuredClone(session), pending = null, writes = 0, finishes = 0, revokes = 0;
  const io = {
    read: () => record,
    pending: () => pending,
    begin: (_, target) => { assert.equal(pending, null); pending = { target: target.head }; return pending; },
    retarget: (expected, target) => {
      assert.equal(expected, pending);
      assert.equal(pending.target, session.head);
      pending = { target: target.head };
      return pending;
    },
    finish: value => { assert.equal(value, pending); pending = null; finishes++; },
    write: value => { record = value; writes++; },
    revoke: () => { record = null; revokes++; },
  };
  const callbacks = createEventCycleCallbacks(generation, session.pr, eventIdentity, io, ops, lock);
  return { controller, ops, events, io, callbacks,
    ctx: { generation, pr: session.pr, trigger: 'commit', signal: controller.signal },
    snapshot: () => ({ record, pending, writes, finishes, revokes }),
    replace: value => { record = value; },
  };
}

test('event controller requires exact PR, trigger and cancellation signal', async () => {
  const f = eventFixture();
  for (const bad of [{ pr: 99 }, { generation: 'other' }, { trigger: 'timer' }, { signal: null }]) {
    await assert.rejects(f.callbacks.reconcile({ ...f.ctx, ...bad }), /ACTIVE_EVENT_INPUT_DENIED/);
  }
  f.controller.abort(Error('fixture private abort reason'));
  await assert.rejects(f.callbacks.reconcile(f.ctx), /^Error: ACTIVE_REFRESH_ABORTED$/);
  assert.equal(f.events.length, 0);
  assert.equal(f.snapshot().pending, null);
});

test('event controller passes signal and checkpoints to actual cycle stages and publishes once', async () => {
  const f = eventFixture();
  for (const name of ['requireLocal', 'read', 'select', 'prepare', 'sync', 'verify']) {
    const original = f.ops[name];
    f.ops[name] = async (...args) => {
      const ctx = args.pop();
      assert.equal(ctx.signal, f.ctx.signal);
      assert.equal(typeof ctx.checkpoint, 'function');
      await ctx.checkpoint();
      return original(...args);
    };
  }
  assert.equal(await f.callbacks.reconcile(f.ctx), 'refreshed');
  assert.equal(f.snapshot().record.head, next);
  assert.equal(f.snapshot().writes, 1);
  assert.equal(f.snapshot().finishes, 1);
  assert.equal(f.snapshot().pending, null);
});

test('event abort at every stage stops later work and retains uncertain mutation checkpoint', async () => {
  for (const stopAt of ['local', 'read', 'select', 'prepare', 'sync', 'verify', 'last-read']) {
    const f = eventFixture();
    let reads = 0, reached = false, callsAfterAbort = 0;
    for (const [name, label] of [['requireLocal','local'], ['read','read'], ['select','select'],
      ['prepare','prepare'], ['sync','sync'], ['verify','verify']]) {
      const original = f.ops[name];
      f.ops[name] = async (...args) => {
        if (f.controller.signal.aborted) callsAfterAbort++;
        const result = await original(...args);
        if (name === 'read') reads++;
        if (label === stopAt || (stopAt === 'last-read' && name === 'read' && reads === 3)) {
          reached = true; f.controller.abort();
        }
        return result;
      };
    }
    await assert.rejects(f.callbacks.reconcile(f.ctx), /ACTIVE_REFRESH_ABORTED/);
    assert.equal(reached, true, stopAt);
    assert.equal(callsAfterAbort, 0, stopAt);
    assert.equal(f.snapshot().writes, 0, stopAt);
    assert.equal(f.snapshot().finishes, 0, stopAt);
    assert.equal(f.snapshot().pending.target, ['prepare','sync','verify','last-read'].includes(stopAt) ? next : head, stopAt);
    await f.callbacks.revoke({ generation, pr: session.pr, reason: 'stop' });
    assert.equal(f.snapshot().revokes, 1);
    assert.equal(f.snapshot().pending.target, ['prepare','sync','verify','last-read'].includes(stopAt) ? next : head, stopAt);
  }
});

test('event generation replacement after sync prevents stale publication and stale cleanup', async () => {
  const f = eventFixture();
  const replacement = { ...session, generation: '33333333-3333-3333-3333-333333333333' };
  f.ops.verify = async () => { f.replace(replacement); return metro; };
  await assert.rejects(f.callbacks.reconcile(f.ctx), /ACTIVE_GENERATION_CHANGED/);
  assert.equal(f.snapshot().writes, 0);
  assert.equal(f.snapshot().finishes, 0);
  assert.equal(f.snapshot().pending.target, next);
  await f.callbacks.revoke({ generation, pr: session.pr });
  assert.equal(f.snapshot().revokes, 0);
  assert.deepEqual(f.snapshot().record, replacement);
});

test('event mode does not import base-only drift or mutate unchanged head', async () => {
  const unchanged = eventFixture({ read: async () => pr(head) });
  assert.equal(await unchanged.callbacks.reconcile(unchanged.ctx), 'unchanged');
  assert.equal(unchanged.snapshot().writes, 0);
  const drift = eventFixture({ read: async () => pr(head, { base: { ...pr().base, sha: next } }),
    prepare: () => assert.fail('base-only event cannot import') });
  assert.equal(await drift.callbacks.reconcile(drift.ctx), 'revoked');
  assert.equal(drift.snapshot().revokes, 1);
  assert.equal(drift.snapshot().pending, null);
});

test('event abort while waiting for lifecycle lock never enters reconciliation', async () => {
  let release, entered = false;
  const held = new Promise(resolve => { release = resolve; });
  const f = eventFixture({}, async task => { entered = true; await held; return task(); });
  const running = f.callbacks.reconcile(f.ctx);
  assert.equal(entered, true);
  f.controller.abort();
  release();
  await assert.rejects(running, /ACTIVE_REFRESH_ABORTED/);
  assert.equal(f.events.length, 0);
  assert.equal(f.snapshot().pending, null);
});

test('event callback holds real Linux flock until in-flight stage settles and cleanup preserves marker',
  { skip: process.platform !== 'linux', timeout: 15000 }, async () => {
  const state = mkdtempSync(join(tmpdir(), 'tk-event-fence-'));
  let release, started;
  const gate = new Promise(resolve => { release = resolve; });
  const waiting = new Promise(resolve => { started = resolve; });
  try {
    const f = eventFixture({ sync: async () => { started(); await gate; } },
      (task, signal) => withStartupLock(state, task, 5, signal));
    const cycle = f.callbacks.reconcile(f.ctx);
    const failed = assert.rejects(cycle, /ACTIVE_REFRESH_ABORTED/);
    await waiting;
    assert.equal(existsSync(join(state, 'startup.lock')), true);
    const contender = spawnSync('/usr/bin/flock', ['-n', '-E', '75', join(state, 'startup.flock'), '/bin/true']);
    assert.equal(contender.status, 75);
    f.controller.abort();
    assert.equal(existsSync(join(state, 'startup.lock')), true);
    release();
    await failed;
    await f.callbacks.revoke({ generation, pr: session.pr });
    assert.equal(f.snapshot().pending.target, next);
    assert.equal(f.snapshot().writes, 0);
    assert.equal(f.snapshot().revokes, 1);
    assert.equal(existsSync(join(state, 'startup.lock')), false);
  } finally { release(); rmSync(state, { recursive: true, force: true }); }
});


test('actual flock waiter cancels before owner release and cannot enter or delete the owner marker',
  { skip: process.platform !== 'linux', timeout: 15000 }, async () => {
    const state = mkdtempSync(join(tmpdir(), 'tk-event-waiter-'));
    const marker = join(state, 'startup.lock');
    let release, entered;
    const held = new Promise(resolve => { release = resolve; });
    const ready = new Promise(resolve => { entered = resolve; });
    const owner = withStartupLock(state, async () => { entered(); await held; }, 5);
    const controller = new AbortController();
    try {
      await ready;
      const original = readFileSync(marker, 'utf8');
      const f = eventFixture({}, (task, signal) => withStartupLock(state, task, 10, signal));
      const waiter = f.callbacks.reconcile({ ...f.ctx, signal: controller.signal });
      const failed = assert.rejects(waiter, /^Error: ACTIVE_REFRESH_ABORTED$/);
      controller.abort(Error('private abort reason'));
      await failed;
      assert.deepEqual(f.events, []);
      assert.equal(f.snapshot().pending, null);
      assert.equal(readFileSync(marker, 'utf8'), original);
      assert.equal(spawnSync('/usr/bin/flock', ['-n', '-E', '75', join(state, 'startup.flock'), '/bin/true']).status, 75);
    } finally {
      release();
      await owner;
      rmSync(state, { recursive: true, force: true });
    }
  });

test('event uncertainty before selection or after prepare preserves a recovery checkpoint',
  async () => {
    for (const failAt of [1, 2]) {
      const f = eventFixture();
      let checks = 0;
      f.ops.requireLocal = async () => {
        if (++checks === failAt) throw Error('ACTIVE_COMMAND_UNSETTLED');
      };
      await assert.rejects(f.callbacks.reconcile(f.ctx), /^Error: ACTIVE_COMMAND_UNSETTLED$/);
      assert.equal(f.snapshot().pending.target, failAt === 1 ? session.head : next);
      assert.equal(f.snapshot().finishes, 0);
      assert.equal(f.snapshot().writes, 0);
      assert.equal(f.events.includes('sync'), false);
      await f.callbacks.revoke({ generation, pr: session.pr });
      assert.equal(f.snapshot().revokes, 1);
      assert.equal(f.snapshot().pending.target, failAt === 1 ? session.head : next);
    }
  });

test('event recovery is durable before the first command and retarget is exact-record fenced',
  { skip: process.platform !== 'linux' }, async () => {
    const dir = mkdtempSync(join(tmpdir(), 'tk-event-custody-'));
    const path = join(dir, 'pending.json');
    try {
      const f = eventFixture();
      f.io.begin = (active, selected) => beginPendingRefresh(path, active, selected);
      f.io.retarget = (expected, selected) => retargetPendingRefresh(path, expected, selected);
      f.io.finish = expected => finishPendingRefresh(path, expected);
      f.ops.requireLocal = async () => {
        const pending = readPendingRefresh(path);
        assert.equal(pending.before, head);
        assert.equal(pending.target, head);
        assert.equal(pending.generation, generation);
        assert.throws(() => retargetPendingRefresh(path, { ...pending, generation: 'other' }, selected), /ACTIVE_STATE_CHANGED/);
        f.controller.abort();
      };
      await assert.rejects(f.callbacks.reconcile(f.ctx), /^Error: ACTIVE_REFRESH_ABORTED$/);
      const pending = readPendingRefresh(path);
      assert.equal(pending.target, head);
      assert.throws(() => recoverInterruptedRefresh(path, session.name, session.id, dir, boot), /ACTIVE_RECOVERY_REQUIRES_NEW_BOOT/);
      const promoted = retargetPendingRefresh(path, pending, selected);
      assert.equal(promoted.before, head);
      assert.equal(promoted.target, next);
      assert.throws(() => retargetPendingRefresh(path, pending, selected), /ACTIVE_STATE_CHANGED/);
      assert.deepEqual(readPendingRefresh(path), promoted);
      await f.callbacks.revoke({ generation, pr: session.pr });
      assert.deepEqual(readPendingRefresh(path), promoted);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });


const finalCandidateMetro = { ...metro, pid: 2345, startTicks: '55',
  custodyId: '44444444-4444-4444-4444-444444444444' };

// Model the metadata race explicitly, after the earlier successful
// verification. The final local proof must use the actual local candidate
// rather than the pre-refresh session or the superseding remote SHA.
function publicationFixture(kind) {
  const f = eventFixture();
  let reads = 0;
  const finalRead = kind === 'unchanged' ? 1 : 3;
  f.ops.read = async () => {
    reads++;
    f.events.push('read');
    return pr(kind === 'unchanged' ? head : kind === 'superseded' && reads === finalRead ? 'd'.repeat(40) : next);
  };
  f.ops.verify = async () => {
    f.events.push('verify');
    return finalCandidateMetro;
  };
  return { ...f, finalMetadataRead: () => reads === finalRead,
    expected: kind === 'unchanged' ? session : { ...session, head: next, metro: finalCandidateMetro } };
}

test('event final publication rechecks exact local candidate after final metadata for unchanged/refreshed/superseded', async () => {
  for (const kind of ['unchanged', 'refreshed', 'superseded']) {
    const f = publicationFixture(kind);
    let finalLocal = 0, finalCustody = 0;
    f.ops.requireLocal = async (candidate, ctx) => {
      if (!f.finalMetadataRead()) return;
      await ctx.checkpoint();
      assert.deepEqual(candidate, f.expected);
      assert.equal(f.snapshot().writes, 0);
      assert.equal(f.snapshot().finishes, 0);
      finalLocal++;
      f.events.push('final-local');
    };
    f.ops.requirePublicationCustody = candidate => {
      assert.deepEqual(candidate, f.expected);
      assert.equal(finalLocal, 1);
      assert.equal(f.snapshot().writes, 0);
      assert.equal(f.snapshot().finishes, 0);
      finalCustody++;
      f.events.push('publication-custody');
      return true;
    };
    assert.equal(await f.callbacks.reconcile(f.ctx), kind);
    assert.deepEqual(f.events.slice(-3), ['read', 'final-local', 'publication-custody']);
    assert.equal(finalCustody, 1);
    assert.deepEqual(f.snapshot().record, f.expected);
    assert.equal(f.snapshot().writes, kind === 'unchanged' ? 0 : 1);
    assert.equal(f.snapshot().finishes, 1);
    assert.equal(f.snapshot().pending, null);
  }
});

test('event final source or supervisor loss retains recovery checkpoint and denies every publication disposition', async () => {
  for (const kind of ['unchanged', 'refreshed', 'superseded']) {
    for (const denial of ['ACTIVE_WORKTREE_DENIED', 'ACTIVE_METRO_CUSTODY_LOST']) {
      const f = publicationFixture(kind);
      f.ops.requireLocal = async candidate => {
        if (!f.finalMetadataRead()) return;
        assert.deepEqual(candidate, f.expected);
        if (denial === 'ACTIVE_WORKTREE_DENIED') throw Error(denial);
      };
      f.ops.requirePublicationCustody = candidate => {
        assert.equal(denial, 'ACTIVE_METRO_CUSTODY_LOST');
        assert.deepEqual(candidate.metro, f.expected.metro);
        throw Error(denial);
      };
      await assert.rejects(f.callbacks.reconcile(f.ctx), { message: denial });
      assert.deepEqual(f.snapshot().record, session);
      assert.equal(f.snapshot().writes, 0);
      assert.equal(f.snapshot().finishes, 0);
      assert.equal(f.snapshot().pending.target, f.expected.head);
      await f.callbacks.revoke({ generation, pr: session.pr });
      assert.equal(f.snapshot().revokes, 1);
      assert.equal(f.snapshot().pending.target, f.expected.head);
    }
  }
});

test('Stop or generation replacement during final local or synchronous custody check cannot publish', async () => {
  const replacement = { ...session, generation: '55555555-5555-4555-8555-555555555555' };
  for (const stage of ['local', 'custody']) {
    for (const reason of ['stop', 'replace']) {
      const f = publicationFixture('refreshed');
      const interrupt = () => reason === 'stop' ? f.controller.abort() : f.replace(replacement);
      f.ops.requireLocal = async () => {
        if (stage === 'local' && f.finalMetadataRead()) interrupt();
      };
      f.ops.requirePublicationCustody = () => {
        assert.equal(stage, 'custody');
        interrupt();
        return true;
      };
      await assert.rejects(f.callbacks.reconcile(f.ctx), {
        message: reason === 'stop' ? 'ACTIVE_REFRESH_ABORTED' : 'ACTIVE_GENERATION_CHANGED',
      });
      assert.equal(f.snapshot().writes, 0);
      assert.equal(f.snapshot().finishes, 0);
      assert.equal(f.snapshot().pending.target, next);
      await f.callbacks.revoke({ generation, pr: session.pr });
      assert.equal(f.snapshot().revokes, reason === 'stop' ? 1 : 0);
      if (reason === 'replace') assert.deepEqual(f.snapshot().record, replacement);
      assert.equal(f.snapshot().pending.target, next);
    }
  }
});

test('event publication requires an explicit synchronous custody result', async () => {
  for (const guard of [undefined, () => false, async () => true]) {
    const f = publicationFixture('refreshed');
    f.ops.requirePublicationCustody = guard;
    await assert.rejects(f.callbacks.reconcile(f.ctx), /^Error: ACTIVE_PUBLICATION_DENIED$/);
    assert.equal(f.snapshot().writes, 0);
    assert.equal(f.snapshot().finishes, 0);
    assert.equal(f.snapshot().pending.target, next);
  }
});


test('event admission refuses legacy or unproven persistent Metro before checkpoint or work', async () => {
  const { custodyId, ...legacy } = metro;
  for (const [candidate, guard] of [[legacy, () => assert.fail('legacy must not be inspected as supervised')],
    [metro, undefined], [metro, () => false], [metro, async () => true],
    [metro, () => { throw Error('ACTIVE_METRO_CUSTODY_LOST'); }]]) {
    const f = eventFixture();
    f.replace({ ...session, metro: candidate });
    f.ops.requireEventAdmission = guard;
    await assert.rejects(f.callbacks.reconcile(f.ctx), /ACTIVE_SUPERVISED_METRO_REQUIRED|ACTIVE_METRO_CUSTODY_LOST/);
    assert.deepEqual(f.events, []);
    assert.equal(f.snapshot().pending, null);
    assert.equal(f.snapshot().writes, 0);
    assert.equal(f.snapshot().finishes, 0);
  }
});

test('event terminal metadata after mutation revokes only generation and retains exact recovery evidence', async () => {
  for (const last of [null, pr(next, { state: 'closed' }), pr(next, { changed_files: 2 })]) {
    const f = eventFixture();
    let reads = 0;
    f.ops.read = async () => ++reads === 3 ? last : pr();
    f.ops.requirePublicationCustody = () => assert.fail('terminal mutation cannot publish');
    assert.equal(await f.callbacks.reconcile(f.ctx), 'revoked');
    assert.equal(f.events.includes('sync'), true);
    assert.equal(f.snapshot().record, null);
    assert.equal(f.snapshot().revokes, 1);
    assert.equal(f.snapshot().writes, 0);
    assert.equal(f.snapshot().finishes, 0);
    assert.equal(f.snapshot().pending.target, next);
    await f.callbacks.revoke({ generation, pr: session.pr });
    assert.equal(f.snapshot().revokes, 1);
    assert.equal(f.snapshot().pending.target, next);
  }
});

test('event pre-mutation terminal or retry clears only after fresh local custody proof', async () => {
  for (const kind of ['revoke', 'retry']) {
    for (const verified of [true, false]) {
      const f = eventFixture();
      let reads = 0, samples = 0;
      f.ops.read = async () => {
        reads++;
        return kind === 'revoke' ? null : pr(reads === 1 ? next : 'd'.repeat(40));
      };
      f.ops.requirePublicationCustody = candidate => {
        assert.deepEqual(candidate, session);
        samples++;
        return verified;
      };
      if (verified) {
        assert.equal(await f.callbacks.reconcile(f.ctx), kind === 'revoke' ? 'revoked' : 'retry');
        assert.equal(f.snapshot().pending, null);
        assert.equal(f.snapshot().finishes, 1);
      } else {
        await assert.rejects(f.callbacks.reconcile(f.ctx), /ACTIVE_PUBLICATION_DENIED/);
        assert.ok(f.snapshot().pending);
        assert.equal(f.snapshot().finishes, 0);
      }
      assert.equal(samples, 1);
      assert.equal(f.events.includes('sync'), false);
      assert.equal(f.snapshot().writes, 0);
    }
  }
});


test('event source movement during real prepare adapter retains checkpoint and denies retry', async () => {
  const f = eventFixture();
  let temporaryPath;
  f.ops.prepare = (active, target, event) => prepareEventSource(active, target, event, async (cwd, args) => {
    temporaryPath = cwd;
    if (args[0] === 'rev-parse') return 'd'.repeat(40) + '\n';
    return '';
  }, () => assert.fail('moved source must not reach tree verification'));
  try {
    await assert.rejects(f.callbacks.reconcile(f.ctx), /ACTIVE_REFRESH_RECOVERY_REQUIRED/);
    assert.equal(f.snapshot().pending.target, next);
    assert.equal(f.snapshot().finishes, 0);
    assert.equal(f.snapshot().writes, 0);
    assert.equal(f.events.includes('sync'), false);
    assert.ok(temporaryPath && existsSync(temporaryPath));
  } finally {
    // Fixture-only cleanup of the disposable temporary directory.
    if (temporaryPath) rmSync(temporaryPath, { recursive: true, force: true });
  }
});


class LifecycleSocket extends EventTarget {
  readyState = 0;
  open() { this.readyState = 1; this.dispatchEvent(new Event('open')); }
  close() { this.readyState = 3; this.dispatchEvent(new Event('close')); }
}
async function lifecycleTicket(overrides = {}) {
  const { publicKey, privateKey } = await webcrypto.subtle.generateKey('Ed25519', true, ['sign','verify']);
  const issuer = createManualIssuer({ privateKey, dispatch: {
    GITHUB_REPOSITORY: 'im-tnyx/TK-Money', GITHUB_REF: 'refs/heads/main',
    GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_RUN_ATTEMPT: '1',
    GITHUB_ACTOR: 'im-tnyx', TRIGGERING_ACTOR: 'im-tnyx',
    GITHUB_WORKFLOW_REF: 'im-tnyx/TK-Money/.github/workflows/expo-pr-preview.yml@refs/heads/main',
    GITHUB_SHA: head, PREVIEW_OPERATION: 'codespaces_live',
  } });
  const proposal = await issuer.reserve(0, {
    pr: session.pr, branch: session.branch, head, base, mergeBase: base,
    codespace: session.name, codespaceId: Number(session.id), ...overrides,
  }, { generation });
  // Synthetic reservation receipt only; actual relay reservation is
  // exercised separately in the hosted workerd integration.
  const admission = await proposal.release({ revision: 1, generation,
    state: 'reserved', highWater: proposal.claims.iat });
  return { admission, publicKey: base64url(new Uint8Array(await webcrypto.subtle.exportKey('raw', publicKey))) };
}
const bindingArgs = f => ({
  session, identity: eventIdentity, io: f.io, ops: f.ops,
  lock: async task => task(), signal: f.ctx.signal, relayOrigin: 'https://relay.invalid',
});

test('receiver binding admits only one exact supervised provisional session without pending recovery', async () => {
  const f = eventFixture();
  const binding = createEventReceiverBinding(session, eventIdentity, f.io, f.ops, async task => task());
  assert.deepEqual(binding.expected, { generation, pr: session.pr, branch: session.branch, head, base,
    mergeBase: base, codespace: session.name, codespaceId: Number(session.id) });
  assert.equal(await binding.admit(f.ctx.signal), true);
  await assert.rejects(binding.admit(f.ctx.signal), /ACTIVE_EVENT_INPUT_DENIED/);
  assert.equal(f.snapshot().pending, null);
  for (const reason of ['pending', 'replacement', 'custody']) {
    const fixture = eventFixture();
    const options = createEventReceiverBinding(session, eventIdentity, fixture.io, fixture.ops, async task => task());
    if (reason === 'pending') fixture.io.begin(session, session);
    if (reason === 'replacement') fixture.replace({ ...session, generation: '55555555-5555-4555-8555-555555555555' });
    if (reason === 'custody') fixture.ops.requireEventAdmission = () => false;
    await assert.rejects(options.admit(fixture.ctx.signal), /ACTIVE_INTERRUPTED_REFRESH|ACTIVE_GENERATION_CHANGED|ACTIVE_SUPERVISED_METRO_REQUIRED/);
    assert.deepEqual(fixture.events, []);
    assert.equal(fixture.snapshot().writes, 0);
    assert.equal(fixture.snapshot().revokes, 0);
  }
});

test('signed receiver composition uses local tuple and revokes only admitted generation on connection failure', async () => {
  for (const reason of ['wrong-ticket', 'socket-failure', 'replacement']) {
    const f = eventFixture();
    const credentials = await lifecycleTicket(reason === 'wrong-ticket' ? { codespaceId: 99 } : {});
    const replacement = { ...session, generation: '55555555-5555-4555-8555-555555555555' };
    let sockets = 0;
    await assert.rejects(openControllerEventLifecycle({ ...bindingArgs(f), ...credentials,
      expected: { ...session, codespaceId: 99 }, reconcile: () => assert.fail('override must be ignored'),
    }, () => {
      sockets++;
      if (reason === 'replacement') f.replace(replacement);
      throw Error('synthetic private transport error');
    }), /^Error: ACTIVE_EVENT_CONNECT_FAILED$/);
    assert.equal(sockets, reason === 'wrong-ticket' ? 0 : 1);
    assert.deepEqual(f.events, []);
    assert.equal(f.snapshot().revokes, reason === 'replacement' ? 0 : 1);
    assert.deepEqual(f.snapshot().record, reason === 'replacement' ? replacement : null);
    assert.equal(f.snapshot().pending, null);
  }
});

test('receiver activation requires exact provisional record and never opens work after replacement', async () => {
  const f = eventFixture();
  const socket = new LifecycleSocket(), credentials = await lifecycleTicket();
  const receiver = await openControllerEventLifecycle({ ...bindingArgs(f), ...credentials }, () => socket);
  const replacement = { ...session, generation: '55555555-5555-4555-8555-555555555555' };
  f.replace(replacement);
  socket.open();
  assert.deepEqual(await receiver.ready, { status: 'stopped', reason: 'controller-revoked' });
  assert.deepEqual(await receiver.done, { reason: 'controller-revoked', cleanup: 'complete' });
  assert.deepEqual(f.snapshot().record, replacement);
  assert.equal(f.snapshot().revokes, 0);
  assert.equal(f.snapshot().pending, null);
  assert.deepEqual(f.events, []);
});

test('connection admission cancellation or interrupted checkpoint opens no socket and performs no cleanup', async () => {
  const credentials = await lifecycleTicket();
  for (const reason of ['abort', 'pending', 'lost-custody']) {
    const f = eventFixture();
    if (reason === 'abort') f.controller.abort();
    if (reason === 'pending') f.io.begin(session, session);
    if (reason === 'lost-custody') f.ops.requireEventAdmission = () => { throw Error('ACTIVE_METRO_CUSTODY_LOST'); };
    await assert.rejects(openControllerEventLifecycle({ ...bindingArgs(f), ...credentials },
      () => assert.fail('no socket before admission')), /ACTIVE_REFRESH_ABORTED|ACTIVE_INTERRUPTED_REFRESH|ACTIVE_METRO_CUSTODY_LOST/);
    assert.equal(f.snapshot().revokes, 0);
    assert.deepEqual(f.snapshot().record, session);
    assert.equal(Boolean(f.snapshot().pending), reason === 'pending');
    assert.deepEqual(f.events, []);
  }
});


test('receiver binding rejects non-v4 and wrong-variant local generations before admission', () => {
  const f = eventFixture();
  for (const invalid of [
    '11111111-1111-1111-1111-111111111111',
    '11111111-1111-4111-1111-111111111111',
    '11111111-1111-5111-8111-111111111111',
  ]) {
    assert.throws(() => createEventReceiverBinding({ ...session, generation: invalid },
      eventIdentity, f.io, f.ops, () => assert.fail('must not acquire lock')),
    /^Error: ACTIVE_EVENT_INPUT_DENIED$/);
  }
  assert.equal(f.snapshot().pending, null);
  assert.deepEqual(f.events, []);
  assert.equal(f.snapshot().writes, 0);
  assert.equal(f.snapshot().revokes, 0);
});

test('real receiver entrypoint denies activation before inspecting input while runtime trust is unverified', async () => {
  const unreadable = new Proxy({}, {
    get() { assert.fail('unreviewed runtime opener must not inspect arguments'); },
    ownKeys() { assert.fail('unreviewed runtime opener must not inspect arguments'); },
  });
  await assert.rejects(openActiveEventLifecycle(), /^Error: ACTIVE_RUNTIME_TRUST_UNVERIFIED$/);
  await assert.rejects(openActiveEventLifecycle(unreadable), /^Error: ACTIVE_RUNTIME_TRUST_UNVERIFIED$/);
  await assert.rejects(openActiveEventLifecycle({
    approved: true, isolated: true, trustVerified: true,
    read: () => assert.fail('must not read metadata'),
  }), /^Error: ACTIVE_RUNTIME_TRUST_UNVERIFIED$/);
});

test('scoped read-only metadata credential interface rejects broad tokens and handles expiry safely', async () => {
  const scoped = 'ghs_' + 'r'.repeat(36);
  const pat = 'github_pat_' + 'p'.repeat(30);
  assert.equal(requireScopedMetadataToken(scoped), scoped);
  assert.equal(requireScopedMetadataToken(pat), pat);
  for (const rejected of [undefined, '', 'ghu_' + 'a'.repeat(36), 'gho_' + 'a'.repeat(36),
    'ghp_' + 'a'.repeat(36), scoped + ' extra']) {
    assert.throws(() => requireScopedMetadataToken(rejected), /ACTIVE_LOCAL_AUTH_REQUIRED/);
    assert.throws(() => createScopedMetadataReader(rejected), /ACTIVE_LOCAL_AUTH_REQUIRED/);
  }
  const envBefore = { CODESPACES_TOKEN: 'secret-cs', EXPO_TOKEN: 'secret-expo', GITHUB_TOKEN: 'ghu_' + 'x'.repeat(36) };
  Object.assign(process.env, envBefore);
  try {
    const expired = createScopedMetadataReader(scoped, async (url, opts) => {
      assert.equal(url, publicApiUrl('pulls/26'));
      assert.equal(opts.headers.authorization, 'Bearer ' + scoped);
      return new Response('{}', { status: 401 });
    });
    assert.equal(process.env.CODESPACES_TOKEN, undefined);
    assert.equal(process.env.EXPO_TOKEN, undefined);
    assert.equal(process.env.GITHUB_TOKEN, undefined);
    await assert.rejects(expired('pulls/26'), error =>
      error.message === 'ACTIVE_LOCAL_AUTH_EXPIRED' && !String(error).includes(scoped));
    await assert.rejects(createScopedMetadataReader(pat, async () => new Response('{}', { status: 403 }))('pulls/26'),
      /ACTIVE_LOCAL_AUTH_DENIED/);
  } finally {
    delete process.env.CODESPACES_TOKEN;
    delete process.env.EXPO_TOKEN;
    delete process.env.GITHUB_TOKEN;
  }
});

test('detached event payload validation, runtime boundary gate and controller settlement',
  { skip: process.platform !== 'linux' }, async (t) => {
    const ticket = await lifecycleTicket();
    const metadataToken = 'ghs_' + 'm'.repeat(36);
    const validObj = {
      admission: ticket.admission,
      relayOrigin: 'https://relay.invalid',
      publicKey: ticket.publicKey,
      metadataToken,
      expected: {
        generation, pr: session.pr, branch: session.branch, head, base, mergeBase: base,
        codespace: session.name, codespaceId: Number(session.id), platform: session.platform,
      },
    };
    const dir = mkdtempSync(join(tmpdir(), 'tk-event-ctrl-'));
    const project = join(dir, 'project');
    mkdirSync(project, { recursive: true });
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const parsed = await parseEventActivationPayload(JSON.stringify(validObj), session.name, session.id);
    assert.equal(parsed.metadataToken, metadataToken);
    await assert.rejects(parseEventActivationPayload(JSON.stringify({
      ...validObj, metadataToken: 'ghu_' + 'b'.repeat(36),
    }), session.name, session.id), /ACTIVE_LOCAL_AUTH_REQUIRED/);
    await assert.rejects(parseEventActivationPayload(JSON.stringify({
      ...validObj, relayOrigin: 'http://127.0.0.1:8787',
    }), session.name, session.id), /ACTIVE_EVENT_INPUT_DENIED/);
    await assert.rejects(parseEventActivationPayload(JSON.stringify({
      ...validObj, expected: { ...validObj.expected, codespaceId: 999 },
    }), session.name, session.id), /ACTIVE_EVENT_INPUT_DENIED/);

    // Without verified rebuilt boundary, activate-event and runEventDaemon fail closed.
    await assert.rejects(activateEventSession(session.name, session.id, JSON.stringify(validObj), {
      spawnDaemon: () => assert.fail('must not spawn without boundary'),
    }), /ACTIVE_RUNTIME_TRUST_UNVERIFIED/);
    await assert.rejects(runEventDaemon(session.name, session.id, JSON.stringify(validObj), {
      openLifecycle: () => assert.fail('must not open without boundary'),
    }), /ACTIVE_RUNTIME_TRUST_UNVERIFIED/);

    // Real detached child lifecycle + prior controller settlement.
    const sleeper = spawn(process.execPath, ['-e', 'process.on("SIGTERM", ()=>process.exit(0)); setInterval(()=>{},1000);'], {
      detached: true, stdio: 'ignore',
    });
    const closed = once(sleeper, 'exit');
    const stat = readFileSync('/proc/' + sleeper.pid + '/stat', 'utf8');
    const ticks = stat.slice(stat.lastIndexOf(')') + 1).trim().split(/\s+/)[19];
    const currentBoot = readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim() + ':' +
      readFileSync('/proc/1/stat', 'utf8').slice(readFileSync('/proc/1/stat', 'utf8').lastIndexOf(')') + 1).trim().split(/\s+/)[19];
    // Wrong boot must never signal.
    assert.equal(await settlePriorEventController({
      workerPid: sleeper.pid, workerTicks: ticks, boot: '00000000-0000-0000-0000-000000000000:1',
    }, { boot: () => currentBoot, signalProcess: () => assert.fail('wrong boot') }), false);
    // Matching boot/PID/ticks/group/session cleanly terminates and settles.
    assert.equal(await settlePriorEventController({
      workerPid: sleeper.pid, workerTicks: ticks, boot: currentBoot,
    }, { boot: () => currentBoot }), true);
    await closed;
  });

test('closed event lifecycle handles missed activation commit, duplicate/unrelated PRs, merge/close and disconnect', async () => {
  const f = eventFixture();
  const socket = new LifecycleSocket();
  const credentials = await lifecycleTicket();
  // Missed commit occurred before WS open: metadata returns newer commit `next`.
  let remote = { ...pr(), head: { ...pr().head, sha: next } };
  f.ops.read = async () => remote;
  f.ops.select = async captured => ({ number: session.pr, head: captured.head.sha, base, mergeBase: base });
  const receiver = await openTrustedEventLifecycle(
    createEventReceiverBinding(session, eventIdentity, f.io, f.ops, async task => task()),
    { ...credentials, relayOrigin: 'https://relay.invalid', signal: f.ctx.signal },
    () => socket,
  );
  socket.open();
  assert.deepEqual(await receiver.ready, { status: 'ready' });
  assert.equal(f.snapshot().record.head, next);
  assert.deepEqual(f.events.filter(e => e === 'sync'), ['sync']);

  // Duplicate SHA on the receiver socket must not trigger extra sync work.
  socket.dispatchEvent(new MessageEvent('message', {
    data: JSON.stringify({ v: 1, kind: 'refresh', generation, pr: session.pr, head }),
  }));
  assert.deepEqual(f.events.filter(e => e === 'sync'), ['sync']);

  // Signed close/merge terminal revocation clears local session.
  socket.dispatchEvent(new MessageEvent('message', {
    data: JSON.stringify({ v: 1, kind: 'revoke', generation, pr: session.pr, reason: 'closed' }),
  }));
  assert.deepEqual(await receiver.done, { reason: 'closed', cleanup: 'complete' });
  assert.equal(f.snapshot().record, null);
  assert.equal(f.snapshot().revokes, 1);

  // Wrong-PR frame on the socket fails closed (protocol-error) and revokes cleanly.
  const fWrong = eventFixture();
  const sockWrong = new LifecycleSocket();
  const rWrong = await openTrustedEventLifecycle(
    createEventReceiverBinding(session, eventIdentity, fWrong.io, fWrong.ops, async task => task()),
    { ...credentials, relayOrigin: 'https://relay.invalid', signal: fWrong.ctx.signal },
    () => sockWrong,
  );
  sockWrong.open();
  assert.deepEqual(await rWrong.ready, { status: 'ready' });
  sockWrong.dispatchEvent(new MessageEvent('message', {
    data: JSON.stringify({ v: 1, kind: 'refresh', generation, pr: 999, head: 'd'.repeat(40) }),
  }));
  assert.deepEqual(await rWrong.done, { reason: 'protocol-error', cleanup: 'complete' });
  assert.equal(fWrong.snapshot().record, null);

  // Socket disconnect also revokes cleanly with zero reconnect attempts.
  const f2 = eventFixture();
  const sock2 = new LifecycleSocket();
  let sockCount = 0;
  const r2 = await openTrustedEventLifecycle(
    createEventReceiverBinding(session, eventIdentity, f2.io, f2.ops, async task => task()),
    { ...credentials, relayOrigin: 'https://relay.invalid', signal: f2.ctx.signal },
    () => { sockCount++; return sock2; },
  );
  sock2.open();
  assert.deepEqual(await r2.ready, { status: 'ready' });
  sock2.close();
  assert.deepEqual(await r2.done, { reason: 'disconnected', cleanup: 'complete' });
  assert.equal(sockCount, 1);
  assert.equal(f2.snapshot().record, null);
});

test('runner event activation enforces scoped metadata token, frames stdio securely and fences relay on SSH failure', async () => {
  const { publicKey, privateKey } = await webcrypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
  const pub = base64url(new Uint8Array(await webcrypto.subtle.exportKey('raw', publicKey)));
  const pkcs8 = await webcrypto.subtle.exportKey('pkcs8', privateKey);
  const pem = '-----BEGIN PRIVATE KEY-----\n' +
    Buffer.from(pkcs8).toString('base64').match(/.{1,64}/g).join('\n') +
    '\n-----END PRIVATE KEY-----\n';
  const env = {
    GITHUB_REPOSITORY: 'im-tnyx/TK-Money', GITHUB_REF: 'refs/heads/main',
    GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_RUN_ATTEMPT: '1',
    GITHUB_ACTOR: 'im-tnyx', TRIGGERING_ACTOR: 'im-tnyx',
    GITHUB_WORKFLOW_REF: 'im-tnyx/TK-Money/.github/workflows/expo-pr-preview.yml@refs/heads/main',
    GITHUB_SHA: head, PREVIEW_OPERATION: 'codespaces_live',
    GH_TOKEN: 'cs_runner_only', RELAY_ORIGIN: 'https://relay.invalid',
    ADMISSION_PUBLIC_KEY: pub, RELAY_ADMISSION_PRIVATE_KEY: pem,
    PREVIEW_METADATA_TOKEN: 'ghs_' + 't'.repeat(36),
    CODESPACE_NAME: session.name, CODESPACE_ID: session.id,
    PR_NUMBER: String(session.pr), TARGET_SHA: head, PR_BASE_SHA: base,
    MERGE_BASE: base, TARGET_PLATFORM: 'all',
  };
  const capturedPr = { number: session.pr, state: 'open', head: { sha: head, ref: session.branch }, base: { sha: base } };
  await assert.rejects(activatePreviewEvent({
    env: { ...env, PREVIEW_METADATA_TOKEN: 'ghu_' + 'b'.repeat(36) }, program: 'console.log(1);', capturedPr,
  }), /ACTIVE_LOCAL_AUTH_REQUIRED/);

  let controlCalls = 0, framedCaptured;
  const requests = [];
  const res = await activatePreviewEvent({
    env,
    program: '/* packed-program */',
    capturedPr,
    verifyCodespace: () => ({}),
    request: async (_url, opts) => {
      requests.push(opts.headers.authorization);
      controlCalls++;
      if (controlCalls === 1) return new Response(JSON.stringify({ revision: 0, state: 'idle' }), { status: 200 });
      const ctl = JSON.parse(Buffer.from(opts.headers.authorization.split('.')[1], 'base64url').toString('utf8'));
      return new Response(JSON.stringify({
        revision: 1, highWater: ctl.admission.iat, generation: ctl.admission.generation, state: 'reserved',
      }), { status: 200 });
    },
    runSsh: (_name, _id, framed) => {
      framedCaptured = framed;
      const text = framed.toString('utf8');
      const nl = text.indexOf('\n');
      const [plen, slen] = text.slice(0, nl).split(' ').map(Number);
      const body = text.slice(nl + 1);
      const sec = JSON.parse(body.slice(plen, plen + slen));
      return `ACTIVE_EVENT_ACTIVATED: generation=${sec.expected.generation} pr=${session.pr}\n`;
    },
  });
  assert.equal(res.pr, session.pr);
  assert.equal(requests.length, 2);
  assert.ok(framedCaptured.toString('utf8').includes('/* packed-program */'));

  // Failed SSH must invoke bounded relay stop fence to clear unused reservation.
  let stopFenced = false;
  let calls = 0;
  await assert.rejects(activatePreviewEvent({
    env, program: '/* packed-program */', capturedPr, verifyCodespace: () => ({}),
    request: async (_url, opts) => {
      calls++;
      if (calls === 1) return new Response(JSON.stringify({ revision: 0, state: 'idle' }), { status: 200 });
      if (calls === 2) {
        const ctl = JSON.parse(Buffer.from(opts.headers.authorization.split('.')[1], 'base64url').toString('utf8'));
        return new Response(JSON.stringify({
          revision: 1, highWater: ctl.admission.iat, generation: ctl.admission.generation, state: 'reserved',
        }), { status: 200 });
      }
      if (calls === 3) return new Response(JSON.stringify({ revision: 1, state: 'reserved' }), { status: 200 });
      stopFenced = true;
      return new Response(JSON.stringify({ revision: 2, state: 'idle' }), { status: 200 });
    },
    runSsh: () => { throw Error('ssh failed'); },
  }), /ssh failed/);
  assert.equal(stopFenced, true);

  // Default verifyCodespace and runSsh wrappers must isolate gh child env to strict allowlist.
  const fullEnv = {
    ...env,
    PATH: '/usr/bin:/bin', HOME: '/home/runner', LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8',
    TMPDIR: '/tmp', RUNNER_TEMP: '/tmp/runner',
    PR_READ_TOKEN: 'SENTINEL_PR_READ_TOKEN',
    EXPO_TOKEN: 'SENTINEL_EXPO_TOKEN',
    HTTP_PROXY: 'http://proxy.invalid:8080',
    HTTPS_PROXY: 'https://proxy.invalid:8443',
    ALL_PROXY: 'socks5://proxy.invalid:1080',
    NODE_OPTIONS: '--require=/tmp/evil.cjs',
    GITHUB_TOKEN: 'SENTINEL_GITHUB_TOKEN',
  };
  assert.deepEqual(ghChildEnv(fullEnv), {
    GH_TOKEN: 'cs_runner_only', PATH: '/usr/bin:/bin', HOME: '/home/runner',
    LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8', TMPDIR: '/tmp', RUNNER_TEMP: '/tmp/runner',
  });
  const observedChildEnvs = [];
  let ghCall = 0;
  await activatePreviewEvent({
    env: fullEnv,
    program: '/* packed-program */',
    capturedPr,
    request: async (_url, opts) => {
      ghCall++;
      if (ghCall === 1) return new Response(JSON.stringify({ revision: 0, state: 'idle' }), { status: 200 });
      const ctl = JSON.parse(Buffer.from(opts.headers.authorization.split('.')[1], 'base64url').toString('utf8'));
      return new Response(JSON.stringify({
        revision: 1, highWater: ctl.admission.iat, generation: ctl.admission.generation, state: 'reserved',
      }), { status: 200 });
    },
    runGh: (bin, args, opts) => {
      assert.equal(bin, 'gh');
      observedChildEnvs.push({ sub: args[0], env: opts.env });
      if (args[0] === 'api') {
        return JSON.stringify({
          name: session.name, id: Number(session.id), display_name: 'TK Money PR Preview Only',
          repository: { full_name: 'im-tnyx/TK-Money' }, owner: { login: 'im-tnyx' }, state: 'Available',
        });
      }
      const text = opts.input.toString('utf8');
      const nl = text.indexOf('\n');
      const [plen, slen] = text.slice(0, nl).split(' ').map(Number);
      const sec = JSON.parse(text.slice(nl + 1).slice(plen, plen + slen));
      return `ACTIVE_EVENT_ACTIVATED: generation=${sec.expected.generation} pr=${session.pr}\n`;
    },
  });
  assert.deepEqual(observedChildEnvs.map(c => c.sub), ['api', 'api', 'codespace', 'api']);
  for (const { env: childEnv } of observedChildEnvs) {
    assert.deepEqual(childEnv, ghChildEnv(fullEnv));
    for (const forbidden of [
      'RELAY_ADMISSION_PRIVATE_KEY', 'PREVIEW_METADATA_TOKEN', 'PR_READ_TOKEN',
      'EXPO_TOKEN', 'ADMISSION_PUBLIC_KEY', 'HTTP_PROXY', 'HTTPS_PROXY',
      'ALL_PROXY', 'NODE_OPTIONS', 'GITHUB_TOKEN',
    ]) assert.equal(Object.hasOwn(childEnv, forbidden), false);
  }
});

test('real SSH_DEMUX to activate-event to detached daemon-event verifies FD isolation, lock interruption and disarm',
  { skip: process.platform !== 'linux', timeout: 120000 }, async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'tk-real-detached-'));
    const project = join(dir, 'project');
    const home = join(dir, 'home');
    const state = join(home, '.cache', 'tk-money-expo-preview');
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    mkdirSync(join(project, 'config'), { recursive: true });
    mkdirSync(join(project, 'src'), { recursive: true });
    mkdirSync(join(project, 'node_modules'), { recursive: true });
    mkdirSync(state, { recursive: true, mode: 0o700 });
    chmodSync(home, 0o700);
    const git = (...args) => execFileSync('git', args, { cwd: project, encoding: 'utf8' }).trim();
    git('init', '--template=', '-b', 'main');
    git('remote', 'add', 'origin', 'https://github.com/im-tnyx/TK-Money.git');
    git('config', 'user.email', 'fixture@example.invalid');
    git('config', 'user.name', 'Fixture');
    writeFileSync(join(project, 'config/expo-project.json'), JSON.stringify({ owner: 'tnyx-23', slug: 'tanik' }));
    writeFileSync(join(project, 'package-lock.json'), '{"lockfileVersion":3}\n');
    writeFileSync(join(project, 'node_modules/.package-lock.json'), '{"lockfileVersion":3}\n');
    writeFileSync(join(project, 'src/index.ts'), 'export const x = 1;\n');
    git('add', '.');
    git('commit', '-m', 'base');
    const baseSha = git('rev-parse', 'HEAD');
    writeFileSync(join(project, 'src/index.ts'), 'export const x = 2;\n');
    git('add', '.');
    git('commit', '-m', 'pr head');
    const headSha = git('rev-parse', 'HEAD');
    git('switch', '--detach', headSha);
    const depStamp = createHash('sha256')
      .update(execFileSync('git', ['show', `${headSha}:package-lock.json`], { cwd: project })).digest('hex');
    writeFileSync(join(state, 'preview-dependency-manifests.sha256'), depStamp + '\n', { mode: 0o600 });
    const custodyId = '77777777-7777-4777-8777-777777777777';
    const metroBoot = readFileSync('/proc/sys/kernel/random/boot_id', 'utf8').trim();
    const metroStat = readFileSync('/proc/' + process.pid + '/stat', 'utf8');
    const metroTicks = metroStat.slice(metroStat.lastIndexOf(')') + 1).trim().split(/\s+/)[19];
    writeFileSync(join(state, 'metro.json'), JSON.stringify({
      pid: 999997, startTicks: metroTicks, bootId: metroBoot, port: 8084, custodyId,
    }), { mode: 0o600 });
    writeFileSync(join(state, 'metro-custody.jsonl'),
      JSON.stringify({ version: 1, id: custodyId, bootId: metroBoot, initTicks: '10', port: 8084 }) + '\n' +
      JSON.stringify({ version: 1, kind: 'launch', id: custodyId, supervisorPid: 999998, supervisorTicks: '10', pid: 999997, startTicks: metroTicks }) + '\n' +
      JSON.stringify({ version: 1, kind: 'settled', id: custodyId, supervisorPid: 999998, supervisorTicks: '10', pid: 999997, startTicks: metroTicks, adopted: false, status: 0 }) + '\n',
      { mode: 0o600 });

    let holdNextPull = false, heldPullEntered, releaseHeldPull;
    const apiServer = createServer(async (req, res) => {
      if (req.url === '/repos/im-tnyx/TK-Money/pulls/22') {
        if (holdNextPull) {
          holdNextPull = false;
          heldPullEntered();
          await new Promise(resolve => { releaseHeldPull = resolve; });
        }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({
          number: 22, state: 'open', changed_files: 1,
          user: { id: 271889561, login: 'im-tnyx' },
          head: { ref: 'feat/detached', sha: headSha, repo: { id: 1475367706, full_name: 'im-tnyx/TK-Money' } },
          base: { ref: 'main', sha: baseSha, repo: { id: 1475367706, full_name: 'im-tnyx/TK-Money' } },
        }));
        return;
      }
      res.writeHead(404); res.end();
    });
    const sockets = [];
    const wsServer = createServer();
    wsServer.on('upgrade', (req, sock) => {
      if (req.url !== '/connect') { sock.destroy(); return; }
      const accept = createHash('sha1')
        .update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
        .digest('base64');
      sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
      sock.on('data', buf => { if (buf.length >= 2 && (buf[0] & 0x0f) === 0x08) sock.end(Buffer.from([0x88, 0x02, 0x03, 0xe8])); });
      sockets.push(sock);
    });
    await new Promise(ok => apiServer.listen(0, '127.0.0.1', ok));
    await new Promise(ok => wsServer.listen(0, '127.0.0.1', ok));
    const apiPort = apiServer.address().port;
    const wsPort = wsServer.address().port;
    t.after(() => {
      if (releaseHeldPull) releaseHeldPull();
      for (const s of sockets) s.destroy();
      wsServer.close();
      apiServer.close();
    });

    const { publicKey, privateKey } = await webcrypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
    const pub = base64url(new Uint8Array(await webcrypto.subtle.exportKey('raw', publicKey)));
    const issuer = createManualIssuer({ privateKey, dispatch: {
      GITHUB_REPOSITORY: 'im-tnyx/TK-Money', GITHUB_REF: 'refs/heads/main',
      GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_RUN_ATTEMPT: '1',
      GITHUB_ACTOR: 'im-tnyx', TRIGGERING_ACTOR: 'im-tnyx',
      GITHUB_WORKFLOW_REF: 'im-tnyx/TK-Money/.github/workflows/expo-pr-preview.yml@refs/heads/main',
      GITHUB_SHA: headSha, PREVIEW_OPERATION: 'codespaces_live',
    } });
    const rootUrl = new URL('../../', import.meta.url);
    // Synthetic workspace, loopback HTTP/WS and boundary harness only inside this test's packed bundle.
    const fixtureCode = path => readFileSync(new URL(path, rootUrl), 'utf8')
      .replaceAll('/var/lib/tk-money-preview/checkout', project)
      .replaceAll('studious-system-q7wgpqqg9rwp3rqp', 'fixture-preview')
      .replaceAll('54599444', '42')
      .replaceAll('https://api.github.com/repos/', `http://127.0.0.1:${apiPort}/repos/`)
      .replace("const allowedProto = originUrl.protocol === 'https:' || (allowLoopback && loopback && originUrl.protocol === 'http:');",
        "const allowedProto = originUrl.protocol === 'https:' || originUrl.protocol === 'http:';")
      .replace("if (!allowedProto || (!allowLoopback && loopback)", "if (!allowedProto || false")
      .replace("url.protocol !== 'https:' || url.origin !== origin",
        "!['https:', 'http:'].includes(url.protocol) || url.origin !== origin")
      .replace("url.protocol = 'wss:';", "url.protocol = url.protocol === 'http:' ? 'ws:' : 'wss:';")
      .replace('try { requireRuntimeBoundary(); }', 'try { /* synthetic boundary fixture */ }')
      .replace('return requireSupervisedPreviewListenerNow(snapshot.record);',
        `return { pid: 999997, startTicks: ${JSON.stringify(metroTicks)}, bootId: ${JSON.stringify(metroBoot)}, port: 8084, custodyId: ${JSON.stringify(custodyId)} };`)
      .replace('function requireEventMetroFence(candidate) {',
        'function requireEventMetroFence(candidate) {\n  return true;')
      .replace('if (event) await requirePreviewListener(session.metro, event.checkpoint);\n  else await requirePreviewListener(session.metro);', '');
    const program = buildActivePreviewProgram(fixtureCode);
    const sentinelMetaToken = 'ghs_SentinelMeta' + 'q'.repeat(24);
    const launchCycle = async gen => {
      const proposal = await issuer.reserve(0, {
        pr: 22, branch: 'feat/detached', head: headSha, base: baseSha, mergeBase: baseSha,
        codespace: 'fixture-preview', codespaceId: 42,
      }, { generation: gen });
      const admission = await proposal.release({
        revision: 1, generation: gen, state: 'reserved', highWater: proposal.claims.iat,
      });
      const payload = JSON.stringify({
        admission,
        relayOrigin: `http://127.0.0.1:${wsPort}`,
        publicKey: pub,
        metadataToken: sentinelMetaToken,
        expected: {
          generation: gen, pr: 22, branch: 'feat/detached',
          head: headSha, base: baseSha, mergeBase: baseSha,
          codespace: 'fixture-preview', codespaceId: 42, platform: 'all',
        },
      });
      const framed = buildFramedActivationInput(program, payload);
      const res = await new Promise((resolve, reject) => {
        const child = spawn('/usr/bin/python3', ['-I', '-S', '-c', SSH_DEMUX, 'fixture-preview', '42'], {
          env: { PATH: process.env.PATH, HOME: home, LANG: 'C.UTF-8', TMPDIR: tmpdir() },
          stdio: ['pipe', 'pipe', 'pipe'],
        });
        let stdout = '', stderr = '', activated = false, settled = false;
        const activation = `ACTIVE_EVENT_ACTIVATED: generation=${gen} pr=22`;
        const fail = reason => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          child.kill('SIGKILL');
          reject(Error(reason));
        };
        // The daemon allows 45 seconds to establish receiver readiness. Wait for
        // its explicit activation result, then separately bound SSH child exit.
        let timer = setTimeout(() => fail('SSH_DEMUX readiness timeout'), 50000);
        child.stdout.on('data', d => {
          stdout += d.toString('utf8');
          if (!activated && stdout.includes(activation)) {
            activated = true;
            clearTimeout(timer);
            timer = setTimeout(() => fail('SSH_DEMUX exit timeout'), 5000);
          }
        });
        child.stderr.on('data', d => { stderr += d.toString('utf8'); });
        child.once('error', e => { if (!settled) { settled = true; clearTimeout(timer); reject(e); } });
        child.once('close', status => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve({ status, stdout, stderr });
        });
        child.stdin.end(framed);
      });
      assert.equal(res.status, 0, res.stderr.slice(-800));
      assert.match(res.stdout, new RegExp(`ACTIVE_EVENT_ACTIVATED: generation=${gen} pr=22`));
      assert.equal(res.stdout.includes(sentinelMetaToken), false);
      assert.equal(res.stderr.includes(sentinelMetaToken), false);
      assert.equal(res.stdout.includes(admission), false);
    };

    const gen1 = '11111111-1111-4111-8111-111111111111';
    await launchCycle(gen1);
    const session1 = JSON.parse(readFileSync(join(state, 'active-preview.json'), 'utf8'));
    assert.equal(session1.generation, gen1);
    assert.ok(Number.isSafeInteger(session1.workerPid) && session1.workerPid > 1);
    assert.match(session1.workerTicks, /^[0-9]+$/);
    const procEnv = readFileSync(`/proc/${session1.workerPid}/environ`, 'utf8');
    const procCmd = readFileSync(`/proc/${session1.workerPid}/cmdline`, 'utf8');
    assert.equal(procEnv.includes(sentinelMetaToken), false);
    assert.equal(procEnv.includes('SENTINEL'), false);
    assert.equal(procCmd.includes(sentinelMetaToken), false);
    // Secret FD 3 and readiness FD 4 must be closed (fd 3 may only be reused as the live WebSocket socket).
    const fsMod = await import('node:fs');
    const fds = fsMod.readdirSync(`/proc/${session1.workerPid}/fd`);
    assert.equal(fds.includes('4'), false);
    if (fds.includes('3')) {
      assert.match(fsMod.readlinkSync(`/proc/${session1.workerPid}/fd/3`), /^socket:\[/);
    }

    // Trigger in-flight commit refresh that holds eventLifecycleLock during HTTP metadata GET.
    const heldPromise = new Promise(resolve => { heldPullEntered = resolve; });
    holdNextPull = true;
    const hint = Buffer.from(JSON.stringify({ v: 1, kind: 'refresh', generation: gen1, pr: 22, head: 'd'.repeat(40) }), 'utf8');
    const hdr = hint.length < 126
      ? Buffer.from([0x81, hint.length])
      : Buffer.from([0x81, 126, (hint.length >> 8) & 0xff, hint.length & 0xff]);
    sockets[0].write(Buffer.concat([hdr, hint]));
    await heldPromise;
    assert.equal(existsSync(join(state, 'active-refresh-pending.json')), true);
    assert.equal(readFileSync(join(state, 'startup.lock'), 'utf8'), String(session1.workerPid));
    const flockCheck = spawnSync('/usr/bin/flock', ['-n', '-E', '75', join(state, 'startup.flock'), '/bin/true']);
    assert.equal(flockCheck.status, 75, 'daemon must hold startup.flock during in-flight reconciliation');

    // Attempt concurrent disarm while daemon holds startup.flock, then interrupt daemon with SIGTERM.
    const runDisarm = () => new Promise((resolve, reject) => {
      const child = spawn(process.execPath, ['--input-type=module', '-', 'disarm', 'fixture-preview', '42'], {
        env: { PATH: process.env.PATH, HOME: home, LANG: 'C.UTF-8', TMPDIR: tmpdir() },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      let stdout = '', stderr = '';
      const timer = setTimeout(() => { child.kill('SIGKILL'); reject(Error('disarm timeout')); }, 15000);
      child.stdout.on('data', d => { stdout += d.toString('utf8'); });
      child.stderr.on('data', d => { stderr += d.toString('utf8'); });
      child.once('error', e => { clearTimeout(timer); reject(e); });
      child.once('close', status => { clearTimeout(timer); resolve({ status, stdout, stderr }); });
      child.stdin.end(program);
    });
    const inFlightDisarm = runDisarm();
    await new Promise(r => setTimeout(r, 150));
    process.kill(session1.workerPid, 'SIGTERM');
    releaseHeldPull();
    const interruptedDisarm = await inFlightDisarm;
    assert.equal(interruptedDisarm.status, 1);
    assert.match(interruptedDisarm.stderr, /ACTIVE_RECOVERY_REQUIRES_NEW_BOOT/);
    for (let i = 0; i < 60 && existsSync(`/proc/${session1.workerPid}`); i++) await new Promise(r => setTimeout(r, 50));
    assert.equal(existsSync(`/proc/${session1.workerPid}`), false);
    assert.equal(existsSync(join(state, 'active-preview.json')), false);
    assert.equal(existsSync(join(state, 'active-refresh-pending.json')), true);

    // Same-boot disarm refuses clearing interrupted recovery; simulated new-boot recovers cleanly.
    const pendingPath = join(state, 'active-refresh-pending.json');
    assert.throws(() => recoverInterruptedRefresh(pendingPath, 'fixture-preview', '42', project),
      /ACTIVE_RECOVERY_REQUIRES_NEW_BOOT/);
    assert.equal(recoverInterruptedRefresh(pendingPath, 'fixture-preview', '42', project,
      '99999999-9999-4999-8999-999999999999:1'), true);
    assert.equal(existsSync(pendingPath), false);

    // Second launch + generation-scoped disarm terminates detached workerPid cleanly.
    const gen2 = '22222222-2222-4222-8222-222222222222';
    await launchCycle(gen2);
    const session2 = JSON.parse(readFileSync(join(state, 'active-preview.json'), 'utf8'));
    assert.equal(session2.generation, gen2);
    const disarm = await runDisarm();
    assert.equal(disarm.status, 0, disarm.stderr);
    assert.match(disarm.stdout, /ACTIVE_SESSION_DISARMED/);
    assert.equal(existsSync(`/proc/${session2.workerPid}`), false);
    assert.equal(existsSync(join(state, 'active-preview.json')), false);
  });

test('No-Wake state gate, remote shell SSH_DEMUX quoting, and controller pidfd reuse protection',
  { skip: process.platform !== 'linux' }, async (t) => {
    const { publicKey, privateKey } = await webcrypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
    const pub = base64url(new Uint8Array(await webcrypto.subtle.exportKey('raw', publicKey)));
    const pkcs8 = await webcrypto.subtle.exportKey('pkcs8', privateKey);
    const pem = '-----BEGIN PRIVATE KEY-----\n' +
      Buffer.from(pkcs8).toString('base64').match(/.{1,64}/g).join('\n') +
      '\n-----END PRIVATE KEY-----\n';
    const baseMeta = {
      name: session.name, id: Number(session.id), display_name: 'TK Money PR Preview Only',
      repository: { full_name: 'im-tnyx/TK-Money' }, owner: { login: 'im-tnyx' },
    };
    assert.doesNotThrow(() => requireAvailableCodespace({ ...baseMeta, state: 'Available' }, session.name, session.id));
    for (const badState of ['Shutdown', 'ShuttingDown', 'Starting', '', null, undefined, 123]) {
      assert.throws(() => requireAvailableCodespace({ ...baseMeta, state: badState }, session.name, session.id),
        /ACTIVE_CODESPACE_NOT_AVAILABLE/);
    }
    const env = {
      GITHUB_REPOSITORY: 'im-tnyx/TK-Money', GITHUB_REF: 'refs/heads/main',
      GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_RUN_ATTEMPT: '1',
      GITHUB_ACTOR: 'im-tnyx', TRIGGERING_ACTOR: 'im-tnyx',
      GITHUB_WORKFLOW_REF: 'im-tnyx/TK-Money/.github/workflows/expo-pr-preview.yml@refs/heads/main',
      GITHUB_SHA: head, PREVIEW_OPERATION: 'codespaces_live',
      GH_TOKEN: 'cs_runner_only', RELAY_ORIGIN: 'https://relay.invalid',
      ADMISSION_PUBLIC_KEY: pub, RELAY_ADMISSION_PRIVATE_KEY: pem,
      PREVIEW_METADATA_TOKEN: 'ghs_' + 't'.repeat(36),
      CODESPACE_NAME: session.name, CODESPACE_ID: session.id,
      PR_NUMBER: String(session.pr), TARGET_SHA: head, PR_BASE_SHA: base,
      MERGE_BASE: base, TARGET_PLATFORM: 'all',
    };
    const capturedPr = { number: session.pr, state: 'open', head: { sha: head, ref: session.branch }, base: { sha: base } };

    // Initial Shutdown state prevents relay reservation and SSH activation.
    let relayCalls = 0, sshCalls = 0;
    await assert.rejects(activatePreviewEvent({
      env, program: 'console.log(1);', capturedPr,
      request: async () => { relayCalls++; throw Error('must not call relay'); },
      runGh: (_bin, args) => {
        if (args[0] === 'api') return JSON.stringify({ ...baseMeta, state: 'Shutdown' });
        sshCalls++; throw Error('must not call ssh');
      },
    }), /ACTIVE_CODESPACE_NOT_AVAILABLE/);
    assert.equal(relayCalls, 0);
    assert.equal(sshCalls, 0);

    // Transition Available -> Shutdown between reservation and pre-SSH fences relay and skips SSH.
    let apiCount = 0, fenced = false;
    await assert.rejects(activatePreviewEvent({
      env, program: 'console.log(1);', capturedPr,
      request: async (_url, opts) => {
        relayCalls++;
        if (relayCalls === 1) return new Response(JSON.stringify({ revision: 0, state: 'idle' }), { status: 200 });
        if (relayCalls === 2) {
          const ctl = JSON.parse(Buffer.from(opts.headers.authorization.split('.')[1], 'base64url').toString('utf8'));
          return new Response(JSON.stringify({
            revision: 1, highWater: ctl.admission.iat, generation: ctl.admission.generation, state: 'reserved',
          }), { status: 200 });
        }
        if (relayCalls === 3) return new Response(JSON.stringify({ revision: 1, state: 'reserved' }), { status: 200 });
        fenced = true;
        return new Response(JSON.stringify({ revision: 2, state: 'idle' }), { status: 200 });
      },
      runGh: (_bin, args) => {
        if (args[0] === 'api') {
          apiCount++;
          return JSON.stringify({ ...baseMeta, state: apiCount === 1 ? 'Available' : 'Shutdown' });
        }
        sshCalls++; throw Error('must not call ssh');
      },
    }), /ACTIVE_CODESPACE_NOT_AVAILABLE/);
    assert.equal(fenced, true);
    assert.equal(sshCalls, 0);

    // Remote shell execution of exact OpenSSH-joined argv with posixQuote(SSH_DEMUX).
    assert.equal(posixQuote("a'b\nc"), "'a'\\''b\nc'");
    const remoteArgs = ['/usr/bin/python3', '-I', '-S', '-c', posixQuote(SSH_DEMUX), session.name, session.id];
    const shellCmd = remoteArgs.join(' ');
    const framed = buildFramedActivationInput(
      'import { readFileSync } from "node:fs"; console.log(JSON.stringify({ argv: process.argv.slice(2), sec: JSON.parse(readFileSync(3, "utf8")) }));',
      JSON.stringify({ sentinel: 'ok-from-fd3' }),
    );
    const shRes = spawnSync('/bin/sh', ['-c', shellCmd], { input: framed, encoding: 'utf8', timeout: 10000 });
    assert.equal(shRes.status, 0, shRes.stderr);
    const parsedOut = JSON.parse(shRes.stdout.trim());
    assert.deepEqual(parsedOut.argv, ['activate-event', session.name, session.id]);
    assert.deepEqual(parsedOut.sec, { sentinel: 'ok-from-fd3' });

    // Controller pidfd refuses PID with mismatched start ticks and signals verified session leader.
    const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], {
      detached: true, stdio: 'ignore',
    });
    t.after(() => { try { process.kill(child.pid, 'SIGKILL'); } catch { /* already exited */ } });
    await new Promise(r => setTimeout(r, 80));
    const statText = readFileSync(`/proc/${child.pid}/stat`, 'utf8');
    const actualTicks = statText.slice(statText.lastIndexOf(')') + 1).trim().split(/\s+/)[19];
    assert.equal(sendControllerPidfdTerm(child.pid, '999999999999'), 'identity-changed');
    assert.equal(existsSync(`/proc/${child.pid}`), true);
    assert.equal(sendControllerPidfdTerm(child.pid, actualTicks), 'signaled');
    let exited = false;
    for (let i = 0; i < 40; i++) {
      try { process.kill(child.pid, 0); } catch { exited = true; break; }
      await new Promise(r => setTimeout(r, 50));
    }
    assert.equal(exited, true);
    // Already-exited PID returns cleanly without throwing.
    assert.equal(sendControllerPidfdTerm(child.pid, actualTicks), 'signaled');
  });
