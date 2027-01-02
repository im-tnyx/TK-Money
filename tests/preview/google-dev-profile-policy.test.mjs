import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { requireBuildProfile, requireDedicatedCertificate, DEVELOPMENT_CERTIFICATE } from '../../scripts/native/google-dev-profile-policy.mjs';

const head = 'a'.repeat(40), base = 'b'.repeat(40), tree = 'c'.repeat(40);
const env = Object.freeze({ QA_BUILD_PROFILE: 'google-backup-dev', QA_EXPECTED_SHA: head,
  GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main', GITHUB_ACTOR: 'im-tnyx',
  GITHUB_TRIGGERING_ACTOR: 'im-tnyx', GITHUB_RUN_ATTEMPT: '1', GITHUB_REPOSITORY: 'im-tnyx/TK-Money', GITHUB_SHA: head,
  GITHUB_REPOSITORY_ID: '1475367706', GITHUB_REPOSITORY_OWNER_ID: '271889561', GITHUB_ACTOR_ID: '271889561' });
const selected = Object.freeze({ source: 'main', platform: 'android', mode: 'build', signing: 'ephemeral',
  prNumber: '', head, base: head });
const api = path => path === 'git/commits/' + head ? { sha: head, tree: { sha: tree } } : null;

test('default standard QA profile preserves existing input combinations without metadata calls', () => {
  assert.deepEqual(requireBuildProfile({ QA_BUILD_PROFILE: 'standard-qa' }, {}, () => { throw Error('unexpected'); }),
    { profile: 'standard-qa', tree: '' });
});
test('fresh main is checked immediately before protected Google signing and delivery', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml', import.meta.url), 'utf8');
  const job = workflow.split(/^  google_sign:/m)[1];
  const steps = job.split(/^      - name: /m);
  for (const action of ['Sign with retained dedicated development identity','Upload ciphertext and public evidence only']) {
    const index = steps.findIndex(step=>step.startsWith(action));
    assert.ok(index>0);
    const check = steps[index-1];
    assert.ok(check.includes('git -c credential.helper= -c http.followRedirects=false ls-remote --exit-code --refs "https://github.com/$GITHUB_REPOSITORY.git" refs/heads/main'));
    assert.ok(check.includes('test "$current" = "$GITHUB_SHA"'));
    assert.doesNotMatch(check,/secrets\.|GH_TOKEN/);
  }
});
test('development profile requires exact trusted main source and Git tree', () => {
  assert.deepEqual(requireBuildProfile(env, selected, api), { profile: 'google-backup-dev', tree });
});
test('unsupported profiles and combinations fail closed', () => {
  for (const profile of ['', 'release', 'Google-Backup-Dev'])
    assert.throws(() => requireBuildProfile({ ...env, QA_BUILD_PROFILE: profile }, selected, api));
  for (const patch of [{ source: 'pr', prNumber: '47', base }, { platform: 'ios' }, { mode: 'release' },
    { signing: 'persistent-test' }, { prNumber: '47' }, { head: 'd'.repeat(40) }, {base}])
    assert.throws(() => requireBuildProfile(env, { ...selected, ...patch }, api));
});
test('Google development denies an empty or missing SHA even on current main', () => {
  for (const value of ['',undefined]) {
    let called = false;
    assert.throws(() => requireBuildProfile({ ...env, QA_EXPECTED_SHA: value }, selected,
      (...args) => { called = true; return api(...args); }), /exact trusted main/);
    assert.equal(called, false);
  }
});
test('stale SHA, PR source and altered tree fail closed', () => {
  assert.throws(() => requireBuildProfile({ ...env, QA_EXPECTED_SHA: base }, selected, api));
  assert.throws(() => requireBuildProfile({ ...env, GITHUB_SHA: base }, selected, api));
  assert.throws(() => requireBuildProfile(env, { ...selected, source: 'pr', prNumber: '47' }, api));
  assert.throws(() => requireBuildProfile(env, selected,
    () => ({ sha: head, tree: { sha: 'invalid' } })));
});
test('unauthorized actor, ref, event and replay fail closed', () => {
  for (const patch of [{ GITHUB_ACTOR: 'other' }, { GITHUB_TRIGGERING_ACTOR: 'other' },
    { GITHUB_REF: 'refs/heads/feat/data-backup-local' }, { GITHUB_EVENT_NAME: 'push' },
    { GITHUB_RUN_ATTEMPT: '2' }])
    assert.throws(() => requireBuildProfile({ ...env, ...patch }, selected, api));
});
test('dedicated certificate check rejects altered certificate bytes and extra signers', () => {
  const report = `Number of signers: 1\nVerified using v1 scheme (JAR signing): false\nVerified using v3 scheme (APK Signature Scheme v3): false\nVerified using v2 scheme (APK Signature Scheme v2): true\nV2 Signer: certificate SHA-1 digest: ${DEVELOPMENT_CERTIFICATE.sha1}\nV2 Signer: certificate SHA-256 digest: ${DEVELOPMENT_CERTIFICATE.sha256}\n`;
  assert.deepEqual(requireDedicatedCertificate(report), DEVELOPMENT_CERTIFICATE);
  assert.throws(() => requireDedicatedCertificate(report.replace('signers: 1', 'signers: 2')));
  assert.throws(() => requireDedicatedCertificate(report.replace('v3): false', 'v3): true')));
  assert.throws(() => requireDedicatedCertificate(report + 'Verified using v3.1 scheme (APK Signature Scheme v3.1): true\n'));
  assert.throws(() => requireDedicatedCertificate(report.replace(DEVELOPMENT_CERTIFICATE.sha1, 'f'.repeat(40))));
  assert.throws(() => requireDedicatedCertificate(report.replace(DEVELOPMENT_CERTIFICATE.sha256, 'f'.repeat(64))));
  assert.throws(() => requireDedicatedCertificate(report + `V2 Signer: certificate SHA-256 digest: ${DEVELOPMENT_CERTIFICATE.sha256}\n`));
  assert.throws(() => requireDedicatedCertificate(report.replace('): true', '): false')));
});
test('existing workflow remains manual with standard QA default and gated legacy jobs', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml', import.meta.url), 'utf8');
  assert.match(workflow, /workflow_dispatch:/);
  assert.match(workflow, /options: \[standard-qa, google-backup-dev\]/);
  assert.match(workflow, /default: standard-qa/);
  assert.match(workflow, /needs\.admit\.outputs\.profile == 'standard-qa'/);
  assert.doesNotMatch(workflow, /^\s{2}(?:push|pull_request|schedule):/m);
});
test('development APK is built without secrets and only ciphertext reaches public artifacts', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml', import.meta.url), 'utf8');
  const prepare = workflow.split(/^  google_prepare:/m)[1]?.split(/^  google_sign:/m)[0];
  const sign = workflow.split(/^  google_sign:/m)[1];
  assert.ok(prepare && sign);
  assert.doesNotMatch(prepare, /\$\{\{ secrets\./);
  assert.match(sign, /environment: mobile-development-signing/);
  assert.match(sign, /TANIK_DEV_SIGNING_ENABLED/);
  assert.match(sign, /ref: \$\{\{ github\.sha \}\}/);
  assert.match(sign, /needs\.google_prepare\.outputs\.artifact_id/);
  assert.match(sign, /--dedicated/);
  for (const section of [prepare, sign]) {
    const uploads = [...section.matchAll(/uses: actions\/upload-artifact@[^\n]+[\s\S]*?path: \|([\s\S]*?)if-no-files-found:/g)];
    assert.equal(uploads.length, 1);
    assert.doesNotMatch(uploads[0][1], /\/Tanik-debug\.apk\s|\/tanik-google-final\.apk\s/);
    assert.match(uploads[0][1], /\.cms/);
  }
});

test('selected PR build cannot write trusted transport or run with Actions credentials', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml', import.meta.url), 'utf8');
  const prepare = workflow.split(/^  google_prepare:/m)[1]?.split(/^  google_sign:/m)[0];
  const launcher = readFileSync(new URL('../../scripts/native/run-isolated-google-dev-build.sh', import.meta.url), 'utf8');
  assert.match(prepare, /bash scripts\/native\/run-isolated-google-dev-build[.]sh/);
  assert.doesNotMatch(launcher, /sudo chown -R root:root "\$trusted"|sudo chmod -R|chown -R .*"\$scratch"/);
  assert.match(launcher, /chmod 711 "\$scratch"/);
  assert.match(launcher, /sudo -u "\$build_user" test ! -w "\$path"/);
  for (const path of ['$trusted_git', '$trusted/scripts/native/verify-google-dev-apk.py',
    '$trusted/scripts/native/google-dev-transport.py', 'GITHUB_OUTPUT', '$ANDROID_HOME', '$JAVA_HOME']) {
    assert.ok(launcher.split('for path in ')[1].split('do\n')[0].includes(path), path);
  }
  assert.match(launcher, /sudo pgrep -u "\$build_user"/);
  assert.match(launcher, /--verify-isolated-source/);
  assert.match(launcher, /test "\$\(stat -c '%U:%h' "\$entry"\)" = "\$build_user:1"/);
  assert.match(launcher, /cmp "\$scratch\/reviewed.json" "\$output\/build-info.json"/);
  assert.ok(launcher.indexOf('sudo pgrep') < launcher.indexOf('sudo chown -h'));
  assert.ok(launcher.indexOf('cmp "$scratch/reviewed.json"') < launcher.indexOf('>> "$GITHUB_OUTPUT"'));
  assert.match(launcher, /sudo -u "\$build_user" env -i/);
  assert.match(launcher, /sudo pkill -KILL -u "\$build_user"/);
  assert.match(launcher, /mv -- "\$source_dir" "\$isolated_source"/);
  assert.match(launcher, /--check-paths "\$isolated_source" "\$output" "\$scratch"/);
  assert.doesNotMatch(launcher.split('env -i')[1].split('bash "\$trusted')[0], /GH_TOKEN|GITHUB_TOKEN|GITHUB_OUTPUT|secrets[.]/);
});

test('isolated launcher and builder require one matching temp root', () => {
  const builder = fileURLToPath(new URL('../../scripts/native/build-google-dev-apk.sh', import.meta.url));
  const root = '/tmp/tanik-google-isolated.fixture';
  const run = (source, output) => spawnSync('bash', [builder, '--check-paths', source, output, root],
    { encoding: 'utf8', timeout: 5000 });
  assert.equal(run(root + '/tanik-mobile-qa-head', root + '/tanik-google-dev-run').status, 0);
  assert.notEqual(run('/tmp/tanik-mobile-qa-head', root + '/tanik-google-dev-run').status, 0);
  assert.notEqual(run(root + '/tanik-mobile-qa-head', '/tmp/tanik-google-dev-run').status, 0);
  assert.notEqual(run(root + '/tanik-mobile-qa-head/../other', root + '/tanik-google-dev-run').status, 0);
  assert.notEqual(run(root + '/tanik-mobile-qa-head', root + '/tanik-google-dev-run/other').status, 0);
});
