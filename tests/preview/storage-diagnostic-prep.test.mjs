import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { prepareStorageDiagnostic } from '../../scripts/native/prepare-storage-diagnostic.mjs';

const sources = ['tests/native/sqlcipher-capability.ts', 'tests/native/sqlcipher-file-fixture.ts', 'tests/native/secure-store-fixture.ts', 'tests/native/account-safety-fixture.ts', 'tests/native/account-interruption-fixture.ts', 'tests/native/account-postcommit-fixture.ts', 'tests/native/account-close-failure-fixture.ts', 'src/data/sqlite/native-database.ts', 'src/data/sqlite/cash-journal-migrations.ts', 'src/data/sqlite/expo-driver.ts', 'src/data/sqlite/database.ts', 'src/data/sqlite/schema.ts', 'scripts/native/storage-diagnostic-entry.tsx.txt'];
function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'tk-diagnostic-prep-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const root = join(dir, 'repo'); mkdirSync(root);
  const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  git('init', '-q');
  const write = (path, data) => { const file = join(root, path); mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, data); };
  for (const path of sources) write(path, 'committed ' + path + '\n');
  const versions = { expo: '58.1.1', react: '19.3.0', 'react-native': '0.88.1', 'expo-sqlite': '58.0.18', 'expo-file-system': '58.0.16', typescript: '6.0.3', '@types/react': '19.3.3', '@types/node': '24.19.4' };
  write('package-lock.json', JSON.stringify({ packages: Object.fromEntries(Object.entries(versions).map(([name, version]) => ['node_modules/' + name, { version }])) }));
  for (const path of ['app.config.js', 'app.json', 'eas.json', 'config/expo-project.json', '.env', 'src/app/index.tsx']) write(path, 'unrelated production fixture\n');
  git('add', '.'); git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'synthetic source');
  return { dir, root, sha: git('rev-parse', 'HEAD'), git, write };
}

test('isolated project copies exact committed allowlist, never the app config or dirty source', t => {
  const f = fixture(t); f.write(sources[0], 'dirty source\n');
  const output = prepareStorageDiagnostic(f.root, f.sha, f.dir);
  const app = JSON.parse(readFileSync(join(output, 'app.json'), 'utf8')).expo;
  const pkg = JSON.parse(readFileSync(join(output, 'package.json'), 'utf8'));
  assert.equal(app.android.package, 'com.tanik.tkstoragediagnostic.s' + f.sha.slice(0, 12));
  assert.equal(app.ios.bundleIdentifier, app.android.package);
  assert.deepEqual(app.updates, { enabled: false });
  assert.deepEqual(app.plugins, [['expo-sqlite', { useSQLCipher: true }], 'expo-secure-store']);
  assert.equal(pkg.dependencies['expo-sqlite'], '58.0.18');
  assert.equal(pkg.dependencies['expo-secure-store'], '58.0.4');
  assert.equal(pkg.dependencies['expo-file-system'], '58.0.16');
  assert.equal(pkg.main, 'index.tsx');
  for (const path of sources.slice(0, -1)) assert.equal(readFileSync(join(output, path), 'utf8'), 'committed ' + path + '\n');
  assert.equal(readFileSync(join(output, 'index.tsx'), 'utf8'), 'committed ' + sources.at(-1) + '\n');
  for (const path of ['.git', '.env', 'eas.json', 'app.config.js', 'config', 'src/app', 'node_modules', 'package-lock.json', 'android', 'ios']) assert.equal(existsSync(join(output, path)), false, path);
  assert.equal(readFileSync(join(f.root, sources[0]), 'utf8'), 'dirty source\n');
  assert.equal(f.git('status', '--short'), 'M ' + sources[0]);
  assert.notEqual(prepareStorageDiagnostic(f.root, f.sha, f.dir), output);
});

test('requires exact current commit and scratch outside the repository', t => {
  const f = fixture(t);
  for (const sha of ['main', 'abc', '0'.repeat(40)]) assert.throws(() => prepareStorageDiagnostic(f.root, sha, f.dir), /admission blocked/);
  assert.throws(() => prepareStorageDiagnostic(f.root, f.sha, f.root), /admission blocked/);
});

test('missing committed inputs block before project creation', t => {
  const f = fixture(t);
  f.git('rm', sources[1]); f.git('-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', 'commit', '-qm', 'remove synthetic input');
  assert.throws(() => prepareStorageDiagnostic(f.root, f.git('rev-parse', 'HEAD'), f.dir));
});

test('diagnostic APK build and verification require exactly the two reviewed native architectures', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/storage-diagnostic-apk.yml', import.meta.url), 'utf8');
  assert.match(workflow, /-PreactNativeArchitectures=arm64-v8a,x86_64 --console=plain/);
  assert.match(workflow, /expected = \{"arm64-v8a", "x86_64"\}/);
  assert.match(workflow, /required_libraries = \{"libreactnative\.so", "libhermesvm\.so", "libexpo-sqlite\.so"\}/);
  assert.match(workflow, /set\(reported\) != expected/);
  assert.match(workflow, /if abis != expected:/);
  assert.match(workflow, /if entry not in libraries or apk\.getinfo\(entry\)\.file_size == 0:/);
  assert.match(workflow, /ABI: arm64-v8a,x86_64\\nNode:/);
  assert.match(workflow, /digest\(apk\.read\("assets\/index\.android\.bundle"\)\) != digest\(source\)/);
});

