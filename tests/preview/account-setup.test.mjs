import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const read = (file) => readFileSync(path.join(process.cwd(), file), 'utf8');

test('Account route composes the view and controller; Add editor is outside the tab group', () => {
  assert.match(read('src/app/(tabs)/account.tsx'), /<AccountScreen \{\.\.\.useAccountTab\(\)\} \/>/);
  assert.match(read('src/app/(tabs)/_layout.tsx'), /name="account" options=\{\{ title: 'Account', headerShown: false \}\}/);
  assert.match(read('src/features/accounts/use-account-tab.ts'), /gate\.current\.open\(\(\) => router\.push\('\/add-account'\)/);
  assert.match(read('src/app/add-account.tsx'), /<AddAccountScreen \{\.\.\.useAddAccount\(\)\} \/>/);
  assert.match(read('src/features/accounts/account-screen.tsx'), /icon: 'add', accessibilityLabel: 'Add Account'/);
});

test('Account editor renders safe-area gutters, controlled picker, keyboard viewport and disabled Save', () => {
  const view = read('src/features/accounts/add-account-screen.tsx');
  const picker = read('src/features/accounts/account-group-picker.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  assert.match(view, /layout\.screenHorizontalPadding/);
  assert.match(view, /edges=\{\['left', 'right', 'bottom'\]\}/);
  assert.match(view, /<KeyboardAvoidingView/);
  assert.match(view, /rightAction=\{saveAction\}/);
  assert.match(controller, /icon: 'save' as const, accessibilityLabel: 'Save Account', disabled: true/);
  assert.match(controller, /usePreventRemove\(current\.pickerOpen, dismissPicker\)/);
  assert.match(picker, /resolveSheetHorizontalPadding\(insets\)/);
  assert.match(picker, /visible=\{pickerOpen\}/);
  assert.match(picker, /onRequestClose=\{onDismissPicker\}/);
  assert.match(picker, /accessibilityState=\{\{ checked: selected, disabled \}\} disabled=\{disabled\}/);
  assert.doesNotMatch(controller, /AsyncStorage|expo-sqlite|fetch\(|\bcommit\(/);
});
