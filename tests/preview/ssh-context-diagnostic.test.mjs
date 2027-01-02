import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createRequire } from 'node:module';
import { collectContext, REPORT_KEYS, REPORT_PREFIX } from '../../.github/scripts/codespaces/ssh-context-probe.mjs';
import { diagnosticChildEnvironment, parseDiagnosticReport, requireDiagnosticDispatch, runBoundedCommand, runDiagnostic } from '../../.github/scripts/codespaces/diagnose-ssh-context.mjs';

const name = 'fixture-preview-only';
const env = {
  GITHUB_REPOSITORY_ID: '1475367706', GITHUB_REPOSITORY_OWNER_ID: '271889561', GITHUB_ACTOR_ID: '271889561',
  GITHUB_REPOSITORY: 'im-tnyx/TK-Money', GITHUB_REF: 'refs/heads/main',
  GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_RUN_ATTEMPT: '1',
  GITHUB_ACTOR: 'im-tnyx', TRIGGERING_ACTOR: 'im-tnyx',
  PREFERRED_CODESPACE: name, PREFERRED_CODESPACE_ID: '123',
  GH_TOKEN: 'synthetic-codespaces-credential', GITHUB_TOKEN: 'synthetic-not-forwarded',
  EXPO_TOKEN: 'synthetic-not-forwarded', PR_READ_TOKEN: 'synthetic-not-forwarded',
  PATH: '/usr/bin', HOME: '/home/fixture',
};
const metadata = {
  name, id: 123, display_name: 'TK Money PR Preview Only',
  repository: { id: 1475367706, owner: { id: 271889561 }, full_name: 'im-tnyx/TK-Money' }, owner: { login: 'im-tnyx', id: 271889561 },
  state: 'Available',
};
const report = Object.fromEntries(REPORT_KEYS.map(k => [k, false]));
const line = REPORT_PREFIX + JSON.stringify(report);
const answer = stdout => ({ status: 0, stdout });
function fixture(responses) {
  const calls = [];
  const execute = (...args) => {
    calls.push(args);
    if (!responses.length) throw Error('Unexpected command');
    return responses.shift();
  };
  return { calls, options: { execute, readProbe: () => 'trusted synthetic probe bytes' } };
}

test('probe observes identity and token shape without returning their values or reading metadata contents', () => {
  const inspected = [];
  const result = collectContext(name, {
    env: { CODESPACES: 'true', CODESPACE_NAME: name, GITHUB_TOKEN: 'ghu_' + 'A'.repeat(30) },
    platform: 'linux', realpath: path => path,
    stat: path => {
      inspected.push(path);
      return { isFile: () => true, uid: path.includes('.codespaces/') ? 1000 : 0,
        mode: path.includes('.codespaces/') ? 0o646 : 0o644 };
    },
  });
  assert.deepEqual(Object.keys(result), REPORT_KEYS);
  assert.equal(result.nameMatches, true);
  assert.equal(result.localAuthFormatMatches, true);
  assert.equal(result.workspaceMatches, true);
  assert.equal(result.metadataRootOwned, false);
  assert.equal(result.metadataWritableByOthers, true);
  assert.equal(result.systemEnvRootOwned, true);
  assert.equal(result.systemEnvWritableByOthers, false);
  assert.equal(inspected.length, 4);
  assert.doesNotMatch(JSON.stringify(result), /fixture-preview-only|ghu_|AAAA/);
  assert.ok(Object.values(result).every(v => typeof v === 'boolean'));
});

test('missing, mismatched and unavailable context remains evidence, not repaired identity', () => {
  const empty = collectContext(name, {
    env: {}, platform: 'darwin', realpath: () => { throw Error('missing'); },
    stat: () => { throw Error('missing'); },
  });
  assert.deepEqual(empty, report);
  const wrong = collectContext(name, {
    env: { CODESPACES: 'true', CODESPACE_NAME: 'wrong', GITHUB_TOKEN: 'wrong-format' },
    realpath: () => '/aliased', stat: () => ({ isFile: () => false, uid: 1000, mode: 0o777 }),
  });
  assert.equal(wrong.namePresent, true);
  assert.equal(wrong.nameMatches, false);
  assert.equal(wrong.localAuthPresent, true);
  assert.equal(wrong.localAuthFormatMatches, false);
  assert.equal(wrong.workspaceMatches, false);
  assert.equal(wrong.metadataRegular, false);
  assert.throws(() => collectContext('bad;command'), /SSH_DIAGNOSTIC_EXPECTED_NAME_DENIED/);
});

