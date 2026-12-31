import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(path, 'utf8');

test('production stays blocked and only the fresh V10 development owner is selected', () => {
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  const native = read('src/data/sqlite/native-database.ts');
  const tab = read('src/features/accounts/integrated-account-overview-presentation.ts');
  const screen = read('src/features/accounts/account-screen.tsx');
  const editor = read('src/features/accounts/use-add-account.ts');
  assert.match(provider, /return Object.freeze\(\{ status: 'blocked', adapter: null \}\)/);
  assert.doesNotMatch(provider, /createNativeAccountsOwner|createNativeSqliteDatabase|useAccountsRoot|useSyntheticAccountsRoot|blockedLegacy/);
  assert.match(provider, /resolveV10RuntimeAdmission\(\{/);
  assert.match(provider, /if \(!admission\) \{\s*return Object.freeze\(\{ status: 'blocked', adapter: null \}\)/);
  assert.match(provider, /createIntegratedAccountScreenAdapter\(owner, \{ automaticStartup: true \}\)/);
  assert.match(provider, /const selection = selectV10Development\(\)/);
  assert.doesNotMatch(provider.slice(provider.indexOf('function selectV10Development'), provider.indexOf('const selection =')), /\.start\(|\.initialize\(/);
  assert.match(provider, /useEffect\(\(\) => \{\s*if \(selection.status !== 'selected'\) return;/);
  assert.match(provider, /if \(selected.financialReady\(\)\) releaseStartup\(\);\s*else void selected.resumeReset\(\)/);
  assert.match(provider, /selected.startup.subscribe\(onStartup\);\s*onStartup\(\);\s*void selected.startup.start\(\);/);
  assert.match(provider, /const preferenceStartup = selection.status === 'selected' \? preferenceAdmission.beginStartup\(\) : null/);
  assert.doesNotMatch(provider, /getNativeSyntheticAccountsOwner\(|getNativeV10AccountCandidate\(/);
  assert.doesNotMatch(provider, /\.initialize\(\)|\.close\(\)/);
  assert.match(native, /SYNTHETIC_CASH_DATABASE_NAME = 'tk-money-c1i-synthetic-cash-v2.db'/);
  assert.match(native, /typeof __DEV__ === 'undefined' \|\| !__DEV__/);
  assert.match(native, /createExpoSqliteOpener\(openNativeDatabase, \{ name: SYNTHETIC_CASH_DATABASE_NAME, directory: defaultDatabaseDirectory \}\)\(\)/);
  assert.match(native, /createSqliteDatabase\(open, CASH_JOURNAL_MIGRATIONS\)/);
  assert.match(native, /registry\.admit\(options\.version, options\.owner\)/);
  assert.doesNotMatch(native, /deleteDatabase|DROP TABLE/);
  assert.match(editor, /saveAction: \{ label: 'Save', icon: 'save' as const, accessibilityLabel: 'Save Account', disabled: !saveEditor.canSave/);
  assert.match(tab, /onRefresh: rootAction \? \(\) => dispatch\(rootAction.action\) : undefined/);
  assert.doesNotMatch(tab + screen, /onEnableSynthetic|onTogglePreview|buildSampleAccountOverview/);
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
  const tab = read('src/features/accounts/integrated-account-overview-presentation.ts');
  const screen = read('src/features/accounts/account-screen.tsx');
  const detail = read('src/features/accounts/use-integrated-account-detail.ts');
  assert.match(tab, /Synthetic test storage only\. Do not enter real financial data\./);
  const presentation = read('src/features/accounts/account-recovery-presentation.ts');
  assert.match(presentation, /Account Save Recovery/);
  assert.match(presentation, /Bank Change Recovery/);
  assert.match(screen, /\{recovery.title\}/);
  assert.match(screen, /disabled=\{recovery.blocked\}/);
  assert.match(detail, /Synthetic test storage only\. Do not enter real financial data\./);
  assert.match(tab, /const pending = status.recovery/);
  assert.match(tab, /onInspect: \(\) => dispatch\('inspect'\)/);
  assert.match(tab, /canRecoverAccount\(pending, 'resume'\) \? \(\) => dispatch\('resume'\)/);
  assert.match(tab, /canRecoverAccount\(pending, 'cancel'\) \? \(\) => dispatch\('cancel'\)/);
  assert.match(tab, /canRecoverAccount\(pending, 'acknowledge'\) \? \(\) => dispatch\('acknowledge'\)/);
});

test('recovery controls subscribe to root admission rather than an unobserved editor read', () => {
  const root = read('src/platform/accounts/accounts-root.ts');
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  const tab = read('src/features/accounts/use-integrated-account-overview.ts');
  const runtime = read('src/features/accounts/groups/cash/cash-runtime.ts');
  assert.match(root, /function getRecoveryBlocked\(\): boolean/);
  assert.match(root, /observed !== expected \|\|\s*getRecoveryBlocked\(\)/);
  assert.match(root, /created.subscribeEditor\(notifyRecovery\)/);
  assert.match(root, /created.list.subscribe\(notifyRecovery\)/);
  const presentation = read('src/features/accounts/account-recovery-presentation.ts');
  assert.match(presentation, /createPresentation\('legacy', snapshot.recovery, snapshot.busy, 2\)/);
  assert.match(presentation, /createPresentation\('prior-create', snapshot.recovery, snapshot.busy, snapshot.version\)/);
  assert.match(presentation, /const blocked = value.status !== 'recovering' \|\| value.busy \|\| !!value.editor/);
  assert.doesNotMatch(tab, /\.getEditor\(\)/);
  assert.match(runtime, /getEditor: \(\) => editorSnapshot/);
  assert.match(tab, /useSyncExternalStore\(adapter.subscribe, adapter.getSnapshot, adapter.getSnapshot\)/);
  assert.match(tab, /buildIntegratedAccountOverviewPresentation\(adapter, shown,/);
  assert.doesNotMatch(provider, /useAccountsRoot|useSyntheticAccountsRoot/);
});

test('Add Save binds the admitted versioned editor without legacy fallback and lock the submitted route until removal', () => {
  const hook = read('src/features/accounts/use-v9-account-editor.ts');
  const editor = read('src/features/accounts/use-add-account.ts');
  const view = read('src/features/accounts/add-account-screen.tsx');
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  const runtime = read('src/features/accounts/application/shared-account-runtime.ts');
  // The generic implementation retains the full admission predicate.
  assert.match(runtime, /function attachEditor\(readContext: \(\) => F\) \{\s*if \(snapshot.status !== 'ready' \|\| snapshot.busy \|\| snapshot.recovery \|\| snapshot.bankRecovery \|\| !snapshot.rows \|\| editor\) return null;/);
  // Historical V3/V5 wrapper retains the Cash/Bank-only form,
  // command and result contracts for historical recovery and fixtures.
  assert.match(runtime, /function createSharedAccountRuntime\([^]*?return createVersionedAccountRuntime<SharedCreateCommand, SharedAccountRow, SharedFormContext, SharedFormValue>\(repository, \{\s*validate: validateSharedForm, prepare: identities.prepare, verify: verifyResult,\s*\}, clock, bankJournal\);/);
  assert.match(runtime, /const current = \(origin: string\): boolean => \{\s*if \(!owns\(\)\) return false;\s*try \{ return adapter.validate\(record.readContext\(\)\)\?\.origin === origin;/);
  assert.match(runtime, /record.status = 'saving'; publish\(\);\s*if \(!current\(value.origin\)\) \{ record.status = 'invalid'; publish\(\); return true; \}\s*const staged = await repository.stage\(command\);/);
  assert.doesNotMatch(provider, /createSharedV6AccountRuntime|createIsolatedSharedV6AccountOwner/);
  assert.match(editor, /latestEdit.current === editRevision/);
  assert.match(editor, /interactionBlocked = overlayBlocked \|\| saveEditor.locked/);
  assert.match(editor, /canGoBack: \(\) => !exitToAccount.current && exitRoute.current.navigation.canGoBack\(\)/);
  assert.match(view, /<Button label="Retry account refresh"/);
  assert.doesNotMatch(view + editor, /onCashReturn|<Button label="Return to Account"/);
  assert.match(editor, /useFocusEffect\(useCallback\(\(\) => \{\s*requestSavedAccountEditorClose\(autoCloseAttempt, saveEditor.savedEditorId,\s*id => !closing.current && navigation.isFocused\(\) && saveEditor.isSavedEditor\(id\), close\)/);
  assert.doesNotMatch(provider + editor, /useSyntheticAccountsRoot|useSyntheticSharedEditor|legacySaveEditor|allowLegacy/);
  assert.match(editor, /const saveEditor = v9Editor/);
  assert.match(hook, /const canSave = \(!admission \|\| admission.isCurrent\(\)\) && !!runtime && state\?\.status === 'ready' && !state.busy && !state.recovery && !state.bankRecovery/);
  assert.match(hook, /if \(!readyNow\(\) \|\| hasActiveReview\(\) \|\| !runtime\) return/);
  assert.match(hook, /if \(expected === null \|\| expected !== fresh\) return/);
  assert.match(hook, /admission \? admission.binding\?\.attachEditor\(\(\) => live.current\(\)\)/);
  assert.match(hook, /if \(b && !b.lease.release\(\)\) b.lease.detach\(\)/);
  assert.match(hook, /mounted.current = false/);
  assert.match(hook, /if \(admission && \(!admission.isCurrent\(\) \|\| !focus.current\(\)\)\) return/);
  assert.match(hook, /editor\?\.status === 'saved-refresh-failed'\) \{\s*tap\(\); void b.lease.retryRefresh\(\)/);
  assert.match(hook, /const savedEditorId = owned\?\.status === 'saved' && !running \? String\(owned.id\) : null/);
  assert.match(hook, /now\?\.status === 'ready' && !now.busy && !now.recovery && !now.bankRecovery/);
  assert.doesNotMatch(hook, /retrySave\(|recoverLegacy\(|acknowledge\(/);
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
  const hook = read('src/features/accounts/use-integrated-manage-accounts.ts');
  const view = read('src/features/accounts/manage-accounts-screen.tsx');
  const intent = read('src/features/accounts/cash-management-intent.ts');
  assert.match(intent, /current.revision === target.revision &&\s*current.read.model.active.includes\(target.row\)/);
  assert.match(intent, /kind === 'archive' && balance.minorUnits !== 0/);
  assert.match(view, /<BottomSheet visible=\{visible\}/);
  assert.equal((view.match(/<BottomSheet\b/g) ?? []).length, 1);
  assert.match(view, /dismissDisabled=\{!sheet \|\| sheet.busy\}/);
  assert.match(view, /<InputField key=\{sheet.key\}/);
  assert.match(view, /label="Archive"[^>]*disabled=\{!visible \|\| !sheet.canArchive\}/);
  assert.match(view, /Archive "\{sheet.accountName\}"\?/);
  assert.match(view, /<View style=\{styles.header\}>\s*<AccountGroupIcon group="cash" tone="secondary" \/>\s*<Text accessibilityRole="header" style=\{heading\}>Cash<\/Text>\s*<\/View>\s*<Card border="outline">/);
  assert.match(view, /function ArchivedAccountsCard[\s\S]*?<Card border="outline">\s*<SelectionRow label="Archived Accounts" density="account-list" dropdown expanded=\{expanded\}/);
  assert.match(view, /subtitle="Archived" value=\{row.amount\} density="account-list" separator=\{false\} showChevron=\{false\} \/>/);
  assert.doesNotMatch(hook + view, /recoverCash\(|retrySave\(|expo-sqlite|onDelete|onRestore/);
  assert.doesNotMatch(hook, /\.create\(/);
  const binding = read('src/features/accounts/integrated-manage-accounts-binding.ts');
  assert.match(hook, /useSyncExternalStore\(initial.adapter.subscribe, initial.adapter.getSnapshot, initial.adapter.getSnapshot\)/);
  assert.match(binding, /adapter.getRuntime\(shown\) === runtime &&\s*adapter.getStatus\(shown\).entryAllowed && cash.canManage\(\)/);
  assert.match(hook, /editorRef.current === displayed && !submitting.current/);
  assert.match(hook, /submitting.current = token;[\s\S]*?admittedBinding.dispatch\(displayed.target, kind, displayed.name, selected, tap\)/);
  assert.match(hook, /usePreventRemove\(editor !== null \|\| isSubmitting/);
  assert.match(hook, /Check storage or recovery on Account/);
});

test('Manage Accounts has no routine refresh button and retries only a current read error', () => {
  const hook = read('src/features/accounts/use-integrated-manage-accounts.ts');
  const view = read('src/features/accounts/manage-accounts-screen.tsx');
  const list = read('src/features/accounts/groups/cash/cash-list-controller.ts');
  assert.doesNotMatch(view, /label="Refresh accounts"/);
  assert.match(view, /onRefresh && <Button label="Retry account refresh" variant="outline" onPress=\{onRefresh\}/);
  assert.match(list, /await repository.manage\(command\)[\s\S]*?try \{ await load\(\); refresh = 'success'; \}/);
  assert.match(hook, /onRefresh: projectionFailed && !editor && !isSubmitting \? /);
  assert.match(hook, /!binding.ready\(shown\)\) return/);
  assert.match(hook, /if \(verified && binding.readOnlyGroups\(verified, preferences\) !== null\) return/);
  assert.match(hook, /void binding.refresh\(shown, focused, tap\)\?\.catch/);
  assert.match(hook, /useSyncExternalStore\(initial.adapter.subscribe, initial.adapter.getSnapshot, initial.adapter.getSnapshot\)/);
});

test('historical native owner remains exclusive; legacy recovery handoff closes before V3 and never stages another V2 command', () => {
  const owner = read('src/platform/accounts/synthetic-accounts-owner.ts');
  const upgrade = read('src/data/sqlite/account-upgrade.ts');
  const runtime = read('src/features/accounts/application/shared-account-runtime.ts');
  const provider = read('src/platform/accounts/accounts-provider.tsx');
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
  assert.match(provider, /return Object.freeze\(\{ status: 'blocked', adapter: null \}\)/);
  assert.doesNotMatch(provider, /createNativeAccountsOwner|createNativeSqliteDatabase|useAccountsRoot|useSyntheticAccountsRoot|blockedLegacy/);
  const presentation = read('src/features/accounts/account-recovery-presentation.ts');
  assert.match(presentation, /return root.recoverLegacy\(action, snapshot.recovery\)/);
  assert.match(presentation, /return root.recoverPriorCreate\(action, snapshot.recovery\)/);
  assert.match(presentation, /return snapshot.runtime.recover\(action, snapshot.value.recovery\)/);
  assert.match(presentation, /return snapshot.runtime.recoverBank\(action, snapshot.value.bankRecovery\)/);
  assert.match(runtime, /snapshot.recovery !== expected/);
});


test('Bank Manage Accounts shares confirmation sheet and haptics with exact V10 lifecycle admission', () => {
  const hook = read('src/features/accounts/use-integrated-manage-accounts.ts');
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
  assert.match(view, /overlay=\{<AccountManagementSheet sheet=\{sheet\} scope=\{sheetScope\} \/>\}/);
  assert.equal((view.match(/<BottomSheet\b/g) ?? []).length, 1);
  assert.match(runtime, /async manageBankMetadata[^]*?if \(!bankJournal \|\| snapshot.status !== 'ready' \|\| snapshot.busy \|\| snapshot.recovery \|\| snapshot.bankRecovery \|\| editor \|\| displayedRevision !== snapshot.revision\) return false;/);
  assert.match(runtime, /before.bankRevision !== intent.expectedRevision/);
  assert.match(runtime, /intent.kind === 'bank.archive' && before.balance.minorUnits !== 0/);
  assert.match(runtime, /command = identities.prepareBankMetadata\(intent\);[^]*?return manageBank\(command, displayedRevision\)/);
  assert.match(identities, /captureNewBankLifecycle\(\{ \.\.\.value, operationKey \}\).command/);
  assert.doesNotMatch(intent + hook + view, /Date.now\(|randomUUID\(|createBankLifecycleJournal|expo-sqlite|INSERT INTO|DELETE FROM/);
  assert.doesNotMatch(provider, /createIsolatedV5SyntheticAccountsOwner/);
  const binding = read('src/features/accounts/integrated-manage-accounts-binding.ts');
  assert.match(hook, /onPress: \(\) => openActions\(displayedList, 'bank', row.account.id\)/);
  assert.match(hook, /const target = binding.capture\(displayed, lane, id, focused\)/);
  assert.match(hook, /admittedBinding.dispatch\(displayed.target, kind, displayed.name, selected, tap\)/);
  assert.match(binding, /runtime.manageBankMetadata\(prepared.command, revision\)/);
  assert.match(binding, /bankArchived: Object.freeze\(bankRows.filter\(row => row.account.status === 'archived'\)\)/);
  assert.match(view, /trailing=\{<MaterialTabIcon name="more_horiz" weight=\{200\}/);
});


test('all Account recovery lanes share one observed card and exact snapshot dispatch; recovery excludes new entry and refresh', () => {
  const tab = read('src/features/accounts/integrated-account-overview-presentation.ts');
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
  assert.match(screen, /rightAction: \{ \.\.\.accountAddAction\(onAdd\), disabled: addDisabled \}/);
  assert.match(screen, /recovery && <Card border="outline">/);
  assert.match(screen, /label=\{recovery.resumeLabel\}[^]*?onPress=\{recovery.onResume\}/);
  assert.match(screen, /label=\{recovery.cancelLabel\}[^]*?onPress=\{recovery.onCancel\}/);
  assert.match(screen, /label=\{recovery.acknowledgeLabel\}[^]*?onPress=\{recovery.onAcknowledge\}/);
  assert.doesNotMatch(presentation + tab, /createBankLifecycleJournal|\.stage\(|\.commit\(|deleteDatabase|expo-sqlite|Date.now\(/);
  assert.match(tab, /const addDisabled = options.entryRoutesReady === false \|\| !status.entryAllowed \|\| overview === null/);
  assert.match(tab, /if \(addDisabled \|\| !options.isCurrencyCurrent\(\)\) return/);
  assert.match(tab, /!adapter.getStatus\(shown\).entryAllowed/);
  assert.match(tab, /adapter.dispatchRecovery\(shown, action, options.isFocused, options.tap\)/);
});


test('Account entry and every editor respect the same pending and busy lane; stale dismiss never clears a replacement sheet', () => {
  const tab = read('src/features/accounts/integrated-account-overview-presentation.ts');
  const manage = read('src/features/accounts/use-integrated-manage-accounts.ts');
  const detail = read('src/features/accounts/use-integrated-account-detail.ts');
  const save = read('src/features/accounts/use-v9-account-editor.ts');
  const cash = read('src/features/accounts/application/shared-cash-management-view.ts');
  assert.match(cash, /return now.status === 'ready' && !now.busy && !now.recovery && !now.bankRecovery && !now.editor;/);
  assert.doesNotMatch(detail, /expo-haptics|Vibration\.vibrate|expo-sqlite/);
  assert.match(tab, /!status.entryAllowed \|\| overview === null/);
  assert.match(tab, /adapter.isEntryCurrent\(ticket, options.isFocused\)/);
  assert.match(manage, /!list \|\| !hasArchived \|\| editorRef.current \|\| submitting.current \|\| !liveList\(list\)/);
  assert.match(save, /state\?\.status === 'ready' && !state.busy && !state.recovery && !state.bankRecovery/);
  assert.match(save, /now.status === 'ready' && !now.busy && !now.recovery && !now.bankRecovery/);
  assert.match(detail, /const canAddPaymentMode = !isSubmitting && writableTarget !== null/);
  assert.match(detail, /if \(!displayed \|\| submitting.current \|\| sheetRef.current\?\.key !== displayed.key \|\| !focused\(\)\) return/);
  assert.match(detail, /onDismissPaymentSheet: \(\) => closePaymentSheet\(paymentSheet\)/);
  assert.match(detail, /const processing = isSubmitting \|\| display\?\.retained === true/);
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
  assert.match(hook, /showRows: display !== null/);
  const readOnly = binding.slice(binding.indexOf('function readOnlyGroups('), binding.indexOf('function capture('));
  assert.match(readOnly, /if \(!currentList\(displayed\)\) return null/);
  assert.match(readOnly, /adapter.getOverview\(displayed.snapshot, preferences\)/);
  assert.match(readOnly, /if \(id === 'cash' \|\| id === 'bank'\) continue/);
  assert.match(readOnly, /row.creditColumns\?\.outstanding.amount \?\? row.amount/);
  assert.match(readOnly, /row.loanOutstanding\?\.amount \?\? row.amount/);
  assert.match(readOnly, /return currentList\(displayed\) \? Object.freeze\(groups\) : null/);
  assert.doesNotMatch(readOnly, /captureEntry\(|manageCash\(|manageBank|\.stage\(|\.commit\(/);
  assert.match(binding, /verified && readOnlyGroups\(verified, preferences\)/);
  assert.match(binding, /verified && groups \? \{ list: verified, groups \} : null/);
  const sections = screen.slice(screen.indexOf('{readOnlyGroups.map('), screen.indexOf('{archived.length > 0 && <ArchivedAccountsCard'));
  assert.match(sections, /<AccountGroupIcon group=\{group.id\}/);
  assert.match(sections, /<SelectionRow label=\{row.name\} subtitle=\{row.description \+ '[^']*Read-only'\} value=\{row.amount\}/);
  assert.doesNotMatch(sections, /onPress=|onDelete=|more_horiz|onRename|onArchive/);
  assert.match(hook, /\[\.\.\.displayedList.model.archived, \.\.\.displayedList.bankArchived\].map/);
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
  assert.match(hook, /if \(list && !hasArchived\) setArchivedExpanded\(false\)/);
  assert.match(hook, /gate.current.open\(\(\) => live.current.onExit\(initial.entry\), \(\) => \{\}\)/);
  assert.doesNotMatch(hook + binding, /\.stage\(|\.commit\(|\.manageBank\(|\.manageBankPaymentMode\(|router\.replace\(/);
});
