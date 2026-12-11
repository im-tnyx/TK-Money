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
  const hook = read('src/features/accounts/use-integrated-account-detail.ts');
  const screen = read('src/features/accounts/account-detail-screen.tsx');
  const modes = read('src/features/accounts/bank-payment-modes.tsx');
  assert.match(screen, /onPress=\{onOpenPaymentModes\}/);
  assert.match(screen, /<BankPaymentModeAddButton canAdd=\{canAddPaymentMode\} onAdd=\{onAddPaymentMode\}/);
  assert.match(modes, /disabled=\{!canAdd\} onPress=\{onAdd\}/);
  assert.match(screen, /onDismiss=\{monthPicker \? monthPicker.onDismiss : onDismissPaymentSheet\}\s*onPressDismiss=\{monthPicker \? monthPicker.onPressDismiss : onPressDismissPaymentSheet\}/);
  assert.doesNotMatch(hook, /expo-haptics|Vibration\.vibrate/);
  const binding = read('src/features/accounts/integrated-account-detail-binding.ts');
  const open = hook.slice(hook.indexOf('function openPaymentSheet'), hook.indexOf('function closePaymentSheet'));
  const close = hook.slice(hook.indexOf('function closePaymentSheet'), hook.indexOf('function pressDismissPaymentSheet'));
  assert.match(hook, /useHapticFeedback\(\)/);
  assert.match(open, /!verified \|\| paymentModes === null \|\| !liveRead\(\) \|\| submitting.current/);
  assert.match(open, /updateSheet\([\s\S]*?setNotice\(null\);\s*tap\(\)/);
  assert.equal((open.match(/\btap\(\)/g) ?? []).length, 1);
  assert.doesNotMatch(close, /\btap\(\)/);
  assert.match(hook, /if \(!paymentSheet \|\| !currentSheet\(paymentSheet\)\) return;\s*closePaymentSheet\(paymentSheet\);\s*tap\(\)/);
  assert.match(hook, /focusRef.current = null;\s*activeRead.current = null;\s*updateSheet\(null\);\s*Keyboard.dismiss\(\)/);
  assert.match(binding, /if \(!intent \|\| !selected\(\) \|\| !currentRead\(verified\)\) return null/);
  assert.match(binding, /try \{ onAdmitted\(\); \}/);
});

test('Account explicit initialization and recovery use guarded feedback without changing pull ownership', () => {
  const hook = read('src/features/accounts/integrated-account-overview-presentation.ts');
  const recovery = read('src/features/accounts/account-recovery-presentation.ts');
  const legacy = dispatcherBody(recovery, 'dispatchAccountRecovery');
  assert.match(legacy, /if \(!pending \|\| !canRecoverAccount\(pending, action\)\) return null;/);
  for (const action of [/root.recoverLegacy\(action, snapshot.recovery\)/, /root.recoverPriorCreate\(action, snapshot.recovery\)/,
    /snapshot.runtime.recover\(action, snapshot.value.recovery\)/, /snapshot.runtime.recoverBank\(action, snapshot.value.bankRecovery\)/]) {
    assert.match(legacy, new RegExp('onAdmitted\\(\\);\\s*return ' + action.source));
  }
  assert.equal((legacy.match(/\bonAdmitted\s*\(/g) ?? []).length, 4);
  assert.match(hook, /adapter.dispatchRecovery\(shown, action, options.isFocused, options.tap\)/);
  const current = dispatcherBody(recovery, 'dispatchIntegratedAccountAction');
  assert.match(current, /!isFocused\(\) \|\| root.getSnapshot\(\) !== snapshot/);
  assert.match(current, /result = root.initialize\(\)/);
  assert.match(current, /if \(root.getSnapshot\(\) === snapshot\) return null/);
  assert.equal((current.match(/\bonAdmitted\s*\(/g) ?? []).length, 1);
  const pull = hook.slice(hook.indexOf('export function requestIntegratedOverviewRefresh'), hook.indexOf('export function buildIntegratedAccountOverviewPresentation'));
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
  const editor = read('src/features/accounts/use-v9-account-editor.ts');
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
  const manage = read('src/features/accounts/use-integrated-manage-accounts.ts');
  const groups = read('src/features/accounts/use-account-groups.ts');
  const view = read('src/features/accounts/manage-accounts-screen.tsx');
  const sheet = read('src/features/accounts/custom-group-sheet.tsx');
  assert.match(groups, /onPressDismiss: \(\) => \{\s*if \(editorRef.current\?\.key !== editor.key \|\| customController.getSnapshot\(\).isSaving\) return;\s*tap\(\);\s*dismissEditor\(\);/);
  assert.match(groups, /if \(!customController.getSnapshot\(\).hasReadError\) return;\s*tap\(\);\s*void customController.hydrate\(\);/);
  for (const source of [view, sheet]) assert.match(source, /onDismiss=\{sheet\?\.onDismiss\} onPressDismiss=\{sheet\?\.onPressDismiss\}/);
  assert.match(view, /onPress=\{onToggle\}/);
  assert.match(view, /onToggle=\{onToggleArchived\}/);
  const binding = read('src/features/accounts/integrated-manage-accounts-binding.ts');
  assert.match(manage, /onPressDismiss: \(\) => \{\s*if \(!focused\(\) \|\| editorRef.current !== editor \|\| submitting.current\) return;\s*dismissEditor\(editor\);\s*tap\(\)/);
  assert.match(manage, /void binding.refresh\(shown, focused, tap\)\?\.catch/);
  assert.match(binding, /return claim\(runtime.refresh\(\), shown, onAdmitted\)/);
  const toggle = manage.slice(manage.indexOf('onToggleArchived: () => {'), manage.indexOf("message: 'Synthetic test storage only."));
  assert.match(toggle, /!list \|\| !hasArchived \|\| editorRef.current \|\| submitting.current \|\| !liveList\(list\)/);
  assert.equal((toggle.match(/\btap\(\)/g) ?? []).length, 1);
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
