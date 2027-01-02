import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { requireBuildProfile } from '../../scripts/native/google-dev-profile-policy.mjs';

const head = 'a'.repeat(40), tree = 'b'.repeat(40), lock = 'c'.repeat(64), artifact = 'd'.repeat(64);
const env = { QA_BUILD_PROFILE: 'google-backup-dev', QA_EXPECTED_SHA: head,
  GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main', GITHUB_ACTOR: 'im-tnyx',
  GITHUB_TRIGGERING_ACTOR: 'im-tnyx', GITHUB_RUN_ATTEMPT: '1', GITHUB_REPOSITORY: 'im-tnyx/TK-Money', GITHUB_SHA: head,
  GITHUB_REPOSITORY_ID: '1475367706', GITHUB_REPOSITORY_OWNER_ID: '271889561', GITHUB_ACTOR_ID: '271889561' };
const main = { source: 'main', platform: 'android', mode: 'build', signing: 'ephemeral', prNumber: '', head, base: head };
const pr = { ...main, source: 'pr', prNumber: '47' };
const api = path => path === `git/commits/${head}` ? { sha: head, tree: { sha: tree } } : null;
const script = fileURLToPath(new URL('../../scripts/native/release-graph-attestation.py', import.meta.url));
const args = ['--head', head, '--tree', tree, '--lock', lock, '--artifact', artifact,
  '--orchestration', head, '--run', '123', '--attempt', '1',
  '--toolchain', 'node24.22.3-npm11.19.1-jdk21-android37-gradle9.4.1',
  '--context', 'google-backup-dev:android:build:main:ephemeral'];
const graph = 'releaseRuntimeClasspath - Runtime classpath of compilation release.\n+--- project :expo\nBUILD SUCCESSFUL in 7s\n';
const py = (...a) => spawnSync('python3', ['-B', script, ...a], { encoding: 'utf8', timeout: 5000,
  env: { ...process.env, GITHUB_REPOSITORY: 'im-tnyx/TK-Money',
    GITHUB_REPOSITORY_ID: '1475367706', GITHUB_REPOSITORY_OWNER_ID: '271889561' } });