test('report parser drops transport noise and refuses missing, duplicate, invalid or extra fields', () => {
  assert.deepEqual(parseDiagnosticReport('untrusted noise\n' + line + '\nmore noise'), report);
  for (const input of [
    '', line + '\n' + line, REPORT_PREFIX + '{', REPORT_PREFIX + '{}',
    REPORT_PREFIX + JSON.stringify({ ...report, secret: 'synthetic' }),
    REPORT_PREFIX + JSON.stringify({ ...report, namePresent: 'true' }),
    REPORT_PREFIX + JSON.stringify({ ...report, nameMatches: true }),
    REPORT_PREFIX + JSON.stringify({ ...report, localAuthFormatMatches: true }),
    'x'.repeat(65537) + '\n' + line,
  ]) assert.throws(() => parseDiagnosticReport(input), /SSH_DIAGNOSTIC_REPORT_DENIED/);
});

test('report parser requires the exact canonical boolean encoding, rejecting duplicate keys and alternate encodings', () => {
  const raw = JSON.stringify(report);
  const present = JSON.stringify({ ...report, namePresent: true });
  const allTrue = Object.fromEntries(REPORT_KEYS.map(k => [k, true]));
  assert.deepEqual(parseDiagnosticReport(REPORT_PREFIX + JSON.stringify(allTrue)), allTrue);
  assert.deepEqual(parseDiagnosticReport('banner\r\n' + line + '\r\n'), report);
  for (const payload of [
    raw.replace('"namePresent":false', '"namePresent":true,"namePresent":false'),
    raw.replace('"namePresent":false', '"namePresent":false,"namePresent":false'),
    present.replace('"namePresent":true', '"namePresent":false,"namePresent":true'),
    raw.replace('"namePresent"', '"name\\u0050resent"'),
    JSON.stringify(Object.fromEntries([...REPORT_KEYS].reverse().map(k => [k, false]))),
    raw.replace(':"', ': "').replace('"linux":false', '"linux": false'),
    ' ' + raw, raw + ' ',
  ]) {
    assert.throws(() => parseDiagnosticReport(REPORT_PREFIX + payload),
      { message: 'SSH_DIAGNOSTIC_REPORT_DENIED' });
  }
});

test('report parser rejects impossible absent-path flags but preserves present nonregular path evidence', () => {
  for (const prefix of ['metadata', 'systemEnv', 'systemProfile', 'codespacesProfile']) {
    for (const suffix of ['Regular', 'RootOwned', 'WritableByOthers']) {
      const impossible = { ...report, [prefix + suffix]: true };
      assert.throws(() => parseDiagnosticReport(REPORT_PREFIX + JSON.stringify(impossible)),
        { message: 'SSH_DIAGNOSTIC_REPORT_DENIED' });
    }
    const nonregular = {
      ...report, [prefix + 'Present']: true,
      [prefix + 'RootOwned']: true, [prefix + 'WritableByOthers']: true,
    };
    assert.deepEqual(parseDiagnosticReport(REPORT_PREFIX + JSON.stringify(nonregular)), nonregular);
  }
});

test('dispatch is owner-only, exact main, first attempt and dedicated target before any transport', async () => {
  assert.deepEqual(requireDiagnosticDispatch(env), { name, id: '123' });
  for (const patch of [
    { GITHUB_REPOSITORY: 'foreign/repo' }, { GITHUB_REF: 'refs/heads/other' },
    { GITHUB_EVENT_NAME: 'pull_request' }, { GITHUB_RUN_ATTEMPT: '2' },
    { GITHUB_ACTOR: 'foreign' }, { TRIGGERING_ACTOR: 'foreign' }, { GH_TOKEN: '' },
    { PREFERRED_CODESPACE: 'automatic-orbit-jjxwq55wqr5gcj7gj' },
    { PREFERRED_CODESPACE: 'bad/name' }, { PREFERRED_CODESPACE_ID: '0' },
    { PREFERRED_CODESPACE_ID: '9007199254740992' },
  ]) {
    const f = fixture([]);
    await assert.rejects(() => runDiagnostic({ ...env, ...patch }, f.options), /SSH_DIAGNOSTIC_/);
    assert.equal(f.calls.length, 0);
  }
});

