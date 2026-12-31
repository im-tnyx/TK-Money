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
  assert.doesNotMatch(provider, /createNativeAccountsOwner|createNativeSqliteDatabase|useAccountsRoot|useSyntheticAccountsRoot|blockedLegacy/);
  assert.match(provider, /resolveV10RuntimeAdmission\(/);
  assert.match(provider, /if \(!admission\) \{\s*return Object.freeze\(\{ status: 'blocked', adapter: null \}\)/);
  assert.match(provider, /try \{\s*const owner = getNativeV10DevelopmentOwner\(admission\);\s*return Object.freeze\(\{ status: 'selected', reset: owner.reset, resumeReset: owner.reset.resume, management: getNativeDataManagement\(owner, admission\), backup: getLocalBackupSession\(owner, admission\), adapter: createIntegratedAccountScreenAdapter\(owner, \{ automaticStartup: true \}\),\s*startup: getAccountStorageStartup\(owner\), financialReady: \(\) => owner.getSnapshot\(\).status === 'runtime',\s*getReminders: owner.getReminders, reconcileReminders: owner.reconcileReminders \}\);\s*\} catch \{\s*return Object.freeze\(\{ status: 'restart-required', adapter: null \}\)/);
  assert.match(provider, /const selection = selectV10Development\(\)/);
  assert.match(provider, /<AccountsContext.Provider value=\{selection\}>/);
  assert.doesNotMatch(provider, /getNativeSyntheticAccountsOwner\(|getNativeV10AccountCandidate\(|\.initialize\(\)|\.close\(\)/);
  assert.match(overview, /selection.status === 'selected'\) return <V10DevelopmentOverview adapter=\{selection.adapter\}/);
  assert.match(overview, /const model = useIntegratedAccountOverview\(adapter, entry => \{\s*openNativeV10AccountEntry\(adapter, entry, \(\) => navigation.isFocused\(\), router\)/);
  assert.match(overview, /return <AccountScreen \{\.\.\.model\} message=\{message\} \/>/);
  assert.match(overview, /entryRoutesReady=\{false\}/);
  assert.match(overview, /selection.status === 'restart-required'[\s\S]*?Fully restart the app; do not reset storage/);
  assert.doesNotMatch(overview + presentation + screen, /onEnableSynthetic|onTogglePreview|buildSampleAccountOverview/);
  assert.match(controller, /onPullRefresh: pull, entryRoutesReady/);
  assert.match(presentation, /const addDisabled = options.entryRoutesReady === false \|\| !status.entryAllowed \|\| overview === null/);
  assert.match(presentation, /function enter\(target: IntegratedAccountScreenTarget\) \{\s*if \(addDisabled \|\| !options.isCurrencyCurrent\(\)\) return/);
  assert.match(screen, /disabled=\{!entryRoutesReady \|\| addDisabled\} onPress=\{\(\) => onOpenAccount\(row.id\)\}/);
  for (const [route, kind] of [
    ['src/app/add-account.tsx', 'add'], ['src/app/account-detail.tsx', 'detail'],
    ['src/app/(tabs)/more/manage-accounts.tsx', 'manage'],
  ]) {
    const source = read(route);
    assert.match(source, new RegExp('<NativeV10AccountEntryRoute kind="' + kind + '"'));
    assert.doesNotMatch(source, /useAddAccount\(|useAccountDetail\(|useManageAccounts\(|useSyntheticAccountsRoot\(/);
  }
  const host = read('src/features/accounts/native-v10-account-entry-route.tsx');
  const registry = read('src/features/accounts/native-v10-account-navigation.ts');
  const more = read('src/features/settings/use-more-screen.ts');
  assert.match(host, /const selection = useV10AccountsSelection\(\)/);
  assert.match(host, /const \{ accountEntry \} = useLocalSearchParams\(\)/);
  assert.match(host, /const token = typeof accountEntry === 'string' \? accountEntry : null/);
  assert.match(host, /const \[initial\] = useState\(\(\) => \(\{ adapter, token, kind \}\)\)/);
  assert.match(host, /if \(!same\) \{ retired.current = true; retained.current\?\.suspend\(\); return; \}/);
  assert.match(host, /return \(\) => \{ mounted.current = false; retained.current\?\.suspend\(\); \}/);
  assert.match(host, /useFocusEffect\(useCallback\(\(\) => \{[\s\S]*?getNativeV10AccountNavigation\(initial.adapter\).claim\(initial.token, initial.kind/);
  assert.match(host, /if \(!adapter \|\| !lease \|\| !isSceneCurrent\(\)\) return <AccountEntryUnavailable kind=\{kind\}/);
  for (const name of ['IsolatedV10IntegratedAddAccountScreen', 'IsolatedV10IntegratedAccountDetailScreen', 'IsolatedV10IntegratedManageAccountsScreen']) {
    assert.match(host, new RegExp('<' + name + ' adapter=\\{adapter\\} entry=\\{entry\\}'));
  }
  assert.match(host, /if \(expected !== entry \|\| !focused\(\) \|\| entry.snapshot.runtime.getSnapshot\(\).busy\) return/);
  assert.match(host, /exitNativeV10AccountEntry\(kind, toAccount, router\)/);
  assert.match(host, /kind !== 'manage' \|\| next.target.kind !== 'add' \|\| !focused\(\)/);
  assert.match(more, /adapter.captureEntry\(adapter.getSnapshot\(\), \{ kind: 'manage' \}, focused\)/);
  assert.match(registry, /token => router.push\(\{ pathname, params: \{ accountEntry: token \} \}\)/);
  assert.match(registry, /pending = null;\s*if \(!adapter.isEntryCurrent\(request.entry, focused\)\) return null/);
  assert.match(registry, /new WeakMap<Adapter, ReturnType<typeof createNativeV10AccountNavigation>>/);
  assert.doesNotMatch(host + registry, /getNativeSyntheticAccountsOwner|useSyntheticAccountsRoot|createIntegratedAccountScreenAdapter\(|expo-sqlite|sampleAccountHistory|JSON.stringify\(/);
  assert.match(guard, /if \(!navigation.isFocused\(\)\) return/);
  assert.doesNotMatch(guard, /expo-sqlite|useSyntheticAccountsRoot|sampleAccountHistory|\.initialize\(|\.save\(/);
});
