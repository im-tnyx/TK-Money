import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, openSync, closeSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { REPORT_KEYS, REPORT_PREFIX } from '../../.github/scripts/codespaces/ssh-context-probe.mjs';
import { INTERRUPTED_REFRESH_RECOVERED } from '../../.github/scripts/codespaces/active-preview-session.mjs';
import { appendCompletion, buildLoginCommand, requireLoginDispatch, requireLoginReport,
  requireControlResult, runLoginController } from '../../.github/scripts/codespaces/run-active-preview-login.mjs';

const name = 'fixture-preview-only', id = '123';
const head = 'a'.repeat(40), base = 'b'.repeat(40), merge = 'c'.repeat(40);
const p = '1'.repeat(32), c = '2'.repeat(32);
const ACK = nonce => 'ACTIVE_LOGIN_COMPLETION ' + nonce;
const DISARMED = 'ACTIVE_SESSION_DISARMED';
const ARMED = 'ACTIVE_SESSION_ARMED: running-only authenticated PR metadata observer; no wake capability.';
const RECOVERED = 'ACTIVE_INTERRUPTED_REFRESH_RECOVERED: verified clean detached checkout after boot change.';
const env = {
  GITHUB_REPOSITORY_ID: '1475367706', GITHUB_REPOSITORY_OWNER_ID: '271889561', GITHUB_ACTOR_ID: '271889561',
  GITHUB_REPOSITORY: 'im-tnyx/TK-Money', GITHUB_REF: 'refs/heads/main',
  GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_RUN_ATTEMPT: '1',
  GITHUB_ACTOR: 'im-tnyx', TRIGGERING_ACTOR: 'im-tnyx', PREVIEW_OPERATION: 'codespaces_live',
  CODESPACE_NAME: name, CODESPACE_ID: id, GH_TOKEN: 'synthetic-management',
  GITHUB_TOKEN: 'synthetic-actions', PR_READ_TOKEN: 'synthetic-pr-read',
  EXPO_TOKEN: 'synthetic-expo', HOME: '/home/fixture', PATH: '/usr/bin',
  TARGET_PR: '22', TARGET_SHA: head, PR_BASE_SHA: base, MERGE_BASE: merge, TARGET_PLATFORM: 'all',
};
const metadata = { name, id: 123, display_name: 'TK Money PR Preview Only',
  owner: { login: 'im-tnyx', id: 271889561 }, repository: { id: 1475367706, owner: { id: 271889561 }, full_name: 'im-tnyx/TK-Money' }, state: 'Available' };
const report = Object.assign(Object.fromEntries(REPORT_KEYS.map(k => [k, false])),
  { linux: true, codespacesContext: true, namePresent: true, nameMatches: true,
    localAuthPresent: true, localAuthFormatMatches: true, workspaceMatches: true,
    metadataPresent: true, metadataRegular: true, metadataWritableByOthers: true });
const line = value => REPORT_PREFIX + JSON.stringify(value);
const probeOutput = (value = report) => line(value) + '\n' + ACK(p);
const ok = stdout => ({ status: 0, stdout });
const api = ok(JSON.stringify(metadata));
const success = mode => ok((mode === 'disarm' ? DISARMED : ARMED) + '\n' + ACK(c));
const args = ['activate', name, id, '22', head, base, merge, 'all'];
function fixture(responses) {
  const calls = [], nonces = [p, c];
  return { calls, options: {
    execute: (...values) => { calls.push(values); return responses.shift(); },
    readProbe: () => 'trusted probe bytes', readProgram: () => 'trusted controller bytes',
    newNonce: () => nonces.shift(),
  } };
}

test('exact disarm dispatch is validated; retired activation is denied before transport', async () => {
  assert.throws(() => requireLoginDispatch('activate', env), /ACTIVE_LOGIN_INPUT_DENIED/);
  const retired = fixture([]);
  await assert.rejects(runLoginController('activate', env, retired.options), /ACTIVE_LOGIN_INPUT_DENIED/);
  assert.equal(retired.calls.length, 0);
  assert.deepEqual(requireLoginDispatch('disarm', env).args, ['disarm', name, id]);
  for (const patch of [
    { GITHUB_REPOSITORY: 'foreign/repo' }, { GITHUB_REF: 'refs/heads/other' },
    { GITHUB_EVENT_NAME: 'pull_request' }, { GITHUB_RUN_ATTEMPT: '2' },
    { GITHUB_ACTOR: 'foreign' }, { TRIGGERING_ACTOR: 'foreign' },
    { PREVIEW_OPERATION: 'codespaces_stop' }, { GH_TOKEN: '' },
    { CODESPACE_NAME: 'automatic-orbit-jjxwq55wqr5gcj7gj' }, { CODESPACE_NAME: 'bad;name' },
    { CODESPACE_ID: '9007199254740992' },
  ]) {
    const f = fixture([]);
    await assert.rejects(() => runLoginController('disarm', { ...env, ...patch }, f.options), /^Error: ACTIVE_LOGIN_/);
    assert.equal(f.calls.length, 0);
  }
  assert.throws(() => requireLoginDispatch('arbitrary', env), /ACTIVE_LOGIN_INPUT_DENIED/);
});

