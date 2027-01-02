import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, chownSync, cpSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const script = fileURLToPath(new URL('../../scripts/native/release-graph-attestation.py', import.meta.url));
const workflow = readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml', import.meta.url), 'utf8');
const head = 'a'.repeat(40), tree = 'b'.repeat(40), lock = 'c'.repeat(64), main = head, artifact = 'e'.repeat(64);
const expected = ['--head', head, '--tree', tree, '--lock', lock, '--artifact', artifact, '--orchestration', main,
  '--run', '12345', '--attempt', '1', '--toolchain', 'node24.22.3-npm11.19.1-jdk21-android37-gradle9.4.1',
  '--context', 'google-backup-dev:android:build:main:ephemeral'];
const clean = 'releaseRuntimeClasspath - Runtime classpath of compilation release.\n+--- project :expo\nBUILD SUCCESSFUL in 7s\n';
const python = (...args) => spawnSync('python3', ['-B', script, ...args], { encoding: 'utf8', timeout: 5000,
  env: { ...process.env, GITHUB_REPOSITORY: 'im-tnyx/TK-Money',
    GITHUB_REPOSITORY_ID: '1475367706', GITHUB_REPOSITORY_OWNER_ID: '271889561' } });
const launcherPath = fileURLToPath(new URL('../../scripts/native/run-isolated-google-release-attestation.sh', import.meta.url));

function create(graph = clean) {
  const dir = mkdtempSync(join(tmpdir(), 'tanik-attest-'));
  const graphPath = join(dir, 'graph.log'), output = join(dir, 'output');
  writeFileSync(graphPath, graph);
  const made = python('create', '--graph', graphPath, '--output', output, ...expected);
  const fields = Object.fromEntries((made.status === 0 ? readFileSync(output, 'utf8') : '')
    .trim().split(/\r?\n/).filter(Boolean).map(line => line.split(/=(.*)/s).slice(0, 2)));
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
    'releaseRuntimeClasspath\nBUILD FAILED\n', 'releaseRuntimeClasspath\nBUILD SUCCESSFUL\n',
    clean + 'some:other:2 FAILED\n', clean + clean, clean + 'some:other:3 (n)\n',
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
  const forged = create(clean.replace('7s', '1s'));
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
  const launcher = readFileSync(launcherPath, 'utf8');
  assert.doesNotMatch(launcher, /sudo chown -R root:root "\$trusted"|sudo chmod -R a-w "\$trusted"/);
  assert.match(launcher, /chmod 711 "\$scratch"/);
  assert.match(launcher, /sudo chown -R "\$build_user:\$build_user" "\$isolated_source"/);
  assert.match(launcher, /sudo -u "\$build_user" test ! -w "\$trusted_git"/);
  assert.match(launcher, /sudo -u "\$build_user" test ! -w "\$GITHUB_OUTPUT"/);
  assert.match(launcher, /sudo -u "\$build_user" env -i/);
  assert.match(launcher, /RUNNER_TEMP="\$scratch\/tmp"/);
  assert.match(launcher, /> "\$graph"/);
  assert.match(launcher, /sudo pkill -KILL -u "\$build_user"/);
  assert.match(launcher, /sudo pgrep -u "\$build_user"/);
  assert.match(launcher, /if \(\( remaining != 1 \)\)/);
  assert.match(launcher, /sudo chown -h -- "\$runner_uid:\$runner_gid" "\$isolated_source"/);
  assert.match(launcher, /chmod 700 -- "\$isolated_source"/);
  assert.ok(launcher.indexOf('sudo pgrep -u "$build_user"') < launcher.indexOf('sudo chown -h -- "$runner_uid:$runner_gid" "$isolated_source"'));
  assert.ok(launcher.indexOf('sudo chown -h -- "$runner_uid:$runner_gid" "$isolated_source"') < launcher.indexOf('verify_isolated_source "$trusted_git" "$isolated_source"'));
  assert.doesNotMatch(launcher, /sudo chown -R "\$runner_uid:\$runner_gid"|chmod -R|safe[.]directory=\*/);
  assert.match(launcher, /trap cleanup_measurement EXIT/);
  assert.match(launcher, /verify_isolated_source "\$trusted_git" "\$isolated_source"/);
  assert.match(launcher, /test "\$head" = "\$GITHUB_SHA"/);
  assert.doesNotMatch(launcher.split('env -i')[1].split('bash "\$trusted')[0], /GH_TOKEN|GITHUB_TOKEN|GITHUB_OUTPUT|secrets[.]/);
});

