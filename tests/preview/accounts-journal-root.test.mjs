import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(path, 'utf8');

test('production stays blocked and synthetic native storage requires explicit development opt-in', () => {
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  const native = read('src/data/sqlite/native-database.ts');
  const tab = read('src/features/accounts/use-account-tab.ts');
  const screen = read('src/features/accounts/account-screen.tsx');
  const editor = read('src/features/accounts/use-add-account.ts');
  assert.match(provider, /const owner = createNativeAccountsOwner\(null\)/);
  assert.match(provider, /const syntheticOwner = __DEV__ && \(Platform.OS === 'android' \|\| Platform.OS === 'ios'\)\s*\? createAccountsRoot\(createSyntheticCashDatabase, 'journal'\) : null/);
  assert.match(provider, /useState\(\(\) => selectedOwner\)/);
  assert.match(provider, /selectedOwner = syntheticOwner;\s*setRoot\(syntheticOwner\)/);
  assert.doesNotMatch(provider, /useEffect\(|\.initialize\(\)|\.close\(\)/);
  assert.match(native, /SYNTHETIC_CASH_DATABASE_NAME = 'tk-money-c1i-synthetic-cash-v2.db'/);
  assert.match(native, /typeof __DEV__ === 'undefined' \|\| !__DEV__/);
  assert.match(native, /createExpoSqliteOpener\(openNativeDatabase, \{ name: SYNTHETIC_CASH_DATABASE_NAME, directory: defaultDatabaseDirectory \}\)\(\)/);
  assert.match(native, /}, CASH_JOURNAL_MIGRATIONS\)/);
  assert.doesNotMatch(native, /deleteDatabase|DROP TABLE/);
  assert.match(tab, /onEnableSynthetic: snapshot.status === 'blocked' \? enableSynthetic : undefined/);
  assert.match(screen, /onEnableSynthetic && <Button label="Use synthetic Cash storage"/);
  assert.match(tab, /onRefresh = \(\) => \{ void initialize\(\); \}/);
  assert.match(editor, /saveAction: \{ label: 'Save', icon: 'save' as const, accessibilityLabel: 'Save Account', disabled: !cash.canSave/);
});