test('remote command contains only fixed login program and validated words, never injected identity', () => {
  const command = buildLoginCommand(['disarm', name, id]);
  assert.throws(() => buildLoginCommand(args), /ACTIVE_LOGIN_INPUT_DENIED/);
  assert.ok(command.startsWith('command unset BASH_ENV ENV GH_TOKEN '));
  assert.ok(command.includes("LD_LIBRARY_PATH LD_AUDIT || exit 1; exec /usr/bin/env -u BASH_ENV -u ENV /bin/bash --login -c '"));
  assert.ok(command.includes('builtin unset BASH_ENV ENV GH_TOKEN'));
  assert.ok(command.includes('LD_LIBRARY_PATH LD_AUDIT || exit 1; exec node --input-type=module - "$@" <&3 3<&-'));
  assert.ok(command.endsWith('tk-money-login ' + ['disarm', name, id].join(' ') + ' 3<&0 </dev/null'));
  assert.doesNotMatch(command, /CODESPACE_NAME=|GITHUB_TOKEN=|synthetic-management|synthetic-pr-read/);
  for (const invalid of [[], [';command'], ['disarm', name, '01'],
    ['disarm', 'bad\nname', id], [...args.slice(0, 7), 'all;command'],
    ['arbitrary', name, id], ['disarm', name, id, 'extra']]) {
    assert.throws(() => buildLoginCommand(invalid), /ACTIVE_LOGIN_INPUT_DENIED/);
  }
});

test('bounded acknowledgement preserves original program prefix and denies invalid input', () => {
  const original = 'console.log("synthetic");\n';
  const program = appendCompletion(original, p);
  assert.ok(program.startsWith(original));
  assert.ok(program.includes(JSON.stringify(ACK(p))));
  for (const value of ['', null, 'x'.repeat(2 * 1024 * 1024 + 1)])
    assert.throws(() => appendCompletion(value, p), /ACTIVE_LOGIN_PROGRAM_DENIED/);
  assert.throws(() => appendCompletion(original, 'bad'), /ACTIVE_LOGIN_PROGRAM_DENIED/);
});

test('disarm login report requires real name, workspace and current nonce without observer token', () => {
  assert.deepEqual(requireLoginReport('synthetic banner\n' + probeOutput(), p), report);
  for (const tokenFlags of [
    { localAuthPresent: false, localAuthFormatMatches: false },
    { localAuthFormatMatches: false },
  ]) assert.deepEqual(requireLoginReport(probeOutput({ ...report, ...tokenFlags }), p),
    { ...report, ...tokenFlags });
  for (const [patch, code] of [
    [{ linux: false }, 'CONTEXT_DENIED'], [{ codespacesContext: false }, 'CONTEXT_DENIED'],
    [{ namePresent: false, nameMatches: false }, 'NAME_MISSING'],
    [{ nameMatches: false }, 'NAME_MISMATCH'],
    [{ workspaceMatches: false }, 'WORKSPACE_DENIED'],
  ]) assert.throws(() => requireLoginReport(probeOutput({ ...report, ...patch }), p),
    { message: 'ACTIVE_LOGIN_' + code });
  for (const output of [line(report), probeOutput() + '\n' + ACK(p),
    ACK(p) + '\n' + line(report), probeOutput() + '\n' + line(report),
    probeOutput().replace(ACK(p), ACK(c)), 'x'.repeat(65537) + probeOutput()]) {
    assert.throws(() => requireLoginReport(output, p), /ACTIVE_LOGIN_(COMPLETION|REPORT)_DENIED/);
  }
});

