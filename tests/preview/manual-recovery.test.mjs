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


test('candidate live remains separately opted in and uses the same serialized manual refresh', async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const workflow = require('js-yaml').load(read('.github/workflows/expo-pr-preview.yml'));
  const { candidate_validation: candidate, codespaces_live: live, codespaces_eligibility: production, eas_preview: eas } = workflow.jobs;
  assert.equal(candidate.environment, undefined);
  assert.deepEqual(candidate.permissions, { contents: 'read', 'pull-requests': 'read' });
  assert.match(candidate.if, /refs\/heads\/fix\/codespaces-preview-reliability/);
  assert.doesNotMatch(JSON.stringify(candidate), /secrets\.|secrets\[|codespace ssh/);
  assert.ok(candidate.steps.some(step => step.run === 'npm ci --no-audit --no-fund'));
  assert.ok(candidate.steps.some(step => step.run === 'npm run preview:test'));
  assert.match(production.if, /refs\/heads\/main/);
  assert.match(eas.if, /refs\/heads\/main/);
  assert.deepEqual(live.needs, ['codespaces_eligibility', 'candidate_validation']);
  assert.match(live.if, /vars\.TK_MONEY_CANDIDATE_LIVE_SHA == github\.sha/);
  assert.match(live.if, /needs\.candidate_validation\.result == 'success'/);
  assert.match(live.environment, /'tk-money-codespaces-trusted' \|\| 'tk-money-codespaces-candidate'/);
  assert.deepEqual(live.concurrency, { group: 'tk-money-codespaces-pr-preview', 'cancel-in-progress': false });
  for (const step of live.steps.filter(step => step.env?.GH_TOKEN?.includes('secrets'))) {
    assert.match(step.env.GH_TOKEN, /secrets\[github\.ref == 'refs\/heads\/main' && 'CODESPACES_TOKEN' \|\| 'CANDIDATE_CODESPACES_TOKEN'\]/);
  }
  assert.match(JSON.stringify(live.steps), /prepare-candidate-validation\.mjs --revalidate/);
});


test('isolated Metro launch uses one host option, offline env and no inherited credentials', async () => {
  const { candidateMetroLaunch, candidateStartupCategory } =
    await import('../../.github/scripts/codespaces/run-candidate-metro-ci.mjs');
  const { args, env } = candidateMetroLaunch({
    PATH: '/usr/bin', RUNNER_TEMP: '/tmp/runner', HOME: '/owner',
    GH_TOKEN: 'fixture', CANDIDATE_CODESPACES_TOKEN: 'fixture', EXPO_TOKEN: 'fixture',
  }, '/tmp/private-home');
  assert.deepEqual(args, ['start', '--go', '--localhost', '--port', '8081', '--max-workers', '2']);
  assert.equal(env.EXPO_OFFLINE, '1');
  assert.equal(env.HOME, '/tmp/private-home');
  for (const key of ['GH_TOKEN', 'CANDIDATE_CODESPACES_TOKEN', 'EXPO_TOKEN']) assert.equal(env[key], undefined);
  assert.equal(candidateStartupCategory('CommandError: Specify at most one of: --offline, --host, --tunnel, --lan, --localhost'), 'CLI_ARGUMENTS');
  assert.equal(candidateStartupCategory('EADDRINUSE exp://private'), 'PORT_CONFLICT');
  assert.equal(candidateStartupCategory('unknown token=private'), 'UNKNOWN');
});


test('candidate HOME cleanup stays inside its owned runner temp directory', { skip: process.platform !== 'linux' }, async () => {
  const { createCandidateHome, cleanupCandidateHome } =
    await import('../../.github/scripts/codespaces/run-candidate-metro-ci.mjs');
  const { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, existsSync, rmSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const parent = mkdtempSync(join(tmpdir(), 'tk-cleanup-fixture-'));
  try {
    const outside = join(parent, 'outside');
    mkdirSync(outside);
    writeFileSync(join(outside, 'keep'), 'fixture');
    const home = createCandidateHome(parent);
    mkdirSync(join(home.path, 'cache'));
    writeFileSync(join(home.path, 'cache', 'fixture'), 'fixture');
    symlinkSync(outside, join(home.path, 'external-link'), 'dir');
    cleanupCandidateHome(home);
    assert.equal(existsSync(home.path), false);
    assert.equal(existsSync(join(outside, 'keep')), true);
    assert.throws(() => cleanupCandidateHome({ parent: home.parent, path: outside }), /CANDIDATE_CLEANUP_DENIED/);
    const unsafe = join(home.parent, 'tk-ci-home-ABC123');
    symlinkSync(outside, unsafe, 'dir');
    assert.throws(() => cleanupCandidateHome({ parent: home.parent, path: unsafe }), /CANDIDATE_CLEANUP_DENIED/);
    assert.equal(existsSync(join(outside, 'keep')), true);
  } finally {
    rmSync(parent, { recursive: true, force: true });
  }
});
