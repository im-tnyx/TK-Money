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
  assert.match(provider, /typeof __DEV__ === 'undefined' \|\| !__DEV__ \|\| \(Platform.OS !== 'android' && Platform.OS !== 'ios'\)/);
  assert.match(provider, /createIntegratedAccountScreenAdapter\(getNativeV10DevelopmentOwner\(\)\)/);
  assert.match(provider, /const selection = selectV10Development\(\)/);
  assert.doesNotMatch(provider, /getNativeSyntheticAccountsOwner\(|getNativeV10AccountCandidate\(/);
  assert.doesNotMatch(provider, /useEffect\(|\.initialize\(\)|\.close\(\)/);
  assert.match(native, /SYNTHETIC_CASH_DATABASE_NAME = 'tk-money-c1i-synthetic-cash-v2.db'/);
  assert.match(native, /typeof __DEV__ === 'undefined' \|\| !__DEV__/);
  assert.match(native, /createExpoSqliteOpener\(openNativeDatabase, \{ name: SYNTHETIC_CASH_DATABASE_NAME, directory: defaultDatabaseDirectory \}\)\(\)/);
  assert.match(native, /createSqliteDatabase\(open, CASH_JOURNAL_MIGRATIONS\)/);
  assert.match(native, /registry\.admit\(options\.version, options\.owner\)/);
  assert.doesNotMatch(native, /deleteDatabase|DROP TABLE/);
  assert.match(tab, /onEnableSynthetic: !synthetic && enableSynthetic \? \(\) => \{\s*if \(!navigation.isFocused\(\)\) return;\s*tap\(\);\s*enableSynthetic\(\);\s*\} : undefined/);
  assert.match(screen, /onEnableSynthetic && <Button label="Use synthetic account storage"/);
  assert.match(tab, /onRefresh = \(\) => \{\s*if \(!navigation.isFocused\(\) \|\| !root \|\| root.getSnapshot\(\) !== snapshot\) return;\s*tap\(\);\s*void root.initialize\(\);\s*\}/);
  assert.match(editor, /saveAction: \{ label: 'Save', icon: 'save' as const, accessibilityLabel: 'Save Account', disabled: !saveEditor.canSave/);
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
  assert.match(tab, /onInspect: \(\) => recover\('inspect'\)/);
  assert.match(tab, /pending.status === 'prepared' \? \(\) => recover\('resume'\) : undefined/);
  assert.match(tab, /pending.status === 'prepared' \? \(\) => recover\('cancel'\) : undefined/);
  assert.match(tab, /pending.status === 'committed' \? \(\) => recover\('acknowledge'\) : undefined/);
  const presentation = read('src/features/accounts/account-recovery-presentation.ts');
  assert.match(presentation, /Account Save Recovery/);
  assert.match(presentation, /Bank Change Recovery/);
  assert.match(screen, /\{recovery.title\}/);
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
  const presentation = read('src/features/accounts/account-recovery-presentation.ts');
  assert.match(presentation, /createPresentation\('legacy', snapshot.recovery, snapshot.busy, 2\)/);
  assert.match(presentation, /createPresentation\('prior-create', snapshot.recovery, snapshot.busy, snapshot.version\)/);
  assert.match(presentation, /const blocked = value.status !== 'recovering' \|\| value.busy \|\| !!value.editor/);
  assert.match(tab, /const pending = getAccountRecovery\(snapshot\)/);
  assert.doesNotMatch(tab, /\.getEditor\(\)/);
  assert.match(runtime, /getEditor: \(\) => editorSnapshot/);
});

test('Add Cash and Bank Save bind one current synthetic runtime and lock the submitted route until removal', () => {
  const hook = read('src/features/accounts/use-synthetic-shared-editor.ts');
  const editor = read('src/features/accounts/use-add-account.ts');
  const view = read('src/features/accounts/add-account-screen.tsx');
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  const runtime = read('src/features/accounts/application/shared-account-runtime.ts');
  assert.match(provider, /root: null, snapshot: null, synthetic: false, enableSynthetic: undefined/);
  assert.match(provider, /return blockedLegacy/);
  assert.match(hook, /const enabled = __DEV__ && synthetic/);
  assert.match(hook, /enabled && snapshot\?\.status === 'shared' \? snapshot.runtime : null/);
  assert.match(hook, /now.runtime !== runtime \|\|\s*now.value.status !== 'ready' \|\| now.value.busy \|\| now.value.recovery \|\| now.value.bankRecovery \|\| blocksEdits\(\)/);
  assert.match(hook, /expected.origin !== current.origin/);
  // The generic implementation retains the full admission predicate.
  assert.match(runtime, /function attachEditor\(readContext: \(\) => F\) \{\s*if \(snapshot.status !== 'ready' \|\| snapshot.busy \|\| snapshot.recovery \|\| snapshot.bankRecovery \|\| !snapshot.rows \|\| editor\) return null;/);
  // The live V3/V5 wrapper must still instantiate the Cash/Bank-only form,
  // command and result adapters; the isolated V6 adapter is not native-bound.
  assert.match(runtime, /function createSharedAccountRuntime\([^]*?return createVersionedAccountRuntime<SharedCreateCommand, SharedAccountRow, SharedFormContext, SharedFormValue>\(repository, \{\s*validate: validateSharedForm, prepare: identities.prepare, verify: verifyResult,\s*\}, clock, bankJournal\);/);
  assert.match(runtime, /const current = \(origin: string\): boolean => \{\s*if \(!owns\(\)\) return false;\s*try \{ return adapter.validate\(record.readContext\(\)\)\?\.origin === origin;/);
  assert.match(runtime, /record.status = 'saving'; publish\(\);\s*if \(!current\(value.origin\)\) \{ record.status = 'invalid'; publish\(\); return true; \}\s*const staged = await repository.stage\(command\);/);
  assert.doesNotMatch(provider, /createSharedV6AccountRuntime|createIsolatedSharedV6AccountOwner/);
  assert.match(hook, /runtime.attachEditor\(\(\) => live.current\(\)\)/);
  assert.match(hook, /void b.lease.save\(rendered\)/);
  assert.match(hook, /if \(b && !b.lease.release\(\)\) b.lease.detach\(\)/);
  assert.match(hook, /mounted.current = false/);
  assert.match(hook, /!isRunning\(\) && b.runtime.getSnapshot\(\).editor\?\.status === 'saved-refresh-failed'\) \{\s*tap\(\);\s*void b.lease.retryRefresh\(\);/);
  assert.doesNotMatch(hook, /retrySave\(|recoverLegacy\(|acknowledge\(/);
  assert.match(editor, /latestEdit.current === editRevision/);
  assert.match(editor, /interactionBlocked = overlayBlocked \|\| saveEditor.locked/);
  assert.match(editor, /canGoBack: \(\) => !exitToAccount.current && exitRoute.current.navigation.canGoBack\(\)/);
  assert.match(view, /<Button label="Retry account refresh"/);
  assert.doesNotMatch(view + editor, /onCashReturn|<Button label="Return to Account"/);
  assert.match(hook, /const savedEditorId = owned\?\.status === 'saved' && !running \? String\(owned.id\) : null/);
  assert.match(hook, /!mounted.current \|\| !b \|\| String\(b.lease.id\) !== id \|\| now\?\.status !== 'shared' \|\| now.runtime !== b.runtime/);
  assert.match(hook, /current.status === 'ready' && !current.busy && !current.recovery && !current.bankRecovery &&\s*current.editor\?\.id === b.lease.id && current.editor.attached && current.editor.status === 'saved'/);
  assert.match(editor, /useFocusEffect\(useCallback\(\(\) => \{\s*requestSavedAccountEditorClose\(autoCloseAttempt, saveEditor.savedEditorId,\s*id => !closing.current && navigation.isFocused\(\) && saveEditor.isSavedEditor\(id\), close\)/);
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
  assert.match(hook, /enabled && snapshot\?\.status === 'shared' \? snapshot.management : null/);
  assert.match(hook, /now\?\.status === 'shared' && now.management === expected && now.value.status === 'ready' && !now.value.recovery/);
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
  assert.match(view, /<View style=\{styles.header\}>\s*<AccountGroupIcon group="cash" tone="secondary" \/>\s*<Text accessibilityRole="header" style=\{heading\}>Cash<\/Text>\s*<\/View>\s*<Card border="outline">/);
  assert.match(view, /function ArchivedAccountsCard[\s\S]*?<Card border="outline">\s*<SelectionRow label="Archived Accounts" density="account-list" dropdown expanded=\{expanded\}/);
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
  assert.match(hook, /const live = runtime.list.getSnapshot\(\);\s*if \(currentRuntime\(runtime\) && live.read.status === 'error' && !live.busy && !runtime.getEditor\(\) && !editorRef.current && !submitting.current\) \{\s*tap\(\);\s*void runtime.list.refresh\(\).catch/);
  assert.match(list, /await repository.manage\(command\)[\s\S]*?try \{ await load\(\); refresh = 'success'; \}/);
  assert.match(hook, /useSyncExternalStore<CashListSnapshot \| null>\(runtime\?\.list.subscribe/);
});

test('selected native owner is exclusive; legacy recovery handoff closes before V3 and never stages another V2 command', () => {
  const owner = read('src/platform/accounts/synthetic-accounts-owner.ts');
  const upgrade = read('src/data/sqlite/account-upgrade.ts');
  const runtime = read('src/features/accounts/application/shared-account-runtime.ts');
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  const tab = read('src/features/accounts/use-account-tab.ts');
  assert.match(owner, /if \(legacy\) \{\s*await legacy.close\(\);\s*legacy = undefined;\s*journal = undefined;/);
  assert.match(owner, /error instanceof SharedV5MigrationPendingError \? error.version : null/);
  assert.match(owner, /if \(version === null\) throw error;\s*await sharedDb.close\(\);\s*sharedDb = undefined;\s*if \(version === 2\) \{\s*legacy = createGuardedLegacyRecoveryDatabase\(open\)/);
  assert.match(upgrade, /function createGuardedLegacyRecoveryDatabase[\s\S]*?requireConsistent\(version === 2\)[\s\S]*?await verifySchema\(session, 2\)[\s\S]*?await verifyCashHistory\(session\)[\s\S]*?await inspectCashJournalInSession\(session\)/);
  assert.doesNotMatch(owner, /journal.stage\(|journal.manage\(|deleteDatabase|DROP TABLE/);
  assert.match(owner, /snapshot.recovery !== expected/);
  assert.match(owner, /JSON.stringify\(expected.command\) !== JSON.stringify\(actual.command\)/);
  assert.match(owner, /createCashRepository\(legacy\).list\(\)[\s\S]*?row.balance.minorUnits !== amount.minorUnits[\s\S]*?await journal.acknowledge\(actual.command\)/);
  assert.match(owner, /const next = await journal.inspect\(\);\s*if \(next.status === 'empty'\) return await enterShared\(\)/);
  assert.match(owner, /const next = target === 5\s*\? createSharedAccountRuntime\(createSharedV5AccountJournal\(sharedDb\), clock, createBankLifecycleJournal\(sharedDb\)\)\s*: createSharedAccountRuntime\(createSharedAccountJournal\(sharedDb\), clock\)/);
  assert.match(owner, /function createSyntheticAccountsOwner\([^]*?return createVersionedSyntheticAccountsOwner\(open, clock, 3\)/);
  assert.match(owner, /function createIsolatedV5SyntheticAccountsOwner\([^]*?return createVersionedSyntheticAccountsOwner\(open, clock, 5\)/);
  assert.doesNotMatch(provider, /createIsolatedV5SyntheticAccountsOwner|createGuardedSyntheticV5AccountDatabase/);
  assert.match(owner, /if \(priorDb\) \{\s*await priorDb.close\(\);\s*priorDb = undefined;\s*priorJournal = undefined;/);
  assert.match(upgrade, /function createGuardedPriorSharedRecoveryDatabase[^]*?requireConsistent\(actual === version\)[^]*?await verifySchema\(session, version\)[^]*?requireConsistent\(state.status !== 'empty'\)/);
  assert.match(owner, /verifyResult\(await priorJournal.list\(\), actual.command, actual.accountId\);\s*await priorJournal.acknowledge\(actual.command\)/);
  assert.doesNotMatch(owner, /priorJournal.stage\(|priorJournal.manageCash\(/);
  assert.match(provider, /const owner = createNativeAccountsOwner\(null\)/);
  assert.match(tab, /root.getSnapshot\(\) !== snapshot/);
  const presentation = read('src/features/accounts/account-recovery-presentation.ts');
  assert.match(presentation, /return root.recoverLegacy\(action, snapshot.recovery\)/);
  assert.match(presentation, /return root.recoverPriorCreate\(action, snapshot.recovery\)/);
  assert.match(presentation, /return snapshot.runtime.recover\(action, snapshot.value.recovery\)/);
  assert.match(presentation, /return snapshot.runtime.recoverBank\(action, snapshot.value.bankRecovery\)/);
  assert.match(runtime, /snapshot.recovery !== expected/);
});


test('Bank Manage Accounts shares confirmation sheet and haptics, admits only V5 verified current rows and never binds native activation', () => {
  const hook = read('src/features/accounts/use-manage-accounts.ts');
  const view = read('src/features/accounts/manage-accounts-screen.tsx');
  const intent = read('src/features/accounts/bank-management-intent.ts');
  const runtime = read('src/features/accounts/application/shared-account-runtime.ts');
  const identities = read('src/features/accounts/application/synthetic-shared-identity.ts');
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  assert.match(intent, /current.status === 'ready' && !current.busy && !current.recovery && !current.bankRecovery && !current.editor/);
  assert.match(intent, /current.bankManagement !== undefined && current.revision === target.revision/);
  assert.match(intent, /hasBankManagementRevision\(target.row\) && target.row.account.status === 'active'/);
  assert.match(intent, /current.rows\?\.includes\(target.row\) === true/);
  assert.match(intent, /kind === 'archive' && balance.minorUnits !== 0/);
  assert.match(hook, /now.runtime === expected &&\s*now.value.status === 'ready' && !now.value.recovery && !now.value.bankRecovery/);
  assert.match(hook, /function openBankActions[^]*?if \(editorRef.current \|\| submitting.current \|\| !currentBankRuntime\(expected\) \|\|\s*!isCurrentBankManagementTarget\(target, expected.getSnapshot\(\)\)\) return;\s*tap\(\)/);
  assert.match(hook, /const actionable = enabled && snapshot.value.bankManagement !== undefined && hasBankManagementRevision\(row\)/);
  assert.match(hook, /onPress: actionable \? \(\) => openBankActions\(target, snapshot.runtime\) : undefined/);
  assert.match(hook, /submitting.current = token;[^]*?tap\(\);[^]*?await displayed.runtime.manageBankMetadata\(bankIntent, displayed.target.revision\)/);
  assert.match(hook, /archivedBankRows[^]*?hasBankManagementRevision\(row\) && row.account.status === 'archived'/);
  assert.match(view, /overlay=\{<AccountManagementSheet sheet=\{sheet\} \/>\}/);
  assert.match(view, /trailing=\{row.onPress \? <MaterialTabIcon name="more_horiz" weight=\{200\}/);
  assert.equal((view.match(/<BottomSheet\b/g) ?? []).length, 1);
  assert.match(runtime, /async manageBankMetadata[^]*?if \(!bankJournal \|\| snapshot.status !== 'ready' \|\| snapshot.busy \|\| snapshot.recovery \|\| snapshot.bankRecovery \|\| editor \|\| displayedRevision !== snapshot.revision\) return false;/);
  assert.match(runtime, /before.bankRevision !== intent.expectedRevision/);
  assert.match(runtime, /intent.kind === 'bank.archive' && before.balance.minorUnits !== 0/);
  assert.match(runtime, /command = identities.prepareBankMetadata\(intent\);[^]*?return manageBank\(command, displayedRevision\)/);
  assert.match(identities, /captureNewBankLifecycle\(\{ \.\.\.value, operationKey \}\).command/);
  assert.doesNotMatch(intent + hook + view, /Date.now\(|randomUUID\(|createBankLifecycleJournal|expo-sqlite|INSERT INTO|DELETE FROM/);
  assert.doesNotMatch(provider, /createIsolatedV5SyntheticAccountsOwner/);
});


test('all Account recovery lanes share one observed card and exact snapshot dispatch; recovery excludes new entry and refresh', () => {
  const tab = read('src/features/accounts/use-account-tab.ts');
  const screen = read('src/features/accounts/account-screen.tsx');
  const presentation = read('src/features/accounts/account-recovery-presentation.ts');
  assert.match(presentation, /if \(root.getSnapshot\(\) !== snapshot\) return null;/);
  assert.match(presentation, /if \(!pending \|\| !canRecoverAccount\(pending, action\)\) return null;/);
  assert.match(presentation, /snapshot.runtime.getSnapshot\(\) !== snapshot.value/);
  assert.match(presentation, /value.recovery && value.bankRecovery[^]*?blocked: true/);
  assert.match(presentation, /if \(pending.blocked \|\| pending.lane === 'conflict'\) return false;/);
  assert.match(presentation, /if \(action === 'inspect'\) return true;/);
  assert.match(presentation, /if \(action === 'resume' \|\| action === 'cancel'\) return pending.status === 'prepared';/);
  assert.match(presentation, /return action === 'acknowledge' && pending.status === 'committed';/);
  assert.match(tab, /const addDisabled = pending !== null \|\| !!\(current\?\.busy \|\| current\?\.editor\);/);
  assert.match(tab, /if \(!navigation.isFocused\(\) \|\| addDisabled \|\| \(root && root.getSnapshot\(\) !== snapshot\)\) return;/);
  assert.match(tab, /live.recovery \|\| live.bankRecovery \|\| live.editor/);
  assert.match(tab, /!__DEV__ \|\| !synthetic \|\| !navigation.isFocused\(\)/);
  assert.match(screen, /rightAction: \{ \.\.\.accountAddAction\(onAdd\), disabled: addDisabled \}/);
  assert.match(screen, /recovery && <Card border="outline">/);
  assert.match(screen, /label=\{recovery.resumeLabel\}[^]*?onPress=\{recovery.onResume\}/);
  assert.match(screen, /label=\{recovery.cancelLabel\}[^]*?onPress=\{recovery.onCancel\}/);
  assert.match(screen, /label=\{recovery.acknowledgeLabel\}[^]*?onPress=\{recovery.onAcknowledge\}/);
  assert.doesNotMatch(presentation + tab, /createBankLifecycleJournal|\.stage\(|\.commit\(|deleteDatabase|expo-sqlite|Date.now\(/);
});


test('Account entry and every editor respect the same pending and busy lane; stale dismiss never clears a replacement sheet', () => {
  const tab = read('src/features/accounts/use-account-tab.ts');
  const manage = read('src/features/accounts/use-manage-accounts.ts');
  const detail = read('src/features/accounts/use-account-detail.ts');
  const save = read('src/features/accounts/use-synthetic-shared-editor.ts');
  const cash = read('src/features/accounts/application/shared-cash-management-view.ts');
  assert.match(tab, /const addDisabled = pending !== null \|\| !!\(current\?\.busy \|\| current\?\.editor\)/);
  assert.match(tab, /if \(!navigation.isFocused\(\) \|\| addDisabled \|\| \(root && root.getSnapshot\(\) !== snapshot\)\) return;\s*openAddAccount\(\)/);
  assert.match(tab, /current\?\.status !== 'ready' \|\| current.busy \|\| current.editor/);
  assert.match(manage, /!hasArchived \|\| !root \|\| root.getSnapshot\(\) !== snapshot \|\| pendingRecovery \|\| editorRef.current \|\| submitting.current/);
  assert.match(save, /const canSave = !!runtime && state\?\.status === 'ready' && !state.busy && !state.recovery && !state.bankRecovery/);
  assert.match(save, /now.value.recovery \|\| now.value.bankRecovery \|\| blocksEdits\(\)/);
  assert.match(save, /snapshot\?\.status === 'prior-create-recovery' \|\| state\?\.recovery \|\| state\?\.bankRecovery/);
  assert.match(cash, /return now.status === 'ready' && !now.busy && !now.recovery && !now.bankRecovery && !now.editor;/);
  assert.match(detail, /const canPreviewModeAdd = snapshot\?\.status === 'shared' && snapshot.value.bankManagement === undefined;/);
  assert.match(detail, /const canAddPaymentMode = !isSubmitting && paymentModes !== null && \(binding !== null \|\| canPreviewModeAdd\)/);
  assert.match(detail, /if \(!displayed \|\| submitting.current \|\| sheetRef.current\?\.key !== displayed.key\) return;/);
  assert.match(detail, /onDismissPaymentSheet: \(\) => closePaymentSheet\(paymentSheet\)/);
  assert.match(detail, /submitting.current = token;\s*setSubmitting\(true\);[^]*?updateSheet\(null\);\s*Keyboard.dismiss\(\);\s*tap\(\);\s*try \{\s*const handled = await runtime.manageBankPaymentMode/);
  assert.match(detail, /if \(isSubmitting\) message = 'Saving payment mode change. Keep this screen open.'/);
  assert.match(detail, /if \(draft === live.draft\) return;\s*if \(action.type === 'kind'\) tap\(\)/);
  assert.doesNotMatch(detail, /expo-haptics|Vibration\.vibrate|expo-sqlite/);
});

test('integrated Manage reuses one verified runtime for six groups, with Cash and Bank lifecycle only', () => {
  const host = read('src/features/accounts/isolated-v10-integrated-manage-accounts-screen.tsx');
  const hook = read('src/features/accounts/use-integrated-manage-accounts.ts');
  const binding = read('src/features/accounts/integrated-manage-accounts-binding.ts');
  const projection = read('src/features/accounts/application/shared-cash-management-view.ts');
  const screen = read('src/features/accounts/manage-accounts-screen.tsx');
  const route = read('src/app/(tabs)/more/manage-accounts.tsx');
  assert.match(host, /<ManageAccountsScreen \{\.\.\.useIntegratedManageAccounts\(adapter, entry, onEntry, onExit, isSceneCurrent\)\} \/>/);
  assert.match(hook, /useState\(\(\) => \(\{ adapter, entry, binding: bindIntegratedManageAccounts\(adapter, entry, isSceneCurrent\) \}\)\)/);
  assert.match(hook, /useSyncExternalStore\(initial.adapter.subscribe, initial.adapter.getSnapshot, initial.adapter.getSnapshot\)/);
  assert.match(binding, /entry.target.kind !== 'manage' \|\| !adapter.isEntryCurrent\(entry, isSceneCurrent\)/);
  assert.match(binding, /const cash = createSharedCashManagementView\(runtime\)/);
  assert.match(binding, /adapter.getRuntime\(shown\) === runtime &&\s*adapter.getStatus\(shown\).entryAllowed && cash.canManage\(\)/);
  assert.match(binding, /if \(shown.value.bankManagement === undefined \|\| !bankRows.every\(hasBankManagementRevision\)\) return null;/);
  assert.match(binding, /displayed === cached && ready\(displayed.snapshot\) && cash.list.getSnapshot\(\) === displayed.cash/);
  assert.match(projection, /const next = now.rows \? buildCashListModel[\s\S]*?model = next;\s*previousRows = now.rows;/);
  assert.match(hook, /showRows: list !== null/);
  const readOnly = binding.slice(binding.indexOf('function readOnlyGroups('), binding.indexOf('function capture('));
  assert.match(readOnly, /if \(!currentList\(displayed\)\) return null/);
  assert.match(readOnly, /adapter.getOverview\(displayed.snapshot, preferences\)/);
  assert.match(readOnly, /if \(id === 'cash' \|\| id === 'bank'\) continue/);
  assert.match(readOnly, /row.creditColumns\?\.outstanding.amount \?\? row.amount/);
  assert.match(readOnly, /row.loanOutstanding\?\.amount \?\? row.amount/);
  assert.match(readOnly, /return currentList\(displayed\) \? Object.freeze\(groups\) : null/);
  assert.doesNotMatch(readOnly, /captureEntry\(|manageCash\(|manageBank|\.stage\(|\.commit\(/);
  assert.match(hook, /binding.readOnlyGroups\(verified, preferences\)/);
  assert.match(hook, /if \(verified && groups !== null\) \{ list = verified; readOnlyGroups = groups; \}/);
  const sections = screen.slice(screen.indexOf('{readOnlyGroups.map('), screen.indexOf('{archived.length > 0 && <ArchivedAccountsCard'));
  assert.match(sections, /<AccountGroupIcon group=\{group.id\}/);
  assert.match(sections, /<SelectionRow label=\{row.name\} subtitle=\{row.description \+ '[^']*Read-only'\} value=\{row.amount\}/);
  assert.doesNotMatch(sections, /onPress=|onDelete=|more_horiz|onRename|onArchive/);
  assert.match(hook, /\[\.\.\.list.model.archived, \.\.\.list.bankArchived\].map/);
  assert.match(hook, /binding.captureAdd\(list, focused\)/);
  assert.match(hook, /adapter.isEntryCurrent\(ticket, focused\) && currencyCurrent\(\)/);
  assert.doesNotMatch(host + hook + binding, /useSyntheticAccountsRoot\(|createIsolatedV10AccountComposition\(|createIntegratedAccountScreenAdapter\(|expo-sqlite|\/data\//);
  assert.match(route, /<NativeV10AccountEntryRoute kind="manage"/);
  assert.doesNotMatch(route, /useManageAccounts\(|useSyntheticAccountsRoot\(/);
});

test('integrated Manage requires exact issued row and one claim, current sheet, focus and zero-balance archive', () => {
  const hook = read('src/features/accounts/use-integrated-manage-accounts.ts');
  const binding = read('src/features/accounts/integrated-manage-accounts-binding.ts');
  assert.match(binding, /if \(!issued.has\(displayed\) \|\| !currentList\(displayed.list\)\) return false;/);
  assert.match(binding, /prepareCashManagementIntent\(displayed.target, displayed.list.cash, kind, name\)/);
  assert.match(binding, /prepareBankManagementIntent\(displayed.target, displayed.list.snapshot.value, kind, name\)/);
  assert.match(binding, /if \(!prepared \|\| !selected\(\) \|\| !currentTarget\(displayed\)\) return null;/);
  assert.match(binding, /cash.manage\(prepared.command, revision\)\s*:\s*runtime.manageBankMetadata\(prepared.command, revision\)/);
  assert.match(binding, /if \(adapter.getSnapshot\(\) === shown\) \{[\s\S]*?return null;\s*\}[\s\S]*?try \{ onAdmitted\(\); \}/);
  assert.match(hook, /focusRef.current === focus && navigation.isFocused\(\) && isSceneCurrent\(\)/);
  assert.match(hook, /editorRef.current === displayed && !submitting.current && displayed.preferences === preferences/);
  assert.match(hook, /kind === 'archive' && displayed.target.target.row.balance.minorUnits !== 0/);
  assert.match(hook, /canArchive: sheetCurrent && !isSubmitting && editor.target.target.row.balance.minorUnits === 0/);
  assert.match(hook, /submitting.current = token;[\s\S]*?admittedBinding.dispatch\(displayed.target, kind, displayed.name, selected, tap\)/);
  assert.match(hook, /usePreventRemove\(editor !== null \|\| isSubmitting/);
  assert.match(hook, /if \(!completionCurrent\(\)\) return;/);
  assert.match(hook, /if \(submitting.current === token\)/);
  assert.match(hook, /if \(!hasArchived\) setArchivedExpanded\(false\)/);
  assert.match(hook, /gate.current.open\(\(\) => live.current.onExit\(initial.entry\), \(\) => \{\}\)/);
  assert.doesNotMatch(hook + binding, /\.stage\(|\.commit\(|\.manageBank\(|\.manageBankPaymentMode\(|router\.replace\(/);
});