test('only exact controller status and completion are accepted; raw output never returned', () => {
  assert.deepEqual(requireControlResult('disarm', 'synthetic secret\n' + RECOVERED + '\n' +
    DISARMED + '\n' + ACK(c), c), [RECOVERED, DISARMED]);
  assert.throws(() => requireControlResult('activate', ARMED + '\n' + ACK(c), c), /ACTIVE_LOGIN_INPUT_DENIED/);
  for (const output of [DISARMED, DISARMED + '\n' + ACK(p),
    ACK(c) + '\n' + DISARMED, DISARMED + '\n' + DISARMED + '\n' + ACK(c),
    ARMED + '\n' + DISARMED + '\n' + ACK(c), DISARMED + '\nACTIVE_CONTROL_FAILED: ACTIVE_TEST\n' + ACK(c)]) {
    assert.throws(() => requireControlResult('disarm', output, c), /ACTIVE_LOGIN_(CONTROL_FAILED|COMPLETION_DENIED)/);
  }
});

test('controller recovery output survives the login result parser', () => {
  assert.equal(INTERRUPTED_REFRESH_RECOVERED, RECOVERED);
  const output = INTERRUPTED_REFRESH_RECOVERED + '\n' + DISARMED + '\n' + ACK(c);
  assert.deepEqual(requireControlResult('disarm', output, c), [RECOVERED, DISARMED]);
});

