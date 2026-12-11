import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(path, 'utf8');

test('sole V10 provider selects one inert development adapter and fails closed without a legacy fallback', () => {
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  const overview = read('src/app/(tabs)/account.tsx');
  const controller = read('src/features/accounts/use-integrated-account-overview.ts');
  const presentation = read('src/features/accounts/integrated-account-overview-presentation.ts');
  const screen = read('src/features/accounts/account-screen.tsx');
  const guard = read('src/features/accounts/account-entry-unavailable.tsx');
  assert.match(provider, /const owner = createNativeAccountsOwner\(null\)/);
  assert.match(provider, /if \(typeof __DEV__ === 'undefined' \|\| !__DEV__ \|\| \(Platform.OS !== 'android' && Platform.OS !== 'ios'\)\) \{\s*return Object.freeze\(\{ status: 'blocked', adapter: null \}\)/);
  assert.match(provider, /try \{\s*return Object.freeze\(\{ status: 'selected', adapter: createIntegratedAccountScreenAdapter\(getNativeV10DevelopmentOwner\(\)\) \}\);\s*\} catch \{\s*return Object.freeze\(\{ status: 'restart-required', adapter: null \}\)/);
  assert.match(provider, /const selection = selectV10Development\(\)/);
  assert.match(provider, /<AccountsContext.Provider value=\{selection\}>/);
  assert.match(provider, /root: null, snapshot: null, synthetic: false, enableSynthetic: undefined/);
  assert.doesNotMatch(provider, /getNativeSyntheticAccountsOwner\(|getNativeV10AccountCandidate\(|\.initialize\(\)|\.close\(\)/);
  assert.match(overview, /selection.status === 'selected'\) return <V10DevelopmentOverview adapter=\{selection.adapter\}/);
  assert.match(overview, /useIntegratedAccountOverview\(adapter, ignoreEntry, undefined, false\)/);
  assert.match(overview, /entryRoutesReady=\{false\}/);
  assert.match(overview, /selection.status === 'restart-required'[\s\S]*?Fully restart the app; do not reset storage/);
  assert.match(overview, /onEnableSynthetic=\{undefined\} onTogglePreview=\{undefined\}/);
  assert.match(controller, /onPullRefresh: pull, entryRoutesReady/);
  assert.match(presentation, /const addDisabled = options.entryRoutesReady === false \|\| !status.entryAllowed \|\| overview === null/);
  assert.match(presentation, /function enter\(target: IntegratedAccountScreenTarget\) \{\s*if \(addDisabled \|\| !options.isCurrencyCurrent\(\)\) return/);
  assert.match(screen, /disabled=\{!entryRoutesReady\} onPress=\{\(\) => onOpenAccount\(row.id\)\}/);
  for (const [route, kind] of [
    ['src/app/add-account.tsx', 'add'], ['src/app/account-detail.tsx', 'detail'],
    ['src/app/(tabs)/more/manage-accounts.tsx', 'manage'],
  ]) {
    const source = read(route);
    assert.match(source, new RegExp('<AccountEntryUnavailable kind="' + kind + '"'));
    assert.doesNotMatch(source, /useAddAccount\(|useAccountDetail\(|useManageAccounts\(|useSyntheticAccountsRoot\(/);
  }
  assert.match(guard, /if \(!navigation.isFocused\(\)\) return/);
  assert.doesNotMatch(guard, /expo-sqlite|useSyntheticAccountsRoot|sampleAccountHistory|\.initialize\(|\.save\(/);
});