test('only named Codespaces credential enters CLI environment, never remote arguments', async () => {
  const expected = {
    HOME: '/home/fixture', PATH: '/usr/bin', GH_TOKEN: env.GH_TOKEN,
    GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', GH_PAGER: 'cat',
  };
  assert.deepEqual(diagnosticChildEnvironment(env), expected);
  const f = fixture([answer(JSON.stringify(metadata)), answer('banner\n' + line), answer(JSON.stringify(metadata))]);
  assert.deepEqual(await runDiagnostic(env, f.options), report);
  assert.deepEqual(f.calls.map(call => call[1]), [
    ['api', '/user/codespaces/' + name],
    ['codespace', 'ssh', '--codespace', name, '--', 'node', '--input-type=module', '-', name],
    ['api', '/user/codespaces/' + name],
  ]);
  for (const [command, args, options] of f.calls) {
    assert.equal(command, 'gh');
    assert.deepEqual(options.env, expected);
    assert.equal(options.maxBuffer, 65536);
    assert.deepEqual(Object.keys(options).sort(), ['env', 'input', 'maxBuffer', 'timeout']);
    assert.doesNotMatch(JSON.stringify(args), /credential|GITHUB_TOKEN|EXPO_TOKEN|GH_TOKEN/);
  }
  assert.deepEqual(f.calls.map(call => call[2].timeout), [15000, 90000, 15000]);
  assert.equal(f.calls[0][2].input, undefined);
  assert.equal(f.calls[1][2].input, 'trusted synthetic probe bytes');
  assert.equal(f.calls[2][2].input, undefined);
});

test('preflight refuses non-Available and every mismatched identity without SSH or wake', async () => {
  for (const patch of [
    { state: 'Shutdown' }, { state: 'Starting' }, { state: undefined },
    { id: 124 }, { name: 'wrong' }, { display_name: 'Editing' },
    { owner: { login: 'wrong' } }, { repository: { full_name: 'foreign/repo' } },
  ]) {
    const f = fixture([answer(JSON.stringify({ ...metadata, ...patch }))]);
    await assert.rejects(() => runDiagnostic(env, f.options), /SSH_DIAGNOSTIC_(IDENTITY_DENIED|NOT_AVAILABLE)/);
    assert.equal(f.calls.length, 1);
  }
});

test('transport failures, arbitrary stderr, malformed reports and postflight identity fail closed', async () => {
  for (const response of [{ status: 1, stderr: 'synthetic secret' }, { error: Error('synthetic secret') }, answer('unknown output')]) {
    const f = fixture([answer(JSON.stringify(metadata)), response]);
    await assert.rejects(() => runDiagnostic(env, f.options), error =>
      /^SSH_DIAGNOSTIC_(TRANSPORT_FAILED|REPORT_DENIED)$/.test(error.message));
    assert.equal(f.calls.length, 2);
  }
  const f = fixture([answer(JSON.stringify(metadata)), answer(line), answer(JSON.stringify({ ...metadata, id: 124 }))]);
  await assert.rejects(() => runDiagnostic(env, f.options), /SSH_DIAGNOSTIC_IDENTITY_DENIED/);
  assert.equal(f.calls.length, 3);
});


test('real bounded transport accepts stdin and suppresses stderr on successful exit', { skip: process.platform !== 'linux' }, async () => {
  const result = await runBoundedCommand(process.execPath, ['-e',
    'process.stderr.write("synthetic stderr"); process.stdin.pipe(process.stdout);'],
    { env: {}, input: 'synthetic input', timeout: 5000, maxBuffer: 1024 });
  assert.deepEqual(result, { status: 0, stdout: 'synthetic input' });
});

function livePid(pid) {
  try {
    const stat = readFileSync('/proc/' + pid + '/stat', 'utf8');
    // A killed orphan may briefly remain a zombie until its parent reaps it.
    return !['Z', 'X'].includes(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[0]);
  } catch (error) {
    if (error.code === 'ENOENT' || error.code === 'ESRCH') return false;
    throw error;
  }
}

