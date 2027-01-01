import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

// Temporary validation bridge until the separately authorized CI lane directly
// executes test:data. Never install a package or select an app database here.
// Intentional suite additions/removals must reconcile this reviewed inventory
// and case total, not bypass the gate. See the Delivery 03 preflight receipt.
const root = fileURLToPath(new URL('../../', import.meta.url));
const dataDir = join(root, 'tests', 'data');
const requiredFiles = Object.freeze([
  "account-close-failure-fixture.test.ts",
  "account-detail-layout.test.ts",
  "account-detail.test.ts",
  "account-interruption-fixture.test.ts",
  "account-journal-migrations.test.ts",
  "account-native-response-loss-fixture.test.ts",
  "account-overview.test.ts",
  "account-postcommit-fixture.test.ts",
  "account-presentation-continuity.test.ts",
  "account-safety-fixture.test.ts",
  "account-storage-startup.test.ts",
  "account-upgrade.test.ts",
  "accounts-journal-root.test.ts",
  "accounts-root.test.ts",
  "atomic-maintenance-receipt.test.ts",
  "sqlite-maintenance-receipt.test.ts",
  "bank-lifecycle-journal.test.ts",
  "bank-lifecycle-migrations.test.ts",
  "bank-lifecycle-repository.test.ts",
  "cash-account.test.ts",
  "cash-journal.test.ts",
  "cash-lifecycle.test.ts",
  "cash-list-controller.test.ts",
  "cash-process-recovery.test.ts",
  "cash-runtime.test.ts",
  "cash-save-controller.test.ts",
  "cloud-backup-coordinator.test.ts",
  "credit-card-journal.test.ts",
  "credit-card-migrations.test.ts",
  "credit-card-opening-editor.test.ts",
  "credit-card-repository.test.ts",
  "credit-card-storage-evidence.test.ts",
  "currency-readiness.test.ts",
  "device-reminder-context.test.ts",
  "expo-driver.test.ts",
  "expo-payment-reminder-port.test.ts",
  "investment-migrations.test.ts",
  "isolated-account-upgrade-orchestrator.test.ts",
  "loan-migrations.test.ts",
  "local-backup.test.ts",
  "data-management.test.ts",
  "final-data-backup.test.ts",
  "fresh-v13-startup.test.ts",
  "maintenance-coordinator.test.ts",
  "maintenance-isolation.test.ts",
  "maintenance-identity-v13.test.ts",
  "contents-reset.test.ts",
  "complete-reset.test.ts",
  "complete-reset-settlement.test.ts",
  "reset-ui-integration.test.ts",
  "reset-hold.test.ts",
  "native-backup-file-adapter.test.ts",
  "native-installation-identity.test.ts",
  "native-maintenance-notifications.test.ts",
  "native-maintenance-preferences.test.ts",
  "native-database.test.ts",
  "native-payment-reminder-scheduler.test.ts",
  "native-v10-account-navigation.test.ts",
  "outstanding-card-migrations.test.ts",
  "owned-v12-maintenance.test.ts",
  "owned-v12-reset-integration.test.ts",
  "payment-reminder-editor-admission.test.ts",
  "payment-reminder-repository.test.ts",
  "payment-reminder-scheduler.test.ts",
  "payment-reminder-service.test.ts",
  "secure-store-fixture.test.ts",
  "shared-account-journal.test.ts",
  "shared-account-runtime.test.ts",
  "shared-cash-journal.test.ts",
  "shared-v10-account-runtime.test.ts",
  "shared-v10-investment-journal.test.ts",
  "shared-v11-reminders.test.ts",
  "shared-v12-owner.test.ts",
  "shared-v4-account-journal.test.ts",
  "shared-v6-account-journal.test.ts",
  "shared-v6-account-runtime.test.ts",
  "shared-v7-account-journal.test.ts",
  "shared-v7-account-runtime.test.ts",
  "shared-v8-account-runtime.test.ts",
  "shared-v8-wallet-journal.test.ts",
  "shared-v8-wallet-reminders.test.ts",
  "shared-v9-account-runtime.test.ts",
  "shared-v9-loan-journal.test.ts",
  "sqlcipher-capability.test.ts",
  "sqlcipher-file-fixture.test.ts",
  "sqlite-smoke.test.ts",
  "sqlite.test.ts",
  "synthetic-accounts-owner.test.ts",
  "v10-runtime-admission.test.ts",
  "v2-backup-contract.test.ts",
  "v2-recovery.test.ts",
  "protected-backup-custody.test.ts",
  "durable-cloud-journal.test.ts",
  "backup-hardening.test.ts",
  "google-drive-authorization.test.ts",
  "google-drive-provider.test.ts",
  "native-google-sdk.test.ts",
  "native-backup-restart.test.ts",
  "v2-native-artifacts.test.ts",
  "v13-reset-compatibility.test.ts",
  "backup-lifecycle-status.test.ts",
  "backup-owner-lifecycle.test.ts",
  "native-backup-genesis.test.ts",
  "native-framework-genesis-boundary.test.ts"
]);
// Keep all 1,437 delivered cases in the same 104 files. The six new PR48
// checks must each pass exactly once, in addition to the aggregate TAP gate.
const scopedCases = Object.freeze([
  'selected product Contents Reset lifecycle: expo-contents',
  'selected product Contents Reset lifecycle: expo-owner-lost',
  'selected product Contents Reset lifecycle: expo-recovery',
  'only the verified GO host and an issued reviewed preview can request the Contents capability',
  'Android Go passes the native scoped URI to SQLite and verifies the canonical main file',
  'iOS Go never changes the existing SQLite default to a different experience',
]);
const expectedCases = 1437 + scopedCases.length;
const totalKeys = ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo'];

