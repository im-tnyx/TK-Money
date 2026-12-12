import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const read = file => readFileSync(path.join(process.cwd(), file), 'utf8');
const feature = 'src/features/accounts/';

test('C8c4 U01 isolated composition renders exactly one keyed host with one adapter and no live activation', () => {
  const view = read(feature + 'isolated-v10-account-composition-screen.tsx');
  const hook = read(feature + 'use-integrated-account-composition.ts');
  const coordinator = read(feature + 'integrated-account-composition-navigation.ts');
  const adapter = read(feature + 'integrated-account-screen-adapter.ts');
  assert.match(hook, /const \[initial\] = useState\(\(\) => coordinator\)/);
  assert.match(hook, /useSyncExternalStore\(initial.subscribe, initial.getSnapshot, initial.getSnapshot\)/);
  assert.match(hook, /if \(initial !== coordinator\) return;\s*const attached = initial.attach\(\);[\s\S]*?attached\?\.release\(\)/);
  assert.match(hook, /coordinator === initial && lease\?\.isCurrent\(scene\) === true/);
  assert.match(hook, /isSceneCurrent\(\) && navigation.isFocused\(\)/);
  assert.match(hook, /adapter: initial.adapter/);
  assert.match(coordinator, /if \(attached\) return null;/);
  assert.match(coordinator, /attached === token && scene === from/);
  assert.match(coordinator, /consumed.has\(entry\)/);
  assert.match(coordinator, /!adapter.isEntryCurrent\(entry, focused\)/);
  assert.match(coordinator, /consumed.add\(entry\);\s*publish/);
  assert.match(coordinator, /from.entry !== entry \|\| !focused\(\)/);
  assert.match(coordinator, /entry.snapshot.runtime.getSnapshot\(\).busy/);
  assert.match(coordinator, /shown.value.revision === entry.snapshot.value.revision/);
  assert.match(coordinator, /adapter.captureEntry\(shown, \{ kind: 'manage' \}, focused\)/);
  assert.match(adapter, /issued.add\(entry\);\s*return entry/);
  assert.match(adapter, /issued.has\(entry\) && isFocused\(\) && ready\(entry.snapshot\)/);
  assert.match(view, /if \(!available\) return null;\s*switch \(scene.kind\)/);
  for (const [kind, host] of [['overview', 'IsolatedV10AccountOverviewScreen'], ['add', 'IsolatedV10IntegratedAddAccountScreen'],
    ['detail', 'IsolatedV10IntegratedAccountDetailScreen'], ['manage', 'IsolatedV10IntegratedManageAccountsScreen']]) {
    const branch = view.slice(view.indexOf("case '" + kind + "':")).split(/\n\s*case '/)[0];
    assert.match(branch, new RegExp('<' + host + '[^>]*adapter=\\{adapter\\}[^>]*isSceneCurrent=\\{isSceneCurrent\\}'));
    assert.match(branch, /key=\{scene.key\}/);
  }
  assert.match(view, /<SceneOpeningContext.Provider key=\{scene.key\} value=\{localOpening\}>/);
  assert.match(view, /animation: 'none' as const, completedKey: null/);
  assert.doesNotMatch(view + hook + coordinator, /createIsolatedV10AccountComposition\(|createIntegratedAccountScreenAdapter\(|useSyntheticAccountsRoot\(|expo-sqlite|\/data\/|router\.push\(|router\.replace\(/);
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  const routes = ['src/app/_layout.tsx', 'src/app/(tabs)/account.tsx', 'src/app/add-account.tsx',
    'src/app/account-detail.tsx', 'src/app/(tabs)/more/manage-accounts.tsx'].map(read).join('\n');
  assert.doesNotMatch(provider, /createNativeAccountsOwner|createNativeSqliteDatabase|useAccountsRoot|useSyntheticAccountsRoot|blockedLegacy/);
  assert.match(provider, /createIntegratedAccountScreenAdapter\(owner, \{ automaticStartup: true \}\)/);
  assert.doesNotMatch(provider, /getNativeSyntheticAccountsOwner\(|getNativeV10AccountCandidate\(/);
  assert.doesNotMatch(provider + routes, /IsolatedV10AccountCompositionScreen|createIntegratedAccountCompositionNavigation|createIsolatedV10AccountComposition\(/);
});

test('C8c4 U02 U03 scene retirement guards each screen, Add close and confirmation, and Detail sheet Back', () => {
  const overview = read(feature + 'use-integrated-account-overview.ts');
  const add = read(feature + 'use-integrated-add-account.ts');
  const addBinding = read(feature + 'integrated-add-account-binding.ts');
  const addController = read(feature + 'use-add-account.ts');
  const detail = read(feature + 'use-integrated-account-detail.ts');
  const detailBinding = read(feature + 'integrated-account-detail-binding.ts');
  const manage = read(feature + 'use-integrated-manage-accounts.ts');
  const manageBinding = read(feature + 'integrated-manage-accounts-binding.ts');
  for (const hook of [overview, detail, manage]) assert.match(hook, /navigation.isFocused\(\) && isSceneCurrent\(\)/);
  assert.match(add, /isSceneCurrent\(\) && initial.binding\?\.isCurrent\(\) === true/);
  assert.match(add, /onExit: toAccount => \{ if \(isSceneCurrent\(\)\) live.current.onExit\(initial.entry, toAccount\); \}/);
  assert.match(addBinding, /if \(!isSceneCurrent\(\) \|\| retired/);
  assert.match(addBinding, /if \(!isSceneCurrent\(\)\) throw new Error\('Account editor scene retired'\)/);
  for (const action of ['save', 'confirmLoan', 'confirmInvestment']) {
    assert.match(addBinding, new RegExp(action + ': .*=> isCurrent\\(\\) \\? lease\\.' + action + '\\('));
  }
  assert.match(addBinding, /retryRefresh: \(\) => isCurrent\(\) \? lease.retryRefresh\(\) : Promise.resolve\(false\)/);
  assert.match(addBinding, /const released = lease.release\(\)/);
  assert.match(addController, /isFocused: \(\) => exitRoute.current.navigation.isFocused\(\) && \(exitRoute.current.integrated\?\.isSceneCurrent\?\.\(\) \?\? true\)/);
  assert.match(addController, /if \(integrated\?.isSceneCurrent && !integrated.isSceneCurrent\(\)\) return;/);
  assert.match(detailBinding, /return isSceneCurrent\(\) && selection === ticket && adapter.isEntryCurrent\(ticket, focused\)/);
  assert.match(detail, /usePreventRemove\(paymentSheet !== null \|\| isSubmitting \|\| month.picker !== null/);
  assert.match(detail, /if \(sheetRef.current\) \{ closePaymentSheet\(sheetRef.current\); return; \}/);
  assert.match(manageBinding, /return isSceneCurrent\(\) && shown.status === 'runtime'/);
  assert.match(manage, /navigation.isFocused\(\) && isSceneCurrent\(\) && admittedBinding.ownerCurrent\(\)/);
  assert.doesNotMatch(overview + add + detail + manage, /setTimeout\(|setInterval\(|expo-sqlite|Vibration\.vibrate/);
});