test('real timeout kills the local command process group including its ordinary SSH-like child', { skip: process.platform !== 'linux', timeout: 20000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), 'tk-ssh-diagnostic-'));
  const marker = join(dir, 'pids.json');
  let pids = [];
  try {
    const script = [
      'const { spawn } = require("node:child_process");',
      'const child = spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], { stdio: "ignore" });',
      'require("node:fs").writeFileSync(process.argv[1], JSON.stringify([process.pid, child.pid]));',
      'setInterval(() => {}, 1000);',
    ].join(' ');
    const result = await runBoundedCommand(process.execPath, ['-e', script, marker],
      { env: {}, timeout: 4000, maxBuffer: 1024 });
    pids = JSON.parse(readFileSync(marker, 'utf8'));
    assert.equal(pids.length, 2);
    assert.ok(pids.every(pid => Number.isSafeInteger(pid) && pid > 1));
    assert.deepEqual(result, { status: null, stdout: '' });
    for (let i = 0; i < 50 && pids.some(livePid); i++) await delay(50);
    assert.ok(pids.every(pid => !livePid(pid)), 'local process group must terminate');
  } finally {
    // Best-effort fixture cleanup if the regression under test fails.
    for (const pid of pids) {
      if (Number.isSafeInteger(pid) && pid > 1 && livePid(pid)) {
        try { process.kill(pid, 'SIGKILL'); } catch { /* exited */ }
      }
    }
    rmSync(dir, { recursive: true, force: true });
  }
});

test('real transport rejects combined stdout/stderr overflow without returning captured content', { skip: process.platform !== 'linux', timeout: 20000 }, async () => {
  for (const script of [
    'process.stdout.write("x".repeat(2048)); setInterval(() => {}, 1000);',
    'process.stderr.write("x".repeat(2048)); setInterval(() => {}, 1000);',
    'process.stdout.write("x".repeat(700)); process.stderr.write("y".repeat(700)); setInterval(() => {}, 1000);',
  ]) {
    const result = await runBoundedCommand(process.execPath, ['-e', script],
      { env: {}, timeout: 4000, maxBuffer: 1024 });
    assert.deepEqual(result, { status: null, stdout: '' });
  }
});

test('workflow is isolated, manual-only, owner/main/first attempt, protected environment and shared live/stop serialization', () => {
  const load = createRequire(import.meta.url)('js-yaml').load;
  const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8');
  const expr = value => '$' + '{{ ' + value + ' }}';
  const workflow = load(read('.github/workflows/codespaces-ssh-diagnostic.yml'));
  const preview = load(read('.github/workflows/expo-pr-preview.yml'));
  assert.deepEqual(Object.keys(workflow.on), ['workflow_dispatch']);
  assert.deepEqual(workflow.permissions, { contents: 'read' });
  assert.deepEqual(Object.keys(workflow.jobs), ['diagnose']);
  assert.equal(workflow.concurrency['cancel-in-progress'], false);
  assert.match(workflow.concurrency.group, /refs\/heads\/main[\s\S]*tk-money-preview-session-control/);
  assert.match(preview.concurrency.group, /tk-money-preview-session-control/);
  const job = workflow.jobs.diagnose;
  assert.deepEqual(job.if.split('&&').map(s => s.trim()), [
    "(github.repository == 'im-tnyx/TK-Money' || github.repository == 'im-tnyx/tnik')",
    "github.repository_id == '1475367706'", "github.repository_owner_id == '271889561'", "github.ref == 'refs/heads/main'",
    "github.event_name == 'workflow_dispatch'", "github.actor == 'im-tnyx'",
    "github.triggering_actor == 'im-tnyx'", "github.run_attempt == '1'",
  ]);
  assert.equal(job.environment, 'tk-money-codespaces-trusted');
  assert.equal(job['timeout-minutes'], 5);
  assert.deepEqual(job.permissions, { contents: 'read' });
  assert.equal(job.steps.length, 2);
  assert.match(job.steps[0].uses, /^actions\/checkout@[a-f0-9]{40}$/);
  assert.equal(job.steps[0].with.ref, expr('github.sha'));
  assert.equal(job.steps[0].with['persist-credentials'], false);
  assert.equal(job.steps[1].run, 'node .github/scripts/codespaces/diagnose-ssh-context.mjs');
  assert.deepEqual(job.steps[1].env, {
    GH_TOKEN: expr('secrets.CODESPACES_TOKEN'),
    PREFERRED_CODESPACE: expr('vars.TK_MONEY_PREVIEW_CODESPACE'),
    PREFERRED_CODESPACE_ID: expr('vars.TK_MONEY_PREVIEW_CODESPACE_ID'),
    TRIGGERING_ACTOR: expr('github.triggering_actor'),
  });
  assert.equal(job.env, undefined);
  assert.equal(job.secrets, undefined);
});

