import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const script = new URL('../../scripts/native/release-graph-attestation.py', import.meta.url).pathname;
const workflow = readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml', import.meta.url), 'utf8');
const head = 'a'.repeat(40), tree = 'b'.repeat(40), lock = 'c'.repeat(64), main = head, artifact = 'e'.repeat(64);
const expected = ['--head', head, '--tree', tree, '--lock', lock, '--artifact', artifact, '--orchestration', main,
  '--run', '12345', '--attempt', '1', '--toolchain', 'node24.22.3-npm11.19.1-jdk21-android37-gradle9.4.1',
  '--context', 'google-backup-dev:android:build:main:ephemeral'];
const clean = 'releaseRuntimeClasspath - Runtime classpath of compilation release.\n+--- project :expo\nBUILD SUCCESSFUL in 7s\n';
const python = (...args) => spawnSync('python3', ['-B', script, ...args], { encoding: 'utf8', timeout: 5000 });

function create(graph = clean) {
  const dir = mkdtempSync(join(tmpdir(), 'tanik-attest-'));
  const graphPath = join(dir, 'graph.log'), output = join(dir, 'output');
  writeFileSync(graphPath, graph);
  const made = python('create', '--graph', graphPath, '--output', output, ...expected);
  const fields = Object.fromEntries((made.status === 0 ? readFileSync(output, 'utf8') : '')
    .trim().split('\n').filter(Boolean).map(line => line.split(/=(.*)/s).slice(0, 2)));
  return { dir, made, fields, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

test('trusted job binds a credential-free graph to exact source, lock, toolchain, run and context', () => {
  const item = create();
  try {
    assert.equal(item.made.status, 0, item.made.stderr);
    assert.equal(item.fields.verified, 'true');
    assert.equal(python('verify', '--encoded', item.fields.report, '--digest', item.fields.report_sha256,
      ...expected).status, 0);
    for (const [index, altered] of [[1, 'f'.repeat(40)], [3, 'f'.repeat(40)], [5, 'f'.repeat(64)],
      [7, 'f'.repeat(64)], [9, 'f'.repeat(40)], [11, '54321'], [13, '2'], [15, 'wrong'], [17, 'standard-qa']]) {
      const args = [...expected]; args[index] = altered;
      assert.notEqual(python('verify', '--encoded', item.fields.report, '--digest', item.fields.report_sha256,
        ...args).status, 0);
    }
    assert.notEqual(python('verify', '--encoded', item.fields.report + 'A',
      '--digest', item.fields.report_sha256, ...expected).status, 0);
    assert.notEqual(python('verify', '--encoded', item.fields.report,
      '--digest', '0'.repeat(64), ...expected).status, 0);
    assert.notEqual(python('verify', '--encoded', '', '--digest', item.fields.report_sha256, ...expected).status, 0);
    const duplicate = Buffer.from(Buffer.from(item.fields.report, 'base64').toString('utf8')
      .replace('{', '{"verified":true,'));
    assert.notEqual(python('verify', '--encoded', duplicate.toString('base64'),
      '--digest', createHash('sha256').update(duplicate).digest('hex'), ...expected).status, 0);
  } finally { item.cleanup(); }
});

test('independent measurement rejects missing, partial and prohibited Release graphs at any version', () => {
  for (const graph of ['', 'BUILD SUCCESSFUL\n', 'releaseRuntimeClasspath\n',
    'releaseRuntimeClasspath\nBUILD FAILED\n',
    ...['androidx.credentials:credentials', 'androidx.credentials:credentials-play-services-auth',
      'com.google.android.libraries.identity.googleid:googleid', 'com.google.android.gms:play-services-auth']
      .flatMap(coordinate => [`${clean}${coordinate}:99.0.0\n`, `${clean}${coordinate} -> 99.0.0\n`,
        `${clean}${coordinate} FAILED\n`])]) {
    const item = create(graph);
    try { assert.notEqual(item.made.status, 0, graph); }
    finally { item.cleanup(); }
  }
});

test('protected signer depends on independent no-secret job and checks receipt before key access', () => {
  const attest = workflow.split(/^  google_release_attest:/m)[1]?.split(/^  google_sign:/m)[0];
  const sign = workflow.split(/^  google_sign:/m)[1];
  assert.ok(attest && sign);
  assert.doesNotMatch(attest, /\$\{\{ secrets\./);
  assert.match(attest, /ref: \$\{\{ github.sha \}\}/);
  assert.match(attest, /run-isolated-google-release-attestation[.]sh/);
  assert.match(sign, /needs: \[admit, google_prepare, google_release_attest\]/);
  assert.match(sign, /needs\.google_release_attest\.outputs\.verified == 'true'/);
  assert.match(sign, /test "\$BUILD_LOCK" = "\$ATTESTED_LOCK"/);
  assert.ok(sign.indexOf('Require independent exact-context Release attestation') <
    sign.indexOf('Sign with retained dedicated development identity'));
  assert.match(sign, /release-graph-attestation[.]py verify/);
  assert.doesNotMatch(sign, /tanik-google-plain\/release-dependencies[.]log|\$plain\/release-dependencies[.]log/);
  assert.equal((sign.match(/--independently-attested-release/g) ?? []).length, 2);
  assert.match(workflow, /options: \[standard-qa, google-backup-dev\]/);
  assert.doesNotMatch(workflow, /^\s{2}(?:push|pull_request|schedule):/m);
});

test('untrusted PR clean stdout cannot issue a trusted-main attestation', () => {
  const forged = create('releaseRuntimeClasspath\nBUILD SUCCESSFUL\n');
  const prohibited = create(clean + 'com.google.android.gms:play-services-auth:99.0.0\n');
  try {
    // Main is trusted by the admission gate; the parser alone is not a trust proof.
    assert.equal(forged.made.status, 0);
    const untrusted = [...expected]; untrusted[1] = 'f'.repeat(40);
    assert.notEqual(python('create', '--graph', join(forged.dir, 'graph.log'), '--output', join(forged.dir, 'rejected'), ...untrusted).status, 0);
    assert.notEqual(prohibited.made.status, 0);
    const verifier = readFileSync(new URL('../../scripts/native/verify-google-dev-apk.py', import.meta.url), 'utf8');
    assert.match(verifier, /if independently_attested_release:\s+verify_google_debug_dependencies\(debug_text\)/);
    assert.match(verifier, /require\(release_graph is not None/);
  } finally { forged.cleanup(); prohibited.cleanup(); }
});

test('untrusted UID cannot write trusted orchestration, evidence or Actions output', () => {
  const launcher = readFileSync(new URL('../../scripts/native/run-isolated-google-release-attestation.sh', import.meta.url), 'utf8');
  assert.match(launcher, /sudo chown -R root:root "\$trusted"/);
  assert.match(launcher, /sudo -u "\$build_user" test ! -w "\$GITHUB_OUTPUT"/);
  assert.match(launcher, /sudo -u "\$build_user" env -i/);
  assert.match(launcher, /> "\$graph"/);
  assert.match(launcher, /sudo pkill -KILL -u "\$build_user"/);
  assert.match(launcher, /test "\$head" = "\$GITHUB_SHA"/);
  assert.doesNotMatch(launcher.split('env -i')[1].split('bash "\$trusted')[0], /GH_TOKEN|GITHUB_TOKEN|GITHUB_OUTPUT|secrets[.]/);
});