const create = (text = graph, overrides = []) => {
  const dir = mkdtempSync(join(tmpdir(), 'tanik-trust-negative-'));
  writeFileSync(join(dir, 'graph'), text);
  const run = py('create', '--graph', join(dir, 'graph'), '--output', join(dir, 'out'), ...overrides.length ? overrides : args);
  const fields = run.status === 0 ? Object.fromEntries(readFileSync(join(dir, 'out'), 'utf8').trim().split(/\r?\n/).map(line => line.split(/=(.*)/s).slice(0, 2))) : {};
  return { dir, run, fields, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
};
const changed = (index, value) => { const copy = [...args]; copy[index] = value; return copy; };

for (const label of [
  'fabricated clean Gradle dependency output', 'fake BUILD SUCCESSFUL output',
  'hidden prohibited Google SDK in an untrusted PR', 'modified PR Gradle wrapper',
  'malicious PR build plugin', 'PR dependency substitution',
]) test(`${label}: source eligibility rejects before protected signing`, () => {
  let called = false;
  assert.throws(() => requireBuildProfile(env, pr, () => { called = true; throw Error('unexpected API'); }));
  assert.equal(called, false);
});

test('hidden prohibited Google SDK in trusted graph: measurement rejects', () => {
  const item = create(graph + 'com.google.android.gms:play-services-auth:21.0.0\n');
  try { assert.notEqual(item.run.status, 0); } finally { item.cleanup(); }
});
test('fake BUILD SUCCESSFUL without resolved configuration: measurement rejects', () => {
  const item = create('BUILD SUCCESSFUL\n');
  try { assert.notEqual(item.run.status, 0); } finally { item.cleanup(); }
});
test('forged attestation receipt: digest rejects', () => {
  const item = create();
  try { assert.equal(item.run.status, 0); assert.notEqual(py('verify', '--encoded', item.fields.report + 'A', '--digest', item.fields.report_sha256, ...args).status, 0); }
  finally { item.cleanup(); }
});
test('stale receipt: run identity rejects', () => {
  const item = create();
  try { assert.equal(item.run.status, 0); assert.notEqual(py('verify', '--encoded', item.fields.report, '--digest', item.fields.report_sha256, ...changed(11, '124')).status, 0); }
  finally { item.cleanup(); }
});
test('wrong HEAD and tree: eligibility and receipt reject', () => {
  assert.throws(() => requireBuildProfile({ ...env, GITHUB_SHA: 'f'.repeat(40) }, main, api));
  const item = create();
  try { assert.notEqual(py('verify', '--encoded', item.fields.report, '--digest', item.fields.report_sha256, ...changed(3, 'f'.repeat(40))).status, 0); }
  finally { item.cleanup(); }
});
test('wrong lockfile or toolchain: receipt rejects', () => {
  const item = create();
  try { for (const x of [changed(5, 'f'.repeat(64)), changed(15, 'wrong')]) assert.notEqual(py('verify', '--encoded', item.fields.report, '--digest', item.fields.report_sha256, ...x).status, 0); }
  finally { item.cleanup(); }
});
test('wrong workflow run or attempt: receipt rejects', () => {
  const item = create();
  try { for (const x of [changed(11, '124'), changed(13, '2')]) assert.notEqual(py('verify', '--encoded', item.fields.report, '--digest', item.fields.report_sha256, ...x).status, 0); }
  finally { item.cleanup(); }
});
test('artifact substitution: candidate digest rejects', () => {
  const item = create();
  try { assert.notEqual(py('verify', '--encoded', item.fields.report, '--digest', item.fields.report_sha256, ...changed(7, 'f'.repeat(64))).status, 0); }
  finally { item.cleanup(); }
});
test('cross-job evidence substitution: context rejects', () => {
  const item = create();
  try { assert.notEqual(py('verify', '--encoded', item.fields.report, '--digest', item.fields.report_sha256, ...changed(17, 'standard-qa')).status, 0); }
  finally { item.cleanup(); }
});
test('missing attestation: parser rejects', () => assert.notEqual(py('verify', '--encoded', '', '--digest', '0'.repeat(64), ...args).status, 0));
test('unexpected protected signing eligibility: PR selection rejected', () => assert.throws(() => requireBuildProfile(env, pr, api)));
test('standard QA remains default-policy compatible', () => assert.deepEqual(requireBuildProfile({ QA_BUILD_PROFILE: 'standard-qa' }, pr, () => { throw Error('unexpected'); }), { profile: 'standard-qa', tree: '' }));
test('receipt can be created only for exact trusted-main HEAD', () => {
  const item = create(graph, changed(1, 'f'.repeat(40)));
  try { assert.notEqual(item.run.status, 0); } finally { item.cleanup(); }
});
test('synthetic receipt has exact digest and does not use credentials', () => {
  const item = create();
  try { assert.equal(item.run.status, 0); const raw = Buffer.from(item.fields.report, 'base64'); assert.equal(createHash('sha256').update(raw).digest('hex'), item.fields.report_sha256); assert.equal(JSON.parse(raw).artifact, artifact); }
  finally { item.cleanup(); }
});
test('wrong trusted policy, repository or workflow rejects even with recomputed digest', () => {
  const item = create();
  try {
    assert.equal(item.run.status, 0);
    for (const [key, value] of [['policy', 'forged'], ['repository', 'other/repo'], ['workflow', 'other.yml']]) {
      const report = { ...JSON.parse(Buffer.from(item.fields.report, 'base64')), [key]: value };
      const bytes = Buffer.from(JSON.stringify(report));
      assert.notEqual(py('verify', '--encoded', bytes.toString('base64'), '--digest', createHash('sha256').update(bytes).digest('hex'), ...args).status, 0);
    }
  } finally { item.cleanup(); }
});

test('graph receipt creation and consumption require one Actions repository across the rename', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tnik-attestation-'));
  try {
    const graphPath = join(dir, 'graph'), output = join(dir, 'out');
    writeFileSync(graphPath, graph);
    const run = (patch, ...argv) => spawnSync('python3', ['-I', '-B', script, ...argv, ...args], {
      encoding: 'utf8', timeout: 5000, env: { ...process.env, GITHUB_REPOSITORY: 'im-tnyx/tnik',
        GITHUB_REPOSITORY_ID: '1475367706', GITHUB_REPOSITORY_OWNER_ID: '271889561', ...patch },
    }).status;
    const make = ['create', '--graph', graphPath, '--output', output];
    assert.notEqual(run({ GITHUB_REPOSITORY_ID: '7' }, ...make), 0);
    assert.equal(run({}, ...make), 0);
    const receipt = Object.fromEntries(readFileSync(output, 'utf8').trim().split(/\r?\n/).map(line => line.split(/=(.*)/s)));
    const verify = ['verify', '--encoded', receipt.report, '--digest', receipt.report_sha256];
    assert.equal(run({}, ...verify), 0);
    assert.notEqual(run({ GITHUB_REPOSITORY: 'im-tnyx/TK-Money' }, ...verify), 0);
    assert.notEqual(run({ GITHUB_REPOSITORY_OWNER_ID: undefined }, ...verify), 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