function verifyInventory(actual, expected = requiredFiles) {
  assert.deepEqual([...actual].sort(), [...expected].sort(), 'Data test inventory changed: reconcile ownership and expected cases');
}

function verifyResult(result, expected = expectedCases) {
  if (result.error) throw result.error;
  assert.equal(result.signal, null, 'Data test runner terminated: ' + result.signal);
  assert.equal(result.status, 0, 'Data suite failed:\n' + result.stdout + '\n' + result.stderr);
  assert.equal(typeof result.stdout, 'string', 'Missing Data TAP output');
  const totals = Object.fromEntries(totalKeys.map(key => {
    const matches = [...result.stdout.matchAll(new RegExp('^# ' + key + ' (\\d+)\\r?$', 'gm'))];
    assert.equal(matches.length, 1, 'Missing or ambiguous Data TAP total: ' + key);
    const value = Number(matches[0][1]);
    assert.ok(Number.isSafeInteger(value), 'Invalid Data TAP total: ' + key);
    return [key, value];
  }));
  assert.equal(totals.tests, expected, 'Data case total changed: reconcile coverage before accepting');
  assert.equal(totals.pass, totals.tests, 'Every Data case must pass');
  for (const key of ['fail', 'cancelled', 'skipped', 'todo']) assert.equal(totals[key], 0, 'Unexpected Data ' + key);
  return totals;
}

test('Account Data: execute the full owned TypeScript data suite', { timeout: 330_000 }, () => {
  const entries = readdirSync(dataDir, { withFileTypes: true }).filter(entry => entry.name.endsWith('.test.ts'));
  for (const entry of entries) assert.ok(entry.isFile(), 'Data test must be a regular file: ' + entry.name);
  const names = entries.map(entry => entry.name).sort();
  verifyInventory(names);
  const files = names.map(name => join(dataDir, name));

  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(process.execPath, ['--import', 'tsx', '--test', '--test-reporter=tap', ...files], {
    cwd: root, env, encoding: 'utf8', timeout: 300_000, killSignal: 'SIGKILL', maxBuffer: 16 * 1024 * 1024,
  });
  const totals = verifyResult(result);
  const passed = [...result.stdout.matchAll(/^ok \d+ - (.+)$/gm)].map(match => match[1]);
  for (const name of scopedCases) {
    assert.equal(passed.filter(value => value === name).length, 1, 'Missing or duplicate scoped Reset case: ' + name);
  }
  console.log('Account Data suite: files=' + files.length + ' ' + totalKeys.map(key => key + '=' + totals[key]).join(' '));
});

test('Account Data bridge: reject missing inventory, child errors and incomplete or nonpassing TAP', () => {
  const ok = '# tests 2\n# pass 2\n# fail 0\n# cancelled 0\n# skipped 0\n# todo 0\n';
  const success = { signal: null, status: 0, stdout: ok, stderr: '' };
  assert.deepEqual(verifyResult(success, 2), { tests: 2, pass: 2, fail: 0, cancelled: 0, skipped: 0, todo: 0 });
  assert.doesNotThrow(() => verifyInventory(['b.test.ts', 'a.test.ts'], ['a.test.ts', 'b.test.ts']));
  for (const names of [[], ['a.test.ts'], ['a.test.ts', 'a.test.ts'], ['a.test.ts', 'b.test.ts', 'extra.test.ts']]) {
    assert.throws(() => verifyInventory(names, ['a.test.ts', 'b.test.ts']));
  }
  for (const result of [
    { ...success, error: new Error('ETIMEDOUT') },
    { ...success, error: new Error('ENOBUFS') },
    { ...success, signal: 'SIGKILL', status: null },
    { ...success, status: 1 },
    { ...success, stdout: null },
    { ...success, stdout: '' },
    { ...success, stdout: ok + '# tests 2\n' },
    { ...success, stdout: ok.replace('# tests 2', '# tests 1') },
    { ...success, stdout: ok.replace('# pass 2', '# pass 1') },
    { ...success, stdout: ok.replace('# fail 0', '# fail 1') },
    { ...success, stdout: ok.replace('# cancelled 0', '# cancelled 1') },
    { ...success, stdout: ok.replace('# skipped 0', '# skipped 1') },
    { ...success, stdout: ok.replace('# todo 0', '# todo 1') },
    { ...success, stdout: ok.replace('# tests 2', '# tests 9007199254740992') },
  ]) assert.throws(() => verifyResult(result, 2));
});