test('dual-ABI diagnostic remains an owner-triggered isolated debug build, not a product or release workflow', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/storage-diagnostic-apk.yml', import.meta.url), 'utf8');
  assert.match(workflow, /types: \[labeled\]/);
  assert.match(workflow, /github\.actor == 'im-tnyx' && github\.triggering_actor == 'im-tnyx'/);
  assert.match(workflow, /github\.event\.label\.name == 'storage-diagnostic-apk'/);
  assert.match(workflow, /github\.event\.pull_request\.number == 31/);
  assert.match(workflow, /github\.event\.pull_request\.head\.repo\.full_name == github\.repository/);
  assert.match(workflow, /github\.event\.pull_request\.head\.ref == 'feat\/finance-domain-foundation'/);
  assert.match(workflow, /permissions:\n  contents: read/);
  assert.match(workflow, /persist-credentials: false/);
  assert.match(workflow, /:app:assembleDebug/);
  assert.match(workflow, /apksigner" verify --verbose --print-certs/);
  assert.match(workflow, /sha256sum tk-storage-diagnostic\.apk package-lock\.json > SHA256SUMS/);
  assert.doesNotMatch(workflow, /pull_request_target|assembleRelease|secrets\./);
});

test('interruption controls remain isolated and hold the diagnostic UI at the external termination boundary', () => {
  const entry = readFileSync(new URL('../../scripts/native/storage-diagnostic-entry.tsx.txt', import.meta.url), 'utf8');
  assert.match(entry, /Application\.applicationId === DIAGNOSTIC_ID/);
  assert.match(entry, /const interruption = createAccountInterruptionSession\(/);
  assert.match(entry, /reserveAccountInterruptionScratch\(accountScratchAccess\)/);
  assert.match(entry, /locateAccountInterruptionScratch\(accountScratchAccess\)/);
  assert.match(entry, /value\.status === 'ready' && label === 'Interruption arm'/);
  assert.match(entry, /finally \{ if \(!holdForInterruption\) \{ active\.current = false; setBusy\(false\); \} \}/);
  assert.match(entry, /if \(!allowed \|\| active\.current \|\| interruptionAttempted\.current\) return/);
  assert.match(entry, /Inspect Account interruption after process termination" disabled=\{!allowed \|\| busy \|\| interruptionStarted\}/);
});

test('post-commit diagnostic has separate fixed scratch, module hold and assertion evidence', () => {
  const entry = readFileSync(new URL('../../scripts/native/storage-diagnostic-entry.tsx.txt', import.meta.url), 'utf8');
  assert.match(entry, /const postCommit = createAccountPostCommitSession\(/);
  assert.match(entry, /reserveAccountPostCommitScratch\(accountScratchAccess\)/);
  assert.match(entry, /locateAccountPostCommitScratch\(accountScratchAccess\)/);
  assert.match(entry, /useState\(interruptionHeld\)/);
  assert.match(entry, /if \(!allowed \|\| active\.current \|\| interruptionHeld\) return/);
  assert.match(entry, /value\.status === 'ready' && label === 'Post-commit arm'/);
  assert.match(entry, /if \(holdForInterruption\) interruptionHeld = true/);
  assert.match(entry, /void run\('Post-commit arm', postCommit\.arm\)/);
  assert.match(entry, /void run\('Post-commit recovery', postCommit\.inspect\)/);
  assert.match(entry, /value\.status === 'pass' && value\.assertions/);
});

test('native close diagnostic has a dedicated scratch and holds all controls on any arm outcome', () => {
  const entry = readFileSync(new URL('../../scripts/native/storage-diagnostic-entry.tsx.txt', import.meta.url), 'utf8');
  assert.match(entry, /const closeFailure = createAccountCloseFailureSession\(/);
  assert.match(entry, /reserveAccountCloseFailureScratch\(accountScratchAccess\)/);
  assert.match(entry, /locateAccountCloseFailureScratch\(accountScratchAccess\)/);
  assert.match(entry, /let holdForInterruption = label === 'Close failure arm';\s*if \(holdForInterruption\) interruptionHeld = true;/);
  assert.match(entry, /holdForInterruption = holdForInterruption \|\| \(value\.status === 'ready'/);
  assert.match(entry, /void run\('Close failure arm', closeFailure\.arm\)/);
  assert.match(entry, /void run\('Close failure recovery', closeFailure\.inspect\)/);
  assert.match(entry, /label\.startsWith\('Close failure'\) && value\.assertions/);
  const controls = entry.match(/<(?:Button|Switch)\b[^>]*disabled=\{[^}]+\}/g) ?? [];
  assert.equal(controls.length, 13);
  for (const control of controls) assert.match(control, /disabled=\{!allowed \|\| busy/);
  const source = readFileSync(new URL('../../tests/native/account-close-failure-fixture.ts', import.meta.url), 'utf8');
  assert.match(source, /finalizeUnusedStatementsBeforeClosing: false/);
  assert.match(source, /createExpoSqliteOpener\(/);
  assert.match(source, /createProcessExclusiveConnectionOpener\(raw,/);
  assert.match(source, /await target\.prepareAsync\(/);
  assert.match(source, /held\.push\(runtime\)/);
  assert.match(source, /held\.push\(writer\)/);
  assert.match(source, /counts\.closes\+\+;\s*requireState\(!closeAttempted\);\s*closeAttempted = true;\s*try \{ await native\.closeAsync\(\); \}/);
  assert.match(source, /counts\.operations\+\+; requireState\(!closeAttempted\);/);
  assert.doesNotMatch(source, /\.finalizeAsync\(|SYNTHETIC_CASH_DATABASE_NAME|createReservedSyntheticConnectionOpener/);
});
