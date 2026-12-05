import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { candidatePorts, startupFailureCategory } from '../../scripts/codespaces/start-codespace-expo.mjs';
import { preflightDecision } from '../../.github/scripts/codespaces/preflight-pr-codespaces-preview.mjs';
import { metroMapUrl } from '../../.github/scripts/codespaces/verify-codespace-served-source.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const read = (path) => readFileSync(join(root, path), 'utf8');

test('manual selection uses a bounded alternate range without adopting a foreign port', () => {
  assert.deepEqual(candidatePorts(false), [8081]);
  assert.deepEqual(candidatePorts(false, 8083), [8083]);
  assert.throws(() => candidatePorts(false, 8090), /Unapproved/);
  assert.deepEqual(candidatePorts(true), [8081, 8082, 8083, 8084, 8085]);
  assert.equal(preflightDecision(false, null, null, false, 'EMPTY', true), 'FOREIGN_PORT');
  assert.throws(() => preflightDecision(false, null, null, false), /occupied/);
  assert.throws(() => preflightDecision(true, { pid: 77, startTicks: '2' }, null, false, 'FOREIGN', true), /ownership/);
});

test('every managed Metro port disables Codespaces auto-forwarding and stays private', () => {
  const { portsAttributes } = JSON.parse(read('.devcontainer/devcontainer.json'));
  for (const port of candidatePorts(true)) {
    assert.equal(portsAttributes[port]?.onAutoForward, 'ignore', `auto-forwarding for port ${port}`);
    assert.equal(portsAttributes[port]?.visibility, 'private', `visibility for port ${port}`);
  }
});

test('devcontainer provisions Git LFS at build time without changing the preview user or ports', () => {
  const config = JSON.parse(read('.devcontainer/devcontainer.json'));
  assert.equal(config.image, undefined);
  assert.equal(config.build.dockerfile, 'Dockerfile');
  assert.equal(config.remoteUser, 'node');
  assert.equal(config.postCreateCommand, 'npm ci --no-audit --no-fund');
  assert.equal(config.postStartCommand, 'node scripts/codespaces/start-codespace-expo.mjs --start');
  const dockerfile = read('.devcontainer/Dockerfile');
  assert.match(dockerfile, /^FROM mcr\.microsoft\.com\/devcontainers\/javascript-node:24-bookworm$/m);
  assert.match(dockerfile, /apt-get install -y --no-install-recommends git-lfs/);
  assert.match(dockerfile, /git lfs version/);
});