test('runner-owned Git metadata verifies isolated source despite foreign checkout ownership', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tanik-attest-owner-'));
  const source = join(dir, 'source'), trusted = join(dir, 'trusted');
  const git = (...args) => spawnSync('git', args, { cwd: source, encoding: 'utf8' });
  try {
    mkdirSync(source, { mode: 0o700 }); mkdirSync(trusted);
    assert.equal(git('init', '-q', '-b', 'main').status, 0);
    assert.equal(git('config', 'user.name', 'Synthetic Fixture').status, 0);
    assert.equal(git('config', 'user.email', 'fixture@example.invalid').status, 0);
    writeFileSync(join(source, 'package-lock.json'), '{}\n');
    writeFileSync(join(source, 'tracked.txt'), 'trusted\n');
    mkdirSync(join(source, 'sub'));
    const nested = join(source, 'sub', 'nested.txt');
    writeFileSync(nested, 'nested\n');
    assert.equal(git('add', '.').status, 0);
    assert.equal(git('-c', 'commit.gpgsign=false', 'commit', '-qm', 'fixture').status, 0);
    const head = git('rev-parse', 'HEAD').stdout.trim();
    const tree = git('rev-parse', 'HEAD^{tree}').stdout.trim();
    const lock = createHash('sha256').update('{}\n').digest('hex');
    cpSync(join(source, '.git'), join(trusted, '.git'), { recursive: true });
    const args = ['--verify-isolated-source', join(trusted, '.git'), source, head, tree, lock];
    const run = (...a) => spawnSync('bash', [launcherPath, ...a], { encoding: 'utf8' });
    const gitHome = join(dir, 'git-home');
    mkdirSync(gitHome);
    const unsafeGlobal = join(dir, 'unsafe-global.gitconfig');
    writeFileSync(unsafeGlobal, '[safe]\n\tdirectory = *\n');
    // Git's ownership probe must not inherit Actions or host safe.directory settings.
    const foreignEnv = inherited => ({
      PATH: inherited.PATH, HOME: gitHome, GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: '/dev/null', GIT_TEST_ASSUME_DIFFERENT_OWNER: '1',
    });
    for (const inherited of [process.env,
      { ...process.env, GIT_CONFIG_GLOBAL: unsafeGlobal },
      { ...process.env, GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'safe.directory', GIT_CONFIG_VALUE_0: '*' }]) {
      const foreign = spawnSync('git', ['-C', source, 'rev-parse', 'HEAD'],
        { encoding: 'utf8', env: foreignEnv(inherited) });
      assert.equal(foreign.status, 128);
      assert.match(foreign.stderr, /dubious ownership/);
    }
    const explicitlyTrusted = spawnSync('git', ['-c', `safe.directory=${source}`, '-C', source, 'rev-parse', 'HEAD'],
      { encoding: 'utf8', env: foreignEnv(process.env) });
    assert.equal(explicitlyTrusted.status, 0);
    assert.equal(explicitlyTrusted.stdout.trim(), head);
    const trustedIndex = readFileSync(join(trusted, '.git', 'index'));
    assert.equal(run(...args).status, 0);
    assert.deepEqual(readFileSync(join(trusted, '.git', 'index')), trustedIndex);
    chmodSync(source, 0o755);
    assert.equal(run(...args).status, 1, 'a handoff with a public root is incomplete');
    chmodSync(source, 0o000);
    assert.notEqual(run(...args).status, 0, 'kernel traversal denial must reject verification');
    chmodSync(source, 0o700);
    assert.equal(run(...args).status, 0, 'access restoration permits trusted verification');
    chmodSync(join(source, 'package-lock.json'), 0o000);
    assert.notEqual(run(...args).status, 0, 'unreadable lockfile must fail closed');
    chmodSync(join(source, 'package-lock.json'), 0o600);
    assert.equal(run(...args).status, 0);
    assert.notEqual(run(...args.slice(0, 3), 'f'.repeat(40), tree, lock).status, 0);
    assert.notEqual(run(...args.slice(0, 4), 'f'.repeat(40), lock).status, 0);
    assert.notEqual(run(...args.slice(0, 5), 'f'.repeat(64)).status, 0);
    writeFileSync(join(source, 'tracked.txt'), 'mutated\n');
    assert.notEqual(run(...args).status, 0, 'tracked source mutation must fail');
    writeFileSync(join(source, 'tracked.txt'), 'trusted\n');
    chmodSync(join(source, 'sub'), 0o000);
    assert.equal(run(...args).status, 1, 'untraversable tracked directory must fail');
    chmodSync(join(source, 'sub'), 0o700);
    chmodSync(nested, 0o000);
    assert.equal(run(...args).status, 1, 'unreadable child must fail');
    chmodSync(nested, 0o600);
    rmSync(nested);
    assert.equal(run(...args).status, 1, 'missing child must fail');
    writeFileSync(nested, 'nested\n');
    assert.equal(run(...args).status, 0, 'restored children must verify');

    // Simulate a Git diagnostic independently of kernel permissions and Git version.
    const bin = join(dir, 'bin');
    mkdirSync(bin);
    writeFileSync(join(bin, 'git'), `#!/bin/bash
export PATH="\${PATH#*:}"
if [[ "$3" == "$FIXTURE_COMMAND" ]]; then
  [[ "$FIXTURE_FAILURE" == exit ]] && exit 17
  printf 'synthetic diagnostic\\n' >&2
fi
exec git "$@"
`, { mode: 0o700 });
    for (const command of ['rev-parse', 'read-tree', 'status', 'diff-index']) {
      for (const failure of ['exit', 'diagnostic']) {
        const result = spawnSync('bash', [launcherPath, ...args], { encoding: 'utf8',
          env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, FIXTURE_COMMAND: command, FIXTURE_FAILURE: failure } });
        assert.equal(result.status, 1, `${command} ${failure} must reject`);
        assert.equal(result.stdout, '');
      }
    }
    assert.deepEqual(readFileSync(join(trusted, '.git', 'index')), trustedIndex);
    const moved = join(dir, 'moved'); renameSync(source, moved); symlinkSync(moved, source);
    assert.notEqual(run(...args).status, 0, 'source path substitution must fail');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// Opt in only in a disposable Linux container. Drop privileges for every Git,
// worker and verifier process. No sudo, host accounts or credentials are needed.
test('two non-root UIDs must hand back a readable, unchanged tracked tree',
  { skip: process.env.TANIK_TEST_TWO_UIDS !== '1' }, () => {
    assert.equal(process.platform, 'linux');
    assert.equal(process.getuid(), 0, 'the fixture needs uid switching inside its container');
    const runner = 1001, worker = 999;
    const dir = mkdtempSync(join(tmpdir(), 'tanik-two-uids-'));
    const source = join(dir, 'source'), sub = join(source, 'sub');
    const as = (uid, command, args, expectedStatus = 0) => {
      const result = spawnSync(command, args, { cwd: dir, uid, gid: uid, encoding: 'utf8', timeout: 5000,
        env: { PATH: process.env.PATH, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null' } });
      assert.equal(result.status, expectedStatus, result.stderr || command);
      return result.stdout.trim();
    };
    try {
      chownSync(dir, runner, runner);
      chmodSync(dir, 0o711);
      const git = (...args) => as(runner, 'git', ['-C', 'trusted', ...args]);
      as(runner, 'bash', ['-ec',
        'mkdir -p trusted/sub; echo "{}" > trusted/package-lock.json; echo original > trusted/sub/nested.txt']);
      git('init', '-q', '-b', 'main');
      git('add', '.');
      git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', 'commit', '-qm', 'fixture');
      as(runner, 'git', ['clone', '-q', '--no-hardlinks', 'trusted', 'source']);
      const args = [launcherPath, '--verify-isolated-source', join(dir, 'trusted', '.git'), source,
        git('rev-parse', 'HEAD'), git('rev-parse', 'HEAD^{tree}'), createHash('sha256').update('{}\n').digest('hex')];
      const verify = status => assert.equal(as(runner, 'bash', args, status), '');
      chmodSync(source, 0o700);
      for (const path of [sub, join(sub, 'nested.txt'), join(source, 'package-lock.json')]) {
        chownSync(path, worker, worker);
      }
      for (const [change, restoredStatus] of [
        ['echo original > sub/nested.txt', 0],
        ['echo modified > sub/nested.txt', 1],
        ['rm sub/nested.txt', 1],
      ]) {
        chownSync(source, worker, worker);
        as(worker, 'bash', ['-ec', `cd source; chmod 755 sub; ${change}; chmod 700 sub`]);
        verify(1); // Parent cannot verify before reclaiming the checkout root.
        chownSync(source, runner, runner);
        verify(1); // Reclaiming just the root must not hide an unreadable child.
        chmodSync(sub, 0o755);
        verify(restoredStatus);
      }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
