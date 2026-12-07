import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(path, 'utf8');

test('editor owns exactly one residual keyboard inset and focus-aware scroll viewport', () => {
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  assert.match(scaffold, /<EditorViewport scrollEnabled=\{props\.scrollEnabled\} keyboardEnabled=\{props\.keyboardEnabled\} reduceMotion=\{props\.reduceMotion\}>/);
  assert.match(scaffold, /paddingBottom: keyboard\.keyboardInset \?\? insets\.bottom/);
  assert.match(scaffold, /automaticallyAdjustContentInsets=\{false\} automaticallyAdjustKeyboardInsets=\{false\}/);
  assert.match(scaffold, /scrollsChildToFocus=\{false\} removeClippedSubviews=\{false\}/);
  assert.match(scaffold, /onLayout=\{keyboard\.onViewportLayout\} onContentSizeChange=\{keyboard\.onContentSizeChange\}/);
  assert.match(scaffold, /<EditorInputFocusContext\.Provider value=\{keyboard\.inputFocus\}>\{children\}<\/EditorInputFocusContext\.Provider>/);
  assert.doesNotMatch(scaffold, /<KeyboardAvoidingView|edges=\{\['left', 'right', 'bottom'\]\}/);
  assert.match(scaffold, /<\/ScrollBackdrop>\s*<View style=\{styles\.topBar\}><TopBar/);
});

test('focus reveal measures the real host and current input after keyboard and layout changes', () => {
  const hook = read('src/shared/ui/use-editor-keyboard.ts');
  const input = read('src/shared/ui/input-field.tsx');
  assert.match(hook, /host\.measureInWindow/);
  assert.match(hook, /resolveEditorKeyboardInset\(y, height, ownsFocus\(\) \? keyboardTop\.current : null\)/);
  assert.match(hook, /input\.measureLayout\(content,/);
  assert.match(hook, /resolveFocusedScrollOffset\(\{/);
  assert.match(hook, /scroll\.scrollTo\(\{ y: target, animated: !reduceMotion \}\)/);
  assert.match(hook, /Keyboard\.addListener\('keyboardDidShow', update\)/);
  assert.match(hook, /Keyboard\.addListener\('keyboardDidHide', hide\)/);
  assert.match(hook, /Keyboard\.addListener\('keyboardWillChangeFrame', update\)/);
  assert.match(hook, /useFocusEffect\(useCallback/);
  assert.match(hook, /generation\.current === request/);
  assert.match(hook, /focused\.current === input && input\.isFocused\(\)/);
  assert.match(hook, /cancelAnimationFrame\(pendingFrame\.current\)/);
  assert.match(hook, /subscriptions\.forEach\(subscription => subscription\.remove\(\)\)/);
  assert.match(hook, /onScrollBeginDrag = useCallback\(\(\) => \{ dragging\.current = true; cancel\(\); \}/);
  assert.match(input, /const editor = useContext\(EditorInputFocusContext\)/);
  assert.match(input, /if \(previous && previous !== input\) editor\?\.blur\(previous\)/);
  assert.match(input, /editor\.focus\(nativeInput\.current\)/);
  assert.match(input, /editor\.blur\(nativeInput\.current\)/);
});

test('editor keyboard tracking is suspended while a sheet or popup owns interaction', () => {
  const account = read('src/features/accounts/add-account-screen.tsx');
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  const sheet = read('src/shared/ui/bottom-sheet.tsx');
  assert.match(account, /scrollEnabled=\{paymentMenu === null\}\s*keyboardEnabled=\{!sheetVisible\} reduceMotion=\{reduceMotion\}/);
  assert.match(scaffold, /enabled: keyboardEnabled && scrollEnabled/);
  assert.match(scaffold, /<\/View>\s*\{overlay\}/);
  assert.doesNotMatch(sheet, /EditorInputFocusContext|useEditorKeyboard/);
});