test('manual dispatch forces sync and owned restart; no automatic PR wake', () => {
  const workflow = read('.github/workflows/expo-pr-preview.yml');
  const starter = read('scripts/codespaces/start-codespace-expo.mjs');
  assert.doesNotMatch(workflow, /pull_request_target|labels\.\*|no_op/);
  assert.match(workflow, /github\.event_name == 'workflow_dispatch'/);
  assert.match(workflow, /concurrency:\s+group: tk-money-codespaces-pr-preview\s+cancel-in-progress: false/);
  assert.doesNotMatch(read('.github/scripts/codespaces/recheck-codespaces-preview.sh'), /issues\?state=open|labels=tk-preview/);
  assert.match(workflow, /mode="--manual"/);
  assert.match(starter, /current && \(manual \|\| !compatibleRuntime/);
  assert.match(starter, /await startManaged\(fingerprint, manual, recoveryPort\)/);
  assert.match(starter, /await startManaged\(fingerprint, false, recoveryPort\)/);
  assert.match(starter, /const recoveryPort = current\?\.port \?\? PORT/);
  assert.doesNotMatch(starter, /process\.kill\([^\n]*8081/);
});

test('selected port is used for the local source-map probe', () => {
  const manifest = { launchAsset: { url: 'https://example.on.expo.app/index.bundle?platform=ios&dev=true' } };
  assert.equal(metroMapUrl(manifest, 'ios', 8083), 'http://127.0.0.1:8083/index.map?platform=ios&dev=true');
  const probe = read('.github/scripts/codespaces/verify-codespace-served-source.mjs');
  assert.match(probe, /const listener = await requirePreviewListener\(\)/);
  assert.match(probe, /await requirePreviewListener\(listener\)/);
});

test('startup diagnostics emit fixed categories without leaking raw log content', () => {
  assert.equal(startupFailureCategory('EADDRINUSE exp://private'), 'PORT_CONFLICT');
  assert.equal(startupFailureCategory('ETIMEDOUT token=secret'), 'NETWORK');
  assert.equal(startupFailureCategory('secret=private exp://signed'), 'UNKNOWN');
  assert.match(read('scripts/codespaces/start-codespace-expo.mjs'), /stat\.size > 2097152/);
});


test('candidate validation is isolated and production live remains strictly main-only', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const raw = read('.github/workflows/expo-pr-preview.yml');
  const workflow = require('js-yaml').load(raw);
  const { candidate_validation: candidate, codespaces_live: live, codespaces_eligibility: production, eas_preview: eas } = workflow.jobs;
  assert.deepEqual(Object.keys(workflow.on), ['workflow_dispatch']);
  assert.deepEqual(workflow.on.workflow_dispatch.inputs.operation.options,
    ['codespaces_live', 'codespaces_stop', 'publish_update', 'publish_draft_update', 'build_preview']);
  assert.equal(candidate.environment, undefined);
  assert.equal(candidate.outputs, undefined);
  assert.deepEqual(candidate.permissions, { contents: 'read', 'pull-requests': 'read' });
  assert.match(candidate.if, /refs\/heads\/fix\/codespaces-preview-reliability/);
  assert.doesNotMatch(JSON.stringify(candidate), /secrets\.|secrets\[|codespace ssh|codespace cp|\/user\/codespaces/);
  assert.ok(candidate.steps.some(step => step.run === 'npm ci --no-audit --no-fund'));
  assert.ok(candidate.steps.some(step => step.run === 'npm run preview:test'));
  for (const job of [production, eas, live, workflow.jobs.codespaces_stop]) {
    assert.match(job.if, /github\.ref == 'refs\/heads\/main'/);
    assert.match(job.if, /github\.actor == 'im-tnyx'/);
    assert.match(job.if, /github\.triggering_actor == 'im-tnyx'/);
    assert.match(job.if, /github\.run_attempt == '1'/);
    assert.match(job.if, /github\.event_name == 'workflow_dispatch'/);
  }
  assert.match(workflow.concurrency.group, /tk-money-preview-session-control/);
  assert.equal(live.needs, 'codespaces_eligibility');
  assert.equal(live.if, "github.ref == 'refs/heads/main' && github.run_attempt == '1' && github.event_name == 'workflow_dispatch' && inputs.operation == 'codespaces_live' && github.actor == 'im-tnyx' && github.triggering_actor == 'im-tnyx' && needs.codespaces_eligibility.result == 'success' && needs.codespaces_eligibility.outputs.approved == 'true'");
  assert.equal(live.environment, 'tk-money-codespaces-trusted');
  assert.deepEqual(live.permissions, { contents: 'read', 'pull-requests': 'read' });
  assert.deepEqual(live.concurrency, { group: 'tk-money-codespaces-pr-preview', 'cancel-in-progress': false });
  assert.doesNotMatch(raw, /TK_MONEY_CANDIDATE_LIVE_SHA|CANDIDATE_CODESPACES_TOKEN|tk-money-codespaces-candidate|needs\.candidate_validation/);
  const credentialSteps = live.steps.filter(step => step.env?.GH_TOKEN?.includes('secrets'));
  assert.equal(credentialSteps.length, 4);
  for (const step of credentialSteps) {
    assert.equal(step.env.GH_TOKEN, '${{ secrets.CODESPACES_TOKEN }}');
  }
  const revalidate = live.steps.find(step => step.id === 'pr');
  assert.equal(revalidate.run, 'node .github/scripts/codespaces/authorize-codespaces-preview.mjs --revalidate');
  assert.doesNotMatch(JSON.stringify(live.steps), /prepare-candidate-validation/);
  assert.match(revalidate.env.APPROVED_HEAD, /needs\.codespaces_eligibility\.outputs\.head_sha/);
  assert.ok(raw.includes('gh api --method POST "/user/codespaces/${codespace}/start"'));
});


test('isolated Metro launch uses one host option, offline env and no inherited credentials', async () => {
  const { candidateMetroLaunch, candidateStartupCategory } =
    await import('../../.github/scripts/codespaces/run-candidate-metro-ci.mjs');
  const { args, env } = candidateMetroLaunch({
    PATH: '/usr/bin', RUNNER_TEMP: '/tmp/runner', HOME: '/owner',
    GH_TOKEN: 'fixture', CODESPACES_TOKEN: 'fixture', EXPO_TOKEN: 'fixture',
  }, '/tmp/private-home');
  assert.deepEqual(args, ['start', '--go', '--localhost', '--port', '8081', '--max-workers', '2']);
  assert.equal(env.EXPO_OFFLINE, '1');
  assert.equal(env.HOME, '/tmp/private-home');
  for (const key of ['GH_TOKEN', 'CODESPACES_TOKEN', 'EXPO_TOKEN']) assert.equal(env[key], undefined);
  assert.equal(candidateStartupCategory('CommandError: Specify at most one of: --offline, --host, --tunnel, --lan, --localhost'), 'CLI_ARGUMENTS');
  assert.equal(candidateStartupCategory('EADDRINUSE exp://private'), 'PORT_CONFLICT');
  assert.equal(candidateStartupCategory('unknown token=private'), 'UNKNOWN');
});


test('candidate HOME is private, unique and contained in the runner-owned temporary root', { skip: process.platform !== 'linux' }, async () => {
  const { createCandidateHome } = await import('../../.github/scripts/codespaces/run-candidate-metro-ci.mjs');
  const { mkdtempSync, lstatSync, realpathSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { dirname } = await import('node:path');
  const parent = mkdtempSync(join(tmpdir(), 'tk-home-fixture-'));
  try {
    const first = createCandidateHome(parent);
    const second = createCandidateHome(parent);
    assert.notEqual(first, second);
    for (const home of [first, second]) {
      assert.equal(dirname(home), realpathSync(parent));
      assert.equal(lstatSync(home).uid, process.getuid());
      assert.equal(lstatSync(home).mode & 0o077, 0);
    }
    assert.throws(() => createCandidateHome('/'), /CANDIDATE_TEMP_DENIED/);
    assert.throws(() => createCandidateHome('relative'), /CANDIDATE_TEMP_DENIED/);
    // Actual runner must remain disposable, never a self-hosted machine.
    const script = read('.github/scripts/codespaces/run-candidate-metro-ci.mjs');
    assert.match(script, /env\.RUNNER_ENVIRONMENT !== 'github-hosted'/);
    assert.match(script, /await stopCandidateMetro\(child\);\s*[\s\S]*?await assertPortFree\(\);/);
    assert.doesNotMatch(script, /rmSync|cleanupCandidateHome|\/usr\/bin\/rm/);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});

test('manual stop shares live serialization and can never run on a candidate or wake through SSH', async () => {
  const { createRequire } = await import('node:module');
  const workflow = createRequire(import.meta.url)('js-yaml').load(read('.github/workflows/expo-pr-preview.yml'));
  const stop = workflow.jobs.codespaces_stop;
  assert.equal(workflow.on.workflow_dispatch.inputs.pr_number.required, false);
  assert.match(stop.if, /inputs.operation == 'codespaces_stop'/);
  assert.match(stop.if, /github.repository == 'im-tnyx\/TK-Money'/);
  assert.equal(stop.environment, workflow.jobs.codespaces_live.environment);
  assert.deepEqual(stop.concurrency, workflow.jobs.codespaces_live.concurrency);
  assert.deepEqual(stop.permissions, { contents: 'read' });
  assert.equal(stop.steps[1].env.GH_TOKEN, '${{ secrets.CODESPACES_TOKEN }}');
  assert.doesNotMatch(JSON.stringify(stop), /codespace ssh|codespace cp|\/start|EXPO_TOKEN/);
  assert.doesNotMatch(workflow.jobs.eas_preview.if, /codespaces_stop/);
});

test('stop accepts only an exact dedicated identity and confirms terminal shutdown idempotently', async () => {
  const { stopDedicatedPreview, requireStopDispatch } = await import('../../.github/scripts/codespaces/stop-dedicated-preview.mjs');
  const env = { GITHUB_REPOSITORY: 'im-tnyx/TK-Money', GITHUB_REF: 'refs/heads/main',
    GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_ACTOR: 'im-tnyx', TRIGGERING_ACTOR: 'im-tnyx',
    GITHUB_RUN_ATTEMPT: '1', PREVIEW_OPERATION: 'codespaces_stop' };
  assert.doesNotThrow(() => requireStopDispatch(env));
  for (const key of Object.keys(env)) assert.throws(() => requireStopDispatch({ ...env, [key]: 'invalid' }), /STOP_DISPATCH_DENIED/);
  const name = 'fixture-preview', id = '1234', path = '/user/codespaces/' + name;
  const metadata = { name, id: 1234, display_name: 'TK Money PR Preview Only',
    repository: { full_name: 'im-tnyx/TK-Money' }, owner: { login: 'im-tnyx' } };
  const calls = [];
  const states = ['Available', 'ShuttingDown', 'Shutdown'];
  const api = (method, endpoint) => {
    calls.push([method, endpoint]);
    if (method === 'POST') return null;
    return { ...metadata, state: states.shift() };
  };
  assert.equal(await stopDedicatedPreview(name, id, api, async () => {}), 'STOPPED');
  assert.deepEqual(calls, [['GET', path], ['POST', path + '/stop'], ['GET', path], ['GET', path]]);
  assert.equal(await stopDedicatedPreview(name, id, (method) => {
    assert.equal(method, 'GET'); return { ...metadata, state: 'Shutdown' };
  }), 'ALREADY_STOPPED');
  for (const invalid of [{ ...metadata, id: 99 }, { ...metadata, display_name: 'editing' }, { ...metadata, owner: { login: 'other' } }]) {
    await assert.rejects(stopDedicatedPreview(name, id, (method) => {
      assert.equal(method, 'GET'); return { ...invalid, state: 'Available' };
    }), /STOP_IDENTITY_DENIED/);
  }
  await assert.rejects(stopDedicatedPreview('automatic-orbit-jjxwq55wqr5gcj7gj', id, () => {
    throw Error('API must not be called');
  }), /STOP_IDENTITY_DENIED/);
  await assert.rejects(stopDedicatedPreview(name, id, () => ({ ...metadata, state: 'Starting' })), /STOP_STATE_UNSUPPORTED/);
  await assert.rejects(stopDedicatedPreview(name, id, (method) => method === 'GET' ? { ...metadata, state: 'Available' } : null,
    async () => {}, 2), /STOP_TIMEOUT/);
});
