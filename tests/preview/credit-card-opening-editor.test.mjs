import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(path, 'utf8');

test('Opening confirmation is an optional shared-design-system section, not a second account screen', () => {
  const fields = read('src/features/accounts/credit-card-fields.tsx');
  const opening = read('src/features/accounts/credit-card-opening-fields.tsx');
  assert.match(fields, /\{openingConfirmation && <CreditCardOpeningFields \{\.\.\.openingConfirmation\} disabled=\{disabled \|\| openingConfirmation.disabled\} \/>\}/);
  assert.match(opening, /<AccountMoneyField label="Opening Debt"/);
  assert.match(opening, /Blank is not zero\. Debt is not calculated from the limits\./);
  assert.match(opening, /<Button label=\{confirmed \? 'Opening Details Confirmed' : 'Confirm Opening Details'\}\s*variant="outline" disabled=\{disabled \|\| !canConfirm \|\| confirmed\} onPress=\{onConfirm\}/);
  assert.match(opening, /accountFormTokens.rowGap/);
  assert.doesNotMatch(opening, /TextInput|expo-sqlite|parseMoney|creditLimit\s*-/);
});

test('Isolated V6 presentation binds the existing runtime lease, verifies live origin, and does not activate native', () => {
  const hook = read('src/features/accounts/use-isolated-v6-credit-card-editor.ts');
  const editor = read('src/features/accounts/application/credit-card-opening-editor.ts');
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  const route = read('src/features/accounts/use-add-account.ts');
  assert.match(hook, /const enabled = __DEV__ && runtime === owner.runtime/);
  assert.match(hook, /useSyncExternalStore\(owner.runtime.subscribe, owner.runtime.getSnapshot, owner.runtime.getSnapshot\)/);
  assert.match(hook, /if \(binding.confirm\(view\)\) \{ Keyboard.dismiss\(\); tap\(\); \}/);
  assert.match(hook, /disabled: !enabled \|\| !view.canSave/);
  assert.match(hook, /void binding.save\(view\)/);
  assert.match(editor, /lease = runtime.attachEditor\(liveForm\)/);
  assert.match(editor, /actual.origin !== value.origin/);
  assert.match(editor, /return lease.save\(Object.freeze\(\{ kind: 'credit-card', context: expected \}\)\)/);
  assert.match(editor, /if \(lease && !lease.release\(\)\) lease.detach\(\)/);
  assert.match(editor, /displayed.editorId !== editor.id \|\| displayed.draft !== draft/);
  assert.match(hook, /void binding.retryRefresh\(view\)/);
  assert.doesNotMatch(editor + hook, /expo-sqlite|\.stage\(|\.commit\(|\.acknowledge\(|createSharedV6AccountRuntime\(/);
  assert.doesNotMatch(provider + route, /useIsolatedV6CreditCardEditor|createIsolatedSharedV6AccountOwner|createSharedV6AccountRuntime/);
});
