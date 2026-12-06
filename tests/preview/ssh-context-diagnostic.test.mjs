import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { collectContext, REPORT_KEYS, REPORT_PREFIX } from '../../.github/scripts/codespaces/ssh-context-probe.mjs';
import { diagnosticChildEnvironment, parseDiagnosticReport, requireDiagnosticDispatch, runDiagnostic } from '../../.github/scripts/codespaces/diagnose-ssh-context.mjs';

const name = 'fixture-preview-only';
const env = {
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
  repository: { full_name: 'im-tnyx/TK-Money' }, owner: { login: 'im-tnyx' },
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

test('dispatch is owner-only, exact main, first attempt and dedicated target before any transport', () => {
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
    assert.throws(() => runDiagnostic({ ...env, ...patch }, f.options), /SSH_DIAGNOSTIC_/);
    assert.equal(f.calls.length, 0);
  }
});

test('only named Codespaces credential enters CLI environment, never remote arguments', () => {
  const expected = {
    HOME: '/home/fixture', PATH: '/usr/bin', GH_TOKEN: env.GH_TOKEN,
    GH_PROMPT_DISABLED: '1', GH_NO_UPDATE_NOTIFIER: '1', GH_PAGER: 'cat',
  };
  assert.deepEqual(diagnosticChildEnvironment(env), expected);
  const f = fixture([answer(JSON.stringify(metadata)), answer('banner\n' + line), answer(JSON.stringify(metadata))]);
  assert.deepEqual(runDiagnostic(env, f.options), report);
  assert.deepEqual(f.calls.map(call => call[1]), [
    ['api', '/user/codespaces/' + name],
    ['codespace', 'ssh', '--codespace', name, '--', 'node', '--input-type=module', '-', name],
    ['api', '/user/codespaces/' + name],
  ]);
  for (const [command, args, options] of f.calls) {
    assert.equal(command, 'gh');
    assert.deepEqual(options.env, expected);
    assert.equal(options.maxBuffer, 65536);
    assert.equal(options.killSignal, 'SIGKILL');
    assert.deepEqual(options.stdio, ['pipe', 'pipe', 'pipe']);
    assert.doesNotMatch(JSON.stringify(args), /credential|GITHUB_TOKEN|EXPO_TOKEN|GH_TOKEN/);
  }
  assert.deepEqual(f.calls.map(call => call[2].timeout), [15000, 90000, 15000]);
  assert.equal(f.calls[0][2].input, undefined);
  assert.equal(f.calls[1][2].input, 'trusted synthetic probe bytes');
  assert.equal(f.calls[2][2].input, undefined);
});

test('preflight refuses non-Available and every mismatched identity without SSH or wake', () => {
  for (const patch of [
    { state: 'Shutdown' }, { state: 'Starting' }, { state: undefined },
    { id: 124 }, { name: 'wrong' }, { display_name: 'Editing' },
    { owner: { login: 'wrong' } }, { repository: { full_name: 'foreign/repo' } },
  ]) {
    const f = fixture([answer(JSON.stringify({ ...metadata, ...patch }))]);
    assert.throws(() => runDiagnostic(env, f.options), /SSH_DIAGNOSTIC_(IDENTITY_DENIED|NOT_AVAILABLE)/);
    assert.equal(f.calls.length, 1);
  }
});

test('transport failures, arbitrary stderr, malformed reports and postflight identity fail closed', () => {
  for (const response of [{ status: 1, stderr: 'synthetic secret' }, { error: Error('synthetic secret') }, answer('unknown output')]) {
    const f = fixture([answer(JSON.stringify(metadata)), response]);
    assert.throws(() => runDiagnostic(env, f.options), error =>
      /^SSH_DIAGNOSTIC_(TRANSPORT_FAILED|REPORT_DENIED)$/.test(error.message));
    assert.equal(f.calls.length, 2);
  }
  const f = fixture([answer(JSON.stringify(metadata)), answer(line), answer(JSON.stringify({ ...metadata, id: 124 }))]);
  assert.throws(() => runDiagnostic(env, f.options), /SSH_DIAGNOSTIC_IDENTITY_DENIED/);
  assert.equal(f.calls.length, 3);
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
  assert.match(workflow.concurrency.group, /refs\/heads\/main.*tk-money-preview-session-control/);
  assert.match(preview.concurrency.group, /tk-money-preview-session-control/);
  const job = workflow.jobs.diagnose;
  assert.deepEqual(job.if.split('&&').map(s => s.trim()), [
    "github.repository == 'im-tnyx/TK-Money'", "github.ref == 'refs/heads/main'",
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
