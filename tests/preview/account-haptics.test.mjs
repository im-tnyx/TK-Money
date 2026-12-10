import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = file => readFileSync(file, 'utf8');

function dispatcherBody(source, name) {
  const start = source.indexOf('export function ' + name + '(');
  assert.ok(start >= 0, name + ' must exist');
  const end = source.indexOf('\n}', start);
  assert.ok(end > start, name + ' must have a complete body');
  return source.slice(start, end + 2);
}

test('saved Bank payment triggers share preference-gated haptics with exact admission and silent cleanup', () => {
  const hook = read('src/features/accounts/use-account-detail.ts');
  const screen = read('src/features/accounts/account-detail-screen.tsx');
  const modes = read('src/features/accounts/bank-payment-modes.tsx');
  const open = hook.slice(hook.indexOf('function openPaymentSheet'), hook.indexOf('function closePaymentSheet'));
  const action = hook.slice(hook.indexOf('function openModeAction'), hook.indexOf('function changeMode'));
  const change = hook.slice(hook.indexOf('function changeMode'), hook.indexOf('function editorAction'));
  const confirm = hook.slice(hook.indexOf('async function confirmMode'), hook.indexOf('usePreventRemove(isSubmitting'));
  assert.match(hook, /const \{ tap \} = useHapticFeedback\(\)/);
  assert.match(open, /if \(month.isOpen\(\) \|\| !accountId \|\| paymentModes === null \|\| paymentSheet !== null \|\| submitting.current \|\| !currentRead\(\) \|\|/);
  assert.match(open, /tap\(\);\s*setNotice\(null\);\s*updateSheet\(/);
  assert.match(hook, /onOpenPaymentModes: \(\) => openPaymentSheet\('list'\), onAddPaymentMode: \(\) => openPaymentSheet\('add'\)/);
  assert.match(screen, /onPress=\{onOpenPaymentModes\}/);
  assert.match(screen, /<BankPaymentModeAddButton canAdd=\{canAddPaymentMode\} onAdd=\{onAddPaymentMode\}/);
  assert.match(modes, /disabled=\{!canAdd\} onPress=\{onAdd\}/);
  assert.match(action, /if \(displayed.kind !== 'list' \|\| !liveIntent\(displayed, \{ kind: 'delete', modeId \}\)\) return;/);
  assert.match(change, /if \(draft === live.draft\) return;\s*if \(action.type === 'kind'\) tap\(\);/);
  assert.match(confirm, /if \(!intent \|\| !displayed.binding\) return;/);
  for (const source of [open, action, change, confirm]) assert.equal((source.match(/\btap\(\)/g) ?? []).length, 1);
  assert.match(hook, /function pressDismissPaymentSheet\(\) \{\s*if \(!paymentSheet \|\| submitting.current \|\| !focused\(\) \|\| sheetRef.current\?\.key !== paymentSheet.key\) return;\s*tap\(\);\s*closePaymentSheet\(paymentSheet\);/);
  const close = hook.slice(hook.indexOf('function closePaymentSheet'), hook.indexOf('function pressDismissPaymentSheet'));
  assert.doesNotMatch(close, /\btap\(\)/);
  assert.match(close, /if \(!displayed \|\| submitting.current \|\| sheetRef.current\?\.key !== displayed.key\) return;/);
  assert.match(hook, /return \(\) => \{ focus.current = false; focusEpoch.current\+\+; updateSheet\(null\); Keyboard.dismiss\(\); \}/);
  assert.match(screen, /onDismiss=\{monthPicker \? monthPicker.onDismiss : onDismissPaymentSheet\}\s*onPressDismiss=\{monthPicker \? monthPicker.onPressDismiss : onPressDismissPaymentSheet\}/);
  assert.match(hook, /function retryHistory\(\) \{[^]*?if \(!focused\(\) \|\| submitting.current[^]*?tap\(\);\s*setRetry/);
  assert.doesNotMatch(hook, /expo-haptics|Vibration\.vibrate/);
});

test('Account explicit initialization, recovery and preview use guarded feedback without changing pull ownership', () => {
  const hook = read('src/features/accounts/use-account-tab.ts');
  assert.match(hook, /onRefresh = \(\) => \{\s*if \(!navigation.isFocused\(\) \|\| !root \|\| root.getSnapshot\(\) !== snapshot\) return;\s*tap\(\);\s*void root.initialize\(\);/);
  const recovery = read('src/features/accounts/account-recovery-presentation.ts');
  const legacy = dispatcherBody(recovery, 'dispatchAccountRecovery');
  assert.match(hook, /const result = dispatchAccountRecovery\(root, snapshot, action, tap\)/);
  assert.match(legacy, /if \(!pending \|\| !canRecoverAccount\(pending, action\)\) return null;/);
  for (const action of [/root.recoverLegacy\(action, snapshot.recovery\)/, /root.recoverPriorCreate\(action, snapshot.recovery\)/,
    /snapshot.runtime.recover\(action, snapshot.value.recovery\)/, /snapshot.runtime.recoverBank\(action, snapshot.value.bankRecovery\)/]) {
    assert.match(legacy, new RegExp('onAdmitted\\(\\);\\s*return ' + action.source));
  }
  assert.equal((legacy.match(/\bonAdmitted\s*\(/g) ?? []).length, 4);
  assert.match(hook, /onEnableSynthetic: !synthetic && enableSynthetic \? \(\) => \{\s*if \(!navigation.isFocused\(\)\) return;\s*tap\(\);\s*enableSynthetic\(\);/);
  assert.match(hook, /onTogglePreview: canPreview \? \(\) => \{\s*if \(!navigation.isFocused\(\)\) return;\s*tap\(\);\s*setShowSample\(value => !value\);/);
  const pull = hook.slice(hook.indexOf('function refreshList'), hook.indexOf("if (snapshot?.status === 'idle'"));
  assert.equal((pull.match(/\btap\(\)/g) ?? []).length, 1);
});

test('isolated V10 recovery feedback follows one synchronous admission and rejects stale actions', () => {
  const recovery = read('src/features/accounts/account-recovery-presentation.ts');
  const dispatch = dispatcherBody(recovery, 'dispatchIntegratedAccountAction');
  assert.match(dispatch, /if \(!isFocused\(\) \|\| root\.getSnapshot\(\) !== snapshot\) return null;/);
  assert.match(dispatch, /!view\.recovery \|\| !canRecoverAccount\(view\.recovery, action\)\) return null;/);
  assert.match(dispatch, /snapshot\.status === 'runtime' && snapshot\.runtime\.getSnapshot\(\) === snapshot\.value/);
  assert.match(dispatch, /if \(root\.getSnapshot\(\) === snapshot\) return null;\s*try \{ onAdmitted\(\); \} catch \{[^}]*\}\s*return result;/);
  assert.equal((dispatch.match(/\bonAdmitted\s*\(/g) ?? []).length, 1);
});

test('Add Account explicit sheet and popup dismissal are distinct from silent cleanup', () => {
  const hook = read('src/features/accounts/use-add-account.ts');
  const picker = read('src/features/accounts/account-group-picker.tsx');
  const screen = read('src/features/accounts/add-account-screen.tsx');
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const popup = read('src/shared/ui/popup-menu.tsx');
  const editor = read('src/features/accounts/use-synthetic-shared-editor.ts');
  assert.match(hook, /function pressDismissSheet\(\) \{\s*if \(closing.current \|\| !sheetVisible \|\| !navigation.isFocused\(\) \|\| saveEditor.blocksEdits\(\)\) return;\s*tap\(\);\s*dismissSheet\(\);/);
  assert.match(hook, /function pressDismissModeMenu\(\) \{\s*if \([^\n]+\) return;\s*tap\(\);\s*dismissModeMenu\(\);/);
  const dismiss = hook.slice(hook.indexOf('function dismissSheet()'), hook.indexOf('function pressDismissSheet()'));
  const menuDismiss = hook.slice(hook.indexOf('function dismissModeMenu()'), hook.indexOf('function pressDismissModeMenu()'));
  assert.doesNotMatch(dismiss + menuDismiss, /\btap\(\)/);
  assert.match(screen, /onDismissSheet=\{onDismissSheet\} onPressDismissSheet=\{onPressDismissSheet\}/);
  assert.match(picker, /onDismiss=\{onDismissSheet\} onPressDismiss=\{onPressDismissSheet\}/);
  assert.match(hook, /onDismiss: dismissModeMenu, onPressDismiss: pressDismissModeMenu/);
  assert.match(bank, /onDismiss=\{onDismiss\} onPressDismiss=\{onPressDismiss\}/);
  assert.match(popup, /edge: popupTokens.edgeGap, onDismiss,/);
  assert.match(popup, /onPress=\{onPressDismiss \?\? onDismiss\}/);
  assert.match(hook, /!getSnapshot\(\).hasReadError\) return;\s*tap\(\);\s*void retryRead\(\);/);
  assert.match(editor, /!isRunning\(\) && b.runtime.getSnapshot\(\).editor\?\.status === 'saved-refresh-failed'\) \{\s*tap\(\);\s*void b.lease.retryRefresh\(\);/);
});

test('Manage Accounts and custom group explicit dismiss and retry respect current state', () => {
  const manage = read('src/features/accounts/use-manage-accounts.ts');
  const groups = read('src/features/accounts/use-account-groups.ts');
  const view = read('src/features/accounts/manage-accounts-screen.tsx');
  const sheet = read('src/features/accounts/custom-group-sheet.tsx');
  assert.match(manage, /onPressDismiss: \(\) => \{\s*if \(editorRef.current !== editor \|\| submitting.current \|\| !focused\(\)\) return;\s*tap\(\);\s*dismissEditor\(\);/);
  assert.match(manage, /!submitting.current\) \{\s*tap\(\);\s*void runtime.list.refresh\(\).catch/);
  assert.match(groups, /onPressDismiss: \(\) => \{\s*if \(editorRef.current\?\.key !== editor.key \|\| customController.getSnapshot\(\).isSaving\) return;\s*tap\(\);\s*dismissEditor\(\);/);
  assert.match(groups, /if \(!customController.getSnapshot\(\).hasReadError\) return;\s*tap\(\);\s*void customController.hydrate\(\);/);
  for (const source of [view, sheet]) assert.match(source, /onDismiss=\{sheet\?\.onDismiss\} onPressDismiss=\{sheet\?\.onPressDismiss\}/);
  const toggle = manage.slice(manage.indexOf('function toggleArchived()'), manage.indexOf('const bankRows ='));
  assert.match(toggle, /if \(!focused\(\) \|\| !hasArchived \|\| !root \|\| root.getSnapshot\(\) !== snapshot \|\| pendingRecovery \|\| editorRef.current \|\| submitting.current\) return;\s*tap\(\);\s*setArchivedExpanded\(value => !value\);/);
  assert.equal((toggle.match(/\btap\(\)/g) ?? []).length, 1);
  assert.match(view, /onPress=\{onToggle\}/);
  assert.match(view, /onToggle=\{onToggleArchived\}/);
});

test('shared components do not add duplicate feedback; provider gates every tap on the stored preference', () => {
  const button = read('src/shared/ui/button.tsx');
  const row = read('src/shared/ui/selection-row.tsx');
  const option = read('src/shared/ui/option-row.tsx');
  const sheet = read('src/shared/ui/bottom-sheet.tsx');
  const controller = read('src/platform/haptic-feedback-controller.ts');
  const nav = read('src/shared/ui/bottom-navigation.tsx');
  const toolbar = read('src/shared/ui/top-bar.tsx');
  assert.doesNotMatch(button + row + option + sheet, /useHapticFeedback|expo-haptics|Vibration\.vibrate/);
  assert.match(sheet, /dispatchSheetDismissal\(visible, dismissDisabled, onPressDismiss \?\? onDismiss\)/);
  assert.match(sheet, /dispatchSheetDismissal\(visible, dismissDisabled, onDismiss\)/);
  assert.match(controller, /if \(state.isReady && !state.hasReadError && state.enabled\) playTap\(\)/);
  assert.match(nav, /screenListeners=\{\{ tabPress: tap \}\}/);
  assert.match(toolbar, /tap\(\); rightAction.onPress\(\)/);
});
