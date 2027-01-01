import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(path, 'utf8');

test('V10 development uses a fixed separate reserved filename and the existing exclusive owner', () => {
  const native = read('src/data/sqlite/native-database.ts');
  const candidate = read('src/platform/accounts/native-v10-account-candidate.ts');
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  const routes = ['src/app/(tabs)/account.tsx', 'src/app/add-account.tsx', 'src/app/account-detail.tsx',
    'src/app/(tabs)/more/manage-accounts.tsx'].map(read).join('\n');
  assert.match(native, /SYNTHETIC_CASH_DATABASE_NAME = 'tk-money-c1i-synthetic-cash-v2\.db'/);
  assert.match(native, /SYNTHETIC_V10_DEVELOPMENT_DATABASE_NAME = 'tk-money-development-accounts-v10\.db'/);
  assert.match(native, /location\.name === SYNTHETIC_CASH_DATABASE_NAME \|\| location\.name === SYNTHETIC_V10_DEVELOPMENT_DATABASE_NAME/);
  const development = native.slice(native.indexOf('async function openV10DevelopmentSyntheticRaw'), native.indexOf('export function createReservedSyntheticConnectionOpener'));
  assert.match(development, /createExpoSqliteOpener\(openNativeDatabase, \{ name: SYNTHETIC_V10_DEVELOPMENT_DATABASE_NAME, directory: defaultDatabaseDirectory \}\)\(\)/);
  assert.doesNotMatch(development, /SYNTHETIC_CASH_DATABASE_NAME|openReservedSyntheticRaw|copy|delete|ATTACH/);
  assert.match(native, /case 'v3':\s*case 'v10':\s*if \(!dev \|\| admission\) throw new SqliteFoundationError\('unusable'\);\s*return createProcessExclusiveConnectionOpener\(openReservedSyntheticRaw, \{ owner, version \}\);/);
  assert.match(native, /case 'v10-development':\s*return createProcessExclusiveConnectionOpener\(\(\) => openV10DevelopmentSyntheticRaw\(admission\), \{ owner, version \}\);/);
  assert.match(native, /default:\s*throw new SqliteFoundationError\('unusable'\)/);
  assert.match(native, /const registry = registryFor\(options\.runtime \?\? globalThis\);\s*registry\.admit\(options\.version, options\.owner\)/);
  const fresh = candidate.slice(candidate.indexOf('export function getNativeV10DevelopmentOwner'));
  assert.match(fresh, /!dev && \(!isIssuedV10RuntimeAdmission\(admission\) \|\| admission.kind !== 'expo-go-preview'\)/);
  assert.match(fresh, /getOrCreateSyntheticComposition\('v10-development',/);
  assert.match(fresh, /createV11DevelopmentAccountComposition\(\(\) => open\(\), withVerifiedInitialMainCurrency, repository =>/);
  assert.match(fresh, /owner.startupPolicy !== V11_REMINDER_STARTUP_POLICY/);
  const orchestrator = read('src/platform/accounts/isolated-account-upgrade-orchestrator.ts');
  assert.match(orchestrator, /V10_DEFAULT_CASH_STARTUP_POLICY = 'atomic-default-cash-v1-or-exact-v10'/);
  assert.match(orchestrator, /startupPolicy: V10_DEFAULT_CASH_STARTUP_POLICY/);
  assert.match(fresh, /const reset = createSelectedContentsReset\(candidate,/);
  assert.match(fresh, /const selected = Object.freeze\(\{ \.\.\.candidate, reset,/);
  assert.match(fresh, /async importCashRecords\(\): Promise<\{ created: number; duplicates: number \}> \{ throw new Error\('Import execution is inactive during Part 1'\); \}/);
  assert.match(fresh, /createReservedSyntheticConnectionOpener\(selected, 'v10-development', admission\);\s*return selected;/);
  assert.doesNotMatch(fresh, /\.initialize\(|getNativeV10AccountCandidate\(|getNativeSyntheticAccountsOwner\(/);
  assert.doesNotMatch(provider, /createNativeAccountsOwner|createNativeSqliteDatabase|useAccountsRoot|useSyntheticAccountsRoot|blockedLegacy/);
  assert.match(provider, /createIntegratedAccountScreenAdapter\(owner, \{ automaticStartup: true \}\)/);
  assert.doesNotMatch(routes, /getNativeV10DevelopmentOwner|SYNTHETIC_V10_DEVELOPMENT_DATABASE_NAME/);
  assert.doesNotMatch(native, /deleteDatabase|DROP TABLE/);
});