test('workflow queue uses all job authorization predicates and isolates denied runs and attempts', () => {
  const load = createRequire(import.meta.url)('js-yaml').load;
  const workflow = load(readFileSync(new URL('../../.github/workflows/codespaces-ssh-diagnostic.yml', import.meta.url), 'utf8'));
  const group = workflow.concurrency.group.replace(/\s+/g, ' ').trim();
  const shared = 'tk-money-preview-session-control';
  const denied = 'tk-money-preview-denied-';
  // Parse only the fixed expression shape; reject drift instead of evaluating
  // arbitrary JavaScript. GitHub string comparisons are case-insensitive.
  const match = group.match(/^\$\{\{ (.+) && 'tk-money-preview-session-control' \|\| format\('tk-money-preview-denied-\{0\}-\{1\}', github.run_id, github.run_attempt\) \}\}$/);
  assert.ok(match, 'exact shared/denied queue expression required');
  const predicates = match[1].split('&&').map(s => s.trim());
  assert.deepEqual(predicates, workflow.jobs.diagnose.if.split('&&').map(s => s.trim()));
  assert.deepEqual(predicates, [
    "(github.repository == 'im-tnyx/TK-Money' || github.repository == 'im-tnyx/tnik')",
    "github.repository_id == '1475367706'", "github.repository_owner_id == '271889561'", "github.ref == 'refs/heads/main'",
    "github.event_name == 'workflow_dispatch'", "github.actor == 'im-tnyx'",
    "github.triggering_actor == 'im-tnyx'", "github.run_attempt == '1'",
  ]);
  assert.equal(workflow.concurrency['cancel-in-progress'], false);
  assert.equal(workflow.concurrency.queue, undefined);
  const context = {
    repository_id: '1475367706', repository_owner_id: '271889561',
    repository: 'im-tnyx/TK-Money', ref: 'refs/heads/main', event_name: 'workflow_dispatch',
    actor: 'im-tnyx', triggering_actor: 'im-tnyx', run_attempt: '1', run_id: '456',
  };
  const selectGroup = github => {
    const allowed = predicates.every(predicate => {
      if (predicate === "(github.repository == 'im-tnyx/TK-Money' || github.repository == 'im-tnyx/tnik')") {
        return ['im-tnyx/tk-money', 'im-tnyx/tnik'].includes(String(github.repository).toLowerCase());
      }
      const comparison = predicate.match(/^github\.(\w+) == '([^']+)'$/);
      assert.ok(comparison);
      return String(github[comparison[1]] ?? '').toLowerCase() === comparison[2].toLowerCase();
    });
    return allowed ? shared : denied + github.run_id + '-' + github.run_attempt;
  };
  assert.equal(selectGroup(context), shared);
  assert.equal(selectGroup({ ...context, repository: 'im-tnyx/tnik' }), shared);
  for (const patch of [{ repository_owner_id: '0' }, { repository_id: undefined }]) {
    assert.equal(selectGroup({ ...context, ...patch }), denied + context.run_id + '-' + context.run_attempt);
  }
  for (const patch of [
    { repository: 'foreign/repo' }, { ref: 'refs/heads/other' }, { ref: 'refs/tags/main' },
    { event_name: 'push' }, { actor: 'foreign' }, { triggering_actor: 'foreign' },
    { actor: undefined }, { triggering_actor: undefined }, { run_attempt: '2' },
  ]) {
    const rejected = { ...context, ...patch };
    assert.equal(selectGroup(rejected), denied + rejected.run_id + '-' + rejected.run_attempt);
  }
  assert.notEqual(selectGroup({ ...context, actor: 'foreign' }),
    selectGroup({ ...context, actor: 'foreign', run_id: '457' }));
  assert.notEqual(selectGroup({ ...context, run_attempt: '2' }),
    selectGroup({ ...context, run_attempt: '3' }));
});
