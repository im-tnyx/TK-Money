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
  assert.equal(config.postCreateCommand, 'true');
  assert.equal(config.postStartCommand, 'true');
  assert.equal(config.build.context, '..');
  const dockerfile = read('.devcontainer/Dockerfile');
  assert.match(dockerfile, /^FROM mcr\.microsoft\.com\/devcontainers\/javascript-node:24-bookworm@sha256:3c8ce4987c62687416c86d803e2bef2a193ed25b370ed4378992c3b154dd65d5$/m);
  assert.match(dockerfile, /apt-get install -y --no-install-recommends [^\n]*\bgit-lfs\b/);
  assert.match(dockerfile, /git lfs version/);
  assert.match(dockerfile, /trusted-ssh-shell/);
  assert.match(dockerfile, /restricted-preview/);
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


test('only production jobs exist and all preview operations remain strictly main-only', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const raw = read('.github/workflows/expo-pr-preview.yml');
  const workflow = require('js-yaml').load(raw);
  assert.deepEqual(Object.keys(workflow.jobs).sort(),
    ['codespaces_eligibility', 'codespaces_live', 'codespaces_stop', 'eas_preview']);
  const { codespaces_live: live, codespaces_eligibility: production, eas_preview: eas } = workflow.jobs;
  assert.deepEqual(Object.keys(workflow.on), ['workflow_dispatch']);
  assert.deepEqual(workflow.on.workflow_dispatch.inputs.operation.options,
    ['codespaces_live', 'codespaces_stop', 'publish_update', 'publish_draft_update', 'build_preview']);
  for (const job of [production, eas, live, workflow.jobs.codespaces_stop]) {
    assert.match(job.if, /github\.ref == 'refs\/heads\/main'/);
    assert.match(job.if, /github\.actor == 'im-tnyx'/);
    assert.match(job.if, /github\.triggering_actor == 'im-tnyx'/);
    assert.match(job.if, /github\.run_attempt == '1'/);
    assert.match(job.if, /github\.event_name == 'workflow_dispatch'/);
  }
  assert.match(workflow.concurrency.group, /tk-money-preview-session-control/);
  assert.match(workflow.concurrency.group, /github\.ref == 'refs\/heads\/main' && 'tk-money-eas-pr-preview'/);
  assert.match(workflow.concurrency.group, /format\('tk-money-preview-denied-\{0\}', github\.run_id\)/);
  assert.equal(workflow.concurrency['cancel-in-progress'], false);
  assert.equal(live.needs, 'codespaces_eligibility');
  assert.equal(live.if, "(github.repository == 'im-tnyx/TK-Money' || github.repository == 'im-tnyx/tnik') && github.repository_id == '1475367706' && github.repository_owner_id == '271889561' && github.ref == 'refs/heads/main' && github.run_attempt == '1' && github.event_name == 'workflow_dispatch' && inputs.operation == 'codespaces_live' && github.actor == 'im-tnyx' && github.triggering_actor == 'im-tnyx' && needs.codespaces_eligibility.result == 'success' && needs.codespaces_eligibility.outputs.approved == 'true'");
  assert.equal(live.environment, 'tk-money-codespaces-trusted');
  assert.deepEqual(live.permissions, { contents: 'read', 'pull-requests': 'read' });
  assert.deepEqual(live.concurrency, { group: 'tk-money-codespaces-pr-preview', 'cancel-in-progress': false });
  assert.doesNotMatch(raw, /TK_MONEY_CANDIDATE_LIVE_SHA|CANDIDATE_CODESPACES_TOKEN|tk-money-codespaces-candidate|candidate_validation|prepare-candidate-validation|run-candidate-metro-ci|fix\/codespaces-preview-reliability|tk-money-preview-candidate-/);
  const credentialSteps = live.steps.filter(step => step.env?.GH_TOKEN?.includes('secrets'));
  assert.equal(credentialSteps.length, 6);
  for (const step of credentialSteps) {
    assert.equal(step.env.GH_TOKEN, '${{ secrets.CODESPACES_TOKEN }}');
  }
  const eventStep = live.steps.find(step => step.name === 'Activate automatic PR commit refresh (when relay enabled)');
  assert.ok(eventStep);
  assert.equal(eventStep.if, "steps.pr.outputs.approved == 'true' && vars.TK_MONEY_PREVIEW_RELAY_ENABLED == 'true'");
  assert.match(eventStep.run, /activate-pr-preview-event\.mjs/);
  const syncStep = live.steps.find(step => step.name === 'Sync exact PR source and bring up Expo Go tunnel');
  assert.equal(syncStep.env.TK_MONEY_PREVIEW_RELAY_ENABLED, '${{ vars.TK_MONEY_PREVIEW_RELAY_ENABLED }}');
  assert.match(syncStep.run, /--manual-supervised/);
  const revalidate = live.steps.find(step => step.id === 'pr');
  assert.equal(revalidate.run, 'node .github/scripts/codespaces/authorize-codespaces-preview.mjs --revalidate');
  assert.doesNotMatch(JSON.stringify(live.steps), /prepare-candidate-validation/);
  assert.match(revalidate.env.APPROVED_HEAD, /needs\.codespaces_eligibility\.outputs\.head_sha/);
  assert.ok(raw.includes('gh api --method POST "/user/codespaces/${codespace}/start"'));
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
  const env = { GITHUB_REPOSITORY_ID: '1475367706', GITHUB_REPOSITORY_OWNER_ID: '271889561', GITHUB_ACTOR_ID: '271889561',
  GITHUB_REPOSITORY: 'im-tnyx/TK-Money', GITHUB_REF: 'refs/heads/main',
    GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_ACTOR: 'im-tnyx', TRIGGERING_ACTOR: 'im-tnyx',
    GITHUB_RUN_ATTEMPT: '1', PREVIEW_OPERATION: 'codespaces_stop' };
  assert.doesNotThrow(() => requireStopDispatch(env));
  for (const key of Object.keys(env)) assert.throws(() => requireStopDispatch({ ...env, [key]: 'invalid' }), /STOP_DISPATCH_DENIED/);
  const name = 'fixture-preview', id = '1234', path = '/user/codespaces/' + name;
  const metadata = { name, id: 1234, display_name: 'TK Money PR Preview Only',
    repository: { id: 1475367706, owner: { id: 271889561 }, full_name: 'im-tnyx/TK-Money' }, owner: { login: 'im-tnyx', id: 271889561 } };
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

test('relay stop fence never blocks unconditional Codespace shutdown on outage or rejection', async () => {
  const { generateKeyPairSync, webcrypto } = await import('node:crypto');
  const { fenceRelayStopForShutdown } = await import('../../.github/scripts/codespaces/stop-dedicated-preview.mjs');
  const { privateKey } = await webcrypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
  const pkcs8 = await webcrypto.subtle.exportKey('pkcs8', privateKey);
  const { privateKey: nodeKey } = generateKeyPairSync('ed25519', {
    privateKeyEncoding: undefined,
  }).privateKey ? {} : {};
  void nodeKey;
  const pem = '-----BEGIN PRIVATE KEY-----\n' +
    Buffer.from(pkcs8).toString('base64').match(/.{1,64}/g).join('\n') +
    '\n-----END PRIVATE KEY-----\n';
  const env = {
    GITHUB_REPOSITORY_ID: '1475367706', GITHUB_REPOSITORY_OWNER_ID: '271889561', GITHUB_ACTOR_ID: '271889561',
    GITHUB_REPOSITORY: 'im-tnyx/TK-Money', GITHUB_REF: 'refs/heads/main',
    GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_ACTOR: 'im-tnyx',
    TRIGGERING_ACTOR: 'im-tnyx', GITHUB_RUN_ATTEMPT: '1',
    GITHUB_WORKFLOW_REF: 'im-tnyx/TK-Money/.github/workflows/expo-pr-preview.yml@refs/heads/main',
    GITHUB_SHA: 'a'.repeat(40), PREVIEW_OPERATION: 'codespaces_stop',
    RELAY_ORIGIN: 'https://relay.invalid', RELAY_ADMISSION_PRIVATE_KEY: pem,
  };
  const logs = [];
  assert.deepEqual(await fenceRelayStopForShutdown({ ...env, RELAY_ORIGIN: '', RELAY_ADMISSION_PRIVATE_KEY: '' },
    { log: m => logs.push(m) }), { skipped: true });
  assert.equal((await fenceRelayStopForShutdown({ ...env, RELAY_ORIGIN: 'https://relay.invalid' },
    { log: m => logs.push(m), request: async () => { throw Error('relay down'); } })).fenced, false);
  assert.equal((await fenceRelayStopForShutdown(env,
    { log: m => logs.push(m), request: async () => new Response(null, { status: 503 }) })).fenced, false);
  let calls = 0;
  const ok = await fenceRelayStopForShutdown(env, {
    log: m => logs.push(m),
    request: async () => (++calls === 1
      ? new Response(JSON.stringify({ revision: 3, state: 'active' }), { status: 200 })
      : new Response(JSON.stringify({ revision: 4, state: 'idle' }), { status: 200 })),
  });
  assert.deepEqual(ok, { fenced: true, revision: 4, state: 'idle' });
  assert.match(logs.join('\n'), /RELAY_STOP_UNAVAILABLE/);
  assert.match(logs.join('\n'), /RELAY_STOP_FENCED/);

  const { createStopCodespacesApi } = await import('../../.github/scripts/codespaces/stop-dedicated-preview.mjs');
  let capturedStopEnv;
  const stopApi = createStopCodespacesApi({
    GH_TOKEN: 'sentinel-gh-stop',
    PATH: '/usr/bin',
    HOME: '/home/runner',
    LANG: 'C.UTF-8',
    LC_ALL: 'C.UTF-8',
    TMPDIR: '/tmp',
    RUNNER_TEMP: '/tmp/runner',
    RELAY_ADMISSION_PRIVATE_KEY: 'SENTINEL_PRIVATE_KEY',
    PREVIEW_METADATA_TOKEN: 'SENTINEL_META_TOKEN',
    PR_READ_TOKEN: 'SENTINEL_PR_TOKEN',
    EXPO_TOKEN: 'SENTINEL_EXPO_TOKEN',
    HTTP_PROXY: 'http://proxy.invalid:8080',
  }, (_bin, _args, opts) => {
    capturedStopEnv = opts.env;
    return JSON.stringify({ state: 'Shutdown' });
  });
  assert.deepEqual(stopApi('GET', '/user/codespaces/fixture'), { state: 'Shutdown' });
  assert.deepEqual(capturedStopEnv, {
    GH_TOKEN: 'sentinel-gh-stop', PATH: '/usr/bin', HOME: '/home/runner',
    LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8', TMPDIR: '/tmp', RUNNER_TEMP: '/tmp/runner',
  });
});