test('disarm uses bounded login probe, three dedicated API gates and isolated credential env', async () => {
  for (const mode of ['disarm']) {
    const f = fixture([api, ok(probeOutput()), api, success(mode), api]);
    assert.deepEqual(await runLoginController(mode, env, f.options), [mode === 'disarm' ? DISARMED : ARMED]);
    assert.equal(f.calls.length, 5);
    assert.deepEqual(f.calls.map(call => call[2].timeout), [15000, 90000, 15000, 360000, 15000]);
    const ssh = words => ['codespace', 'ssh', '--codespace', name, '--', '-T', buildLoginCommand(words)];
    assert.deepEqual(f.calls[1][1], ssh([name]));
    assert.deepEqual(f.calls[3][1], ssh(mode === 'activate' ? args : ['disarm', name, id]));
    for (const index of [0, 2, 4]) assert.deepEqual(f.calls[index][1], ['api', '/user/codespaces/' + name]);
    for (const [command, words, options] of f.calls) {
      assert.equal(command, 'gh');
      assert.deepEqual(options.env, { HOME: env.HOME, PATH: env.PATH, GH_TOKEN: env.GH_TOKEN,
        GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', GH_PAGER: 'cat' });
      assert.equal(options.maxBuffer, 65536);
      assert.doesNotMatch(JSON.stringify(words), /synthetic-management|synthetic-actions|synthetic-pr-read|synthetic-expo/);
      assert.doesNotMatch(words.join(' '), /\/start|\/stop|codespace cp/);
    }
    assert.equal(f.calls[1][2].input, appendCompletion('trusted probe bytes', p));
    assert.equal(f.calls[3][2].input, appendCompletion('trusted controller bytes', c));
  }
});

test('disarm proceeds without retired observer token and never forwards runner credentials', async () => {
  const f = fixture([api, ok(probeOutput({ ...report,
    localAuthPresent: false, localAuthFormatMatches: false })), api, success('disarm'), api]);
  assert.deepEqual(await runLoginController('disarm', env, f.options), [DISARMED]);
  for (const call of f.calls) {
    assert.equal(call[2].env.GITHUB_TOKEN, undefined);
    assert.equal(call[2].env.PR_READ_TOKEN, undefined);
    assert.equal(call[2].env.EXPO_TOKEN, undefined);
  }
});

test('denial of API, report, transport or completion stops further control and never retries', async () => {
  for (const [responses, count, code] of [
    [[ok(JSON.stringify({ ...metadata, id: 124 }))], 1, 'IDENTITY_DENIED'],
    [[ok(JSON.stringify({ ...metadata, state: 'Shutdown' }))], 1, 'NOT_AVAILABLE'],
    [[api, ok(probeOutput({ ...report, nameMatches: false }))], 2, 'NAME_MISMATCH'],
    [[api, { status: 1, stdout: 'synthetic secret' }], 2, 'PROBE_FAILED'],
    [[api, ok(probeOutput()), ok(JSON.stringify({ ...metadata, id: 124 }))], 3, 'IDENTITY_DENIED'],
    [[api, ok(probeOutput()), api, { status: 1, stdout: 'synthetic secret' }], 4, 'CONTROL_FAILED'],
    [[api, ok(probeOutput()), api, ok(DISARMED)], 4, 'COMPLETION_DENIED'],
    [[api, ok(probeOutput()), api, success('disarm'), ok(JSON.stringify({ ...metadata, state: 'Shutdown' }))], 5, 'NOT_AVAILABLE'],
  ]) {
    const f = fixture(responses);
    await assert.rejects(() => runLoginController('disarm', env, f.options),
      { message: 'ACTIVE_LOGIN_' + code });
    assert.equal(f.calls.length, count);
  }
});

test('real Linux login command delivers Node stdin and arguments without other credentials', { skip: process.platform !== 'linux' }, () => {
  // Synthetic fixture only. Real provider initialization remains a production gate.
  const source = 'console.log(JSON.stringify({ args: process.argv.slice(2), tokenRetained: process.env.GITHUB_TOKEN === "fixture-local", managementAbsent: !process.env.GH_TOKEN, prAbsent: !process.env.PR_READ_TOKEN, optionsAbsent: !process.env.NODE_OPTIONS }));';
  const result = spawnSync('/bin/bash', ['-c', buildLoginCommand(['disarm', name, id])], {
    input: appendCompletion(source, c), encoding: 'utf8', timeout: 15000,
    maxBuffer: 65536, env: { HOME: process.env.HOME, PATH: process.env.PATH,
      LANG: 'C', GITHUB_TOKEN: 'fixture-local', GH_TOKEN: 'fixture-management',
      PR_READ_TOKEN: 'fixture-pr', NODE_OPTIONS: '--invalid-fixture-option' },
  });
  assert.equal(result.status, 0, 'login transport did not execute the synthetic Node stdin fixture');
  const line = JSON.stringify({ args: ['disarm', name, id], tokenRetained: true,
    managementAbsent: true, prAbsent: true, optionsAbsent: true });
  assert.ok(result.stdout.split(/\r?\n/u).includes(line));
  assert.ok(result.stdout.split(/\r?\n/u).includes(ACK(c)));
});

test('real Linux clears inherited loader variables before launching the nested login shell', { skip: process.platform !== 'linux' }, () => {
  // Set synthetic missing library paths only after the outer Bash has started.
  // The loader must never try to load these paths in env, Bash or Node.
  const dir = mkdtempSync(join(tmpdir(), 'tk-money-loader-fixture-'));
  try {
    const missing = join(dir, 'missing.so');
    const source = 'console.log(JSON.stringify({ retained: process.env.GITHUB_TOKEN === "fixture-local", removed: ["LD_PRELOAD", "LD_LIBRARY_PATH", "LD_AUDIT", "BASH_ENV", "ENV", "NODE_OPTIONS"].every(key => !process.env[key]) }));';
    const result = spawnSync('/bin/bash', ['--noprofile', '--norc', '-c',
      'export LD_PRELOAD="$1" LD_AUDIT="$1" LD_LIBRARY_PATH="$2"; ' +
        buildLoginCommand(['disarm', name, id]), 'fixture', missing, dir], {
      input: appendCompletion(source, c), encoding: 'utf8', timeout: 15000,
      maxBuffer: 65536, env: { HOME: process.env.HOME, PATH: process.env.PATH,
        LANG: 'C', GITHUB_TOKEN: 'fixture-local' },
    });
    assert.equal(result.error, undefined);
    assert.equal(result.status, 0);
    assert.equal(result.stderr.includes(missing), false);
    assert.ok(result.stdout.split(/\r?\n/u).includes(JSON.stringify({ retained: true, removed: true })));
    assert.ok(result.stdout.split(/\r?\n/u).includes(ACK(c)));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// Intentionally fail before consuming stdin. Use a private file descriptor
// instead of a pipe so the expected early exit cannot race the parent's
// write and produce EPIPE. Preserve the real Bash exit/output assertions.
function runReadonlyFixture(args, input, env) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-readonly-stdin-'));
  let fd;
  try {
    const path = join(dir, 'fixture.mjs');
    writeFileSync(path, input, { mode: 0o600, flag: 'wx' });
    fd = openSync(path, 'r');
    return spawnSync('/bin/bash', args, {
      stdio: [fd, 'pipe', 'pipe'], encoding: 'utf8', timeout: 15000,
      maxBuffer: 65536, env,
    });
  } finally {
    if (fd !== undefined) closeSync(fd);
    rmSync(dir, { recursive: true, force: true });
  }
}

test('real outer Bash fails closed before login when inherited variables are readonly', { skip: process.platform !== 'linux' }, () => {
  const command = buildLoginCommand(['disarm', name, id]);
  const input = appendCompletion('console.log("UNEXPECTED_NODE_EXECUTION");', c);
  for (const key of ['BASH_ENV', 'ENV', 'NODE_OPTIONS', 'GH_TOKEN', 'LD_PRELOAD', 'LD_AUDIT']) {
    const result = runReadonlyFixture(['--noprofile', '--norc', '-c',
      'export ' + key + '=synthetic-fixture; readonly ' + key + '; ' + command],
      input, { HOME: process.env.HOME, PATH: process.env.PATH, LANG: 'C' });
    assert.equal(result.error, undefined);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /readonly variable/);
    assert.doesNotMatch(result.stdout, /UNEXPECTED_NODE_EXECUTION|ACTIVE_LOGIN_COMPLETION/);
  }
});

test('real Bash fails closed before Node when sanitization cannot unset a readonly variable', { skip: process.platform !== 'linux' }, () => {
  // Extract the actual generated body. A deterministic synthetic readonly
  // startup variable models the failure without executing user profiles.
  const command = buildLoginCommand(['disarm', name, id]);
  const body = /--login -c '([^']+)' tk-money-login /.exec(command)?.[1];
  assert.ok(body);
  const input = appendCompletion('console.log("UNEXPECTED_NODE_EXECUTION");', c);
  for (const key of ['BASH_ENV', 'ENV', 'NODE_OPTIONS', 'GH_TOKEN', 'LD_LIBRARY_PATH', 'LD_AUDIT']) {
    const result = runReadonlyFixture(['--noprofile', '--norc', '-c',
      'exec 3<&0; readonly ' + key + '; ' + body, 'tk-money-login', 'disarm', name, id],
      input, { PATH: process.env.PATH, LANG: 'C', [key]: 'synthetic-fixture' });
    assert.equal(result.error, undefined);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /readonly variable/);
    assert.doesNotMatch(result.stdout, /UNEXPECTED_NODE_EXECUTION|ACTIVE_LOGIN_COMPLETION/);
  }
});