test('journal startup inspects before ready; recovery actions never create a new command', () => {
  const root = read('src/platform/accounts/accounts-root.ts');
  const runtime = read('src/features/accounts/groups/cash/cash-runtime.ts');
  assert.match(root, /await database.initialize\(\);\s*if \(mode === 'journal'\) \{\s*journal \?\?= createCashJournal\(database\);\s*try \{ return await finishInspection\(await journal.inspect\(\), runtime\);/);
  assert.match(root, /if \(state.status !== 'empty'\) \{\s*publish\(\{ status: 'recovering', runtime: null, recovery: state \}\)/);
  assert.match(root, /activeJournal.stage\(command\)[\s\S]*?activeJournal.commit\(command\)/);
  assert.match(root, /observed !== expected/);
  assert.match(root, /editor\?\.attached \|\| editor\?\.running/);
  assert.match(root, /await activeRuntime.list.refresh\(\);[\s\S]*?read.model.active.some\(row => row.account.id === actual.accountId\)[\s\S]*?activeJournal.acknowledge\(expected.command\)/);
  assert.match(root, /!snapshot.recovery \|\| retained/);
  assert.match(runtime, /if \(!canAttachEditor\(slot !== null\)\) return null/);
  assert.match(root, /const canManageAccounts = \(\) => current\(\) && snapshot.status === 'ready' &&\s*\(mode === 'legacy' \|\| \(!!journal && !snapshot.recovery\)\)/);
});

test('synthetic test lane and pending recovery stay explicitly labeled across Account and Detail', () => {
  const tab = read('src/features/accounts/use-account-tab.ts');
  const screen = read('src/features/accounts/account-screen.tsx');
  const detail = read('src/features/accounts/use-account-detail.ts');
  assert.match(tab, /Synthetic test storage only\. Do not enter real financial data\./);
  assert.match(detail, /if \(synthetic\) message = 'Synthetic test storage only\. '/);
  assert.match(tab, /pending && synthetic \?/);
  assert.match(tab, /recoverCash\('inspect', pending\)/);
  assert.match(tab, /pending.status === 'prepared' \? \(\) => \{ void recoverCash\('resume', pending\); \}/);
  assert.match(tab, /pending.status === 'prepared' \? \(\) => \{ void recoverCash\('cancel', pending\); \}/);
  assert.match(tab, /pending.status === 'committed' \? \(\) => \{ void recoverCash\('acknowledge', pending\); \}/);
  assert.match(screen, /Cash Save Recovery/);
  assert.match(screen, /disabled=\{recovery.blocked\}/);
});

test('recovery controls subscribe to root admission rather than an unobserved editor read', () => {
  const root = read('src/platform/accounts/accounts-root.ts');
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  const tab = read('src/features/accounts/use-account-tab.ts');
  const runtime = read('src/features/accounts/groups/cash/cash-runtime.ts');
  assert.match(root, /function getRecoveryBlocked\(\): boolean/);
  assert.match(root, /observed !== expected \|\|\s*getRecoveryBlocked\(\)/);
  assert.match(root, /created.subscribeEditor\(notifyRecovery\)/);
  assert.match(root, /created.list.subscribe\(notifyRecovery\)/);
  assert.match(provider, /useSyncExternalStore\(root.subscribeRecovery, root.getRecoveryBlocked, root.getRecoveryBlocked\)/);
  assert.match(tab, /blocked: recoveryBlocked/);
  assert.doesNotMatch(tab, /\.getEditor\(\)/);
  assert.match(runtime, /getEditor: \(\) => editorSnapshot/);
});

test('Add Cash Save binds only a current synthetic runtime and locks the submitted route until removal', () => {
  const hook = read('src/features/accounts/groups/cash/use-synthetic-cash-editor.ts');
  const editor = read('src/features/accounts/use-add-account.ts');
  const view = read('src/features/accounts/add-account-screen.tsx');
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  assert.match(provider, /getRootSnapshot: root.getSnapshot/);
  assert.match(hook, /const enabled = __DEV__ && synthetic/);
  assert.match(hook, /enabled && snapshot.status === 'ready' \? snapshot.runtime : null/);
  assert.match(hook, /now.runtime !== runtime \|\| now.recovery/);
  assert.match(hook, /sameCashFormOrigin\(expected.value.origin, current.value.origin\)/);
  assert.match(hook, /if \(runtime.getEditor\(\)\) return/);
  assert.match(hook, /runtime.attachEditor\(id, \{ readContext: \(\) => live.current\(\), prepareIdentity: identities.prepareIdentity \}\)/);
  assert.match(hook, /void b.lease.save\(rendered\)/);
  assert.match(hook, /if \(b && !b.lease.release\(\)\) b.lease.detach\(\)/);
  assert.match(hook, /mounted.current = false/);
  assert.match(hook, /'saved-refresh-failed' && !isRunning\(\)\) void b.lease.retryRefresh\(\)/);
  assert.doesNotMatch(hook, /retrySave\(|recoverCash\(|acknowledge\(/);
  assert.match(editor, /latestEdit.current === editRevision/);
  assert.match(editor, /interactionBlocked = overlayBlocked \|\| cash.locked/);
  assert.match(editor, /canGoBack: \(\) => !exitToAccount.current && exitRoute.current.navigation.canGoBack\(\)/);
  assert.match(view, /<Button label="Retry account refresh"/);
  assert.doesNotMatch(view + editor, /onCashReturn|<Button label="Return to Account"/);
  assert.match(hook, /const savedEditorId = owned\?\.state.status === 'saved' && !owned.running \? owned.id : null/);
  assert.match(hook, /!mounted.current \|\| !b \|\| b.id !== id \|\| now.status !== 'ready' \|\| now.runtime !== b.runtime/);
  assert.match(hook, /current.id === id && current.attached && !current.running && current.state.status === 'saved'/);
  assert.match(editor, /useFocusEffect\(useCallback\(\(\) => \{\s*requestSavedAccountEditorClose\(autoCloseAttempt, cash.savedEditorId,\s*id => !closing.current && navigation.isFocused\(\) && cash.isSavedEditor\(id\), close\)/);
  assert.match(hook, /Synthetic test storage only\. Do not enter real financial data\./);
});

test('V2 Cash management requires current root, free editor, ready list and verified empty journal in the write transaction', () => {
  const root = read('src/platform/accounts/accounts-root.ts');
  const runtime = read('src/features/accounts/groups/cash/cash-runtime.ts');
  const journal = read('src/data/accounts/cash-journal.ts');
  const lifecycle = read('src/data/accounts/cash-lifecycle.ts');
  assert.match(root, /if \(!canManageAccounts\(\)\) throw new Error\('Accounts unavailable'\)/);
  assert.match(root, /if \(mode === 'legacy'\) return repository.manage\(command\)/);
  assert.match(root, /try \{ return await activeJournal.manage\(command\); \}\s*catch \{[\s\S]*?publish\(\{ status: 'ready', runtime: created, recovery: unknownRecovery\(\) \}\)/);
  assert.match(runtime, /return !slot && canManageAccounts\(\) && !current.busy && current.read.status === 'ready'/);
  assert.match(runtime, /if \(!canManage\(\)\) return false;\s*return list.manage\(command, revision\)/);
  assert.match(journal, /async manage\(input: CashLifecycleCommand\)[\s\S]*?prepareCashLifecycle\(input\)[\s\S]*?return database.write\(async session => \{\s*requireJournal\(\(await readSlot\(session\)\).state.status === 'empty'\);\s*return writeCashLifecycleInSession\(session, command\)/);
  assert.match(lifecycle, /user_version !== 1\) throw new Error/);
  assert.match(lifecycle, /if \(balance.minorUnits !== 0\) return Object.freeze\(\{ status: 'nonzero-balance' \}\)/);
  assert.doesNotMatch(lifecycle, /DELETE FROM|INSERT INTO|UPDATE ledger_|UPDATE account_create_operations/);
});

test('Manage Accounts observes Cash runtime admission and confirms only current displayed metadata actions', () => {
  const hook = read('src/features/accounts/use-manage-accounts.ts');
  const view = read('src/features/accounts/manage-accounts-screen.tsx');
  const intent = read('src/features/accounts/cash-management-intent.ts');
  assert.match(hook, /const enabled = __DEV__ && synthetic/);
  assert.match(hook, /enabled && snapshot.status === 'ready' \? snapshot.runtime : null/);
  assert.match(hook, /now.status === 'ready' && now.runtime === expected && !now.recovery/);
  assert.match(hook, /useSyncExternalStore\(runtime\?\.subscribeEditor/);
  assert.match(hook, /value.runtime.canManage\(\)/);
  assert.match(hook, /editorRef.current !== displayed \|\| submitting.current \|\| !focused\(\)/);
  assert.match(hook, /submitting.current = token;[\s\S]*?await displayed.runtime.manage\(command, displayed.target.revision\)/);
  assert.match(hook, /if \(!focused\(\) \|\| editorRef.current !== displayed\) return/);
  assert.match(hook, /usePreventRemove\(editor !== null \|\| isSubmitting, dismissEditor\)/);
  assert.match(intent, /current.revision === target.revision &&\s*current.read.model.active.includes\(target.row\)/);
  assert.match(intent, /kind === 'archive' && balance.minorUnits !== 0/);
  assert.match(view, /<BottomSheet visible=\{sheet !== null\}/);
  assert.equal((view.match(/<BottomSheet\b/g) ?? []).length, 1);
  assert.match(view, /dismissDisabled=\{!sheet \|\| sheet.busy\}/);
  assert.match(view, /<InputField key=\{sheet.key\}/);
  assert.match(view, /label="Archive"[^>]*disabled=\{!sheet.canArchive\}/);
  assert.match(view, /Archive "\{sheet.accountName\}"\?/);
  assert.match(view, /<Text accessibilityRole="header" style=\{heading\}>Cash<\/Text>\s*<Card border="outline">/);
  assert.match(view, /<Text accessibilityRole="header" style=\{heading\}>Archived Accounts<\/Text>\s*<Card border="outline">/);
  assert.match(view, /subtitle="Archived" value=\{row.amount\} density="account-list" separator=\{false\} showChevron=\{false\} \/>/);
  assert.match(hook, /Resolve pending recovery on Account before changing accounts/);
  assert.doesNotMatch(hook + view, /recoverCash\(|retrySave\(|expo-sqlite|onDelete|onRestore/);
  assert.doesNotMatch(hook, /\.create\(/);
});

test('Manage Accounts has no routine refresh button and retries only a current read error', () => {
  const hook = read('src/features/accounts/use-manage-accounts.ts');
  const view = read('src/features/accounts/manage-accounts-screen.tsx');
  const list = read('src/features/accounts/groups/cash/cash-list-controller.ts');
  assert.doesNotMatch(view, /label="Refresh accounts"/);
  assert.match(view, /onRefresh && <Button label="Retry account refresh" variant="outline" onPress=\{onRefresh\}/);
  assert.match(hook, /onRefresh: runtime && current\?\.read.status === 'error' && !pendingRecovery && !current.busy && !retainedEditor && !editor && !isSubmitting \? /);
  assert.match(hook, /const live = runtime.list.getSnapshot\(\);\s*if \(currentRuntime\(runtime\) && live.read.status === 'error' && !live.busy && !runtime.getEditor\(\) && !editorRef.current && !submitting.current\) \{\s*void runtime.list.refresh\(\).catch/);
  assert.match(list, /await repository.manage\(command\)[\s\S]*?try \{ await load\(\); refresh = 'success'; \}/);
  assert.match(hook, /useSyncExternalStore<CashListSnapshot \| null>\(runtime\?\.list.subscribe/);
});