test('live disarm uses provider rechecks around no-profile SSH; Stop stays API-only', () => {
  const workflow = createRequire(import.meta.url)('js-yaml').load(
    readFileSync(new URL('../../.github/workflows/expo-pr-preview.yml', import.meta.url), 'utf8'));
  const steps = workflow.jobs.codespaces_live.steps;
  const selected = steps.filter(step => step.run?.includes('node --input-type=module - disarm'));
  assert.equal(selected.length, 1);
  assert.ok(steps.every(step => !step.run?.includes('run-active-preview-login.mjs')));
  assert.ok(steps.every(step => !step.run?.includes('node --input-type=module - activate')));
  for (const step of selected) {
    assert.equal(step.env.TRIGGERING_ACTOR, '${{ github.triggering_actor }}');
    assert.equal(step.env.PREVIEW_OPERATION, '${{ inputs.operation }}');
    assert.equal(step.env.GH_TOKEN, '${{ secrets.CODESPACES_TOKEN }}');
    const run = step.run;
    assert.ok(run.indexOf('recheck-codespaces-preview.sh') < run.indexOf('disarm-codespace-before.json'));
    assert.ok(run.indexOf('disarm-codespace-before.json') < run.indexOf('node --input-type=module - disarm'));
    assert.ok(run.indexOf('node --input-type=module - disarm') < run.indexOf('disarm-codespace-after.json'));
    assert.equal((run.match(/verify-pr-preview-codespace\.mjs/g) ?? []).length, 2);
    assert.equal((run.match(/gh api "\/user\/codespaces\/\$\{CODESPACE_NAME\}"/g) ?? []).length, 2);
  }
  assert.ok(steps.indexOf(selected[0]) < steps.findIndex(s => s.run?.includes('gh codespace cp')));
  assert.ok(steps.findIndex(s => s.run?.includes('< "$RUNNER_TEMP/trusted-metro-source-probe.mjs"')) >
    steps.indexOf(selected[0]));
  assert.doesNotMatch(JSON.stringify(workflow.jobs.codespaces_stop), /run-active-preview-login|codespace ssh|\/start/);
  assert.doesNotMatch(JSON.stringify(workflow.jobs.eas_preview), /run-active-preview-login/);
});
