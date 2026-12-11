import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(path, 'utf8');

test('editor owns exactly one residual keyboard inset and focus-aware scroll viewport', () => {
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  assert.match(scaffold, /<EditorViewport scrollEnabled=\{props\.scrollEnabled\} keyboardEnabled=\{props\.keyboardEnabled\} reduceMotion=\{props\.reduceMotion\} keyboardDock=\{props\.keyboardDock\}\s*keyboardDockTouches=\{props\.keyboardDockTouches\} onKeyboardDockDrag=\{props\.onKeyboardDockDrag\}>/);
  assert.match(scaffold, /paddingBottom: showDock \? 0 : \(keyboard\.keyboardInset \?\? insets\.bottom\)/);
  assert.match(scaffold, /automaticallyAdjustContentInsets=\{false\} automaticallyAdjustKeyboardInsets=\{false\}/);
  assert.match(scaffold, /scrollsChildToFocus=\{false\} removeClippedSubviews=\{false\}/);
  assert.match(scaffold, /onLayout=\{keyboard\.onViewportLayout\} onContentSizeChange=\{keyboard\.onContentSizeChange\}/);
  assert.match(scaffold, /<EditorInputFocusContext\.Provider value=\{keyboard\.inputFocus\}>\{children\}<\/EditorInputFocusContext\.Provider>/);
  assert.doesNotMatch(scaffold, /<KeyboardAvoidingView|edges=\{\['left', 'right', 'bottom'\]\}/);
  // Editor/detail profiles never register with the persistent tab toolbar.
  assert.match(scaffold, /const usesTabToolbar = useTabToolbar\(toolbar, props\.profile === 'tab' \|\| props\.profile === 'settings'\);/);
  assert.match(scaffold, /<\/ScrollBackdrop>\s*\{!usesTabToolbar && <View style=\{styles\.topBar\}><TopBar \{\.\.\.toolbar\} \/><\/View>\}/);
  const tabToolbar = read('src/shared/ui/tab-toolbar-provider.tsx');
  assert.match(tabToolbar, /const store = eligible \? context : null;/);
  assert.match(tabToolbar, /return store !== null;/);
});

test('focus reveal measures the real host and current input after keyboard and layout changes', () => {
  const hook = read('src/shared/ui/use-editor-keyboard.ts');
  const input = read('src/shared/ui/input-field.tsx');
  assert.match(hook, /host\.measureInWindow/);
  assert.match(hook, /let keyboardTop = reportedTop/);
  assert.doesNotMatch(hook, /keyboardTop = ownsFocus\(\)/);
  assert.match(hook, /resolveEditorKeyboardInset\(y, height, keyboardTop\)/);
  assert.match(hook, /const region = revealTarget.current \?\? input/);
  assert.match(hook, /region\.measureLayout\(content,/);
  assert.match(hook, /\(revealTarget.current \?\? input\) !== region/);
  assert.match(hook, /resolveFocusedScrollOffset\(\{/);
  assert.match(hook, /scroll\.scrollTo\(\{ y: target, animated: !reduceMotion && typingInput.current !== input \}\)/);
  assert.match(hook, /Keyboard\.addListener\('keyboardDidShow', update\)/);
  assert.match(hook, /Keyboard\.addListener\('keyboardDidHide', hide\)/);
  assert.match(hook, /Keyboard\.addListener\('keyboardWillChangeFrame', update\)/);
  assert.match(hook, /useFocusEffect\(useCallback/);
  assert.match(hook, /request\.isCurrent\(\) && hostRef\.current === host/);
  assert.match(hook, /workGate\.invalidate\(\)/);
  assert.match(hook, /const request = workGate\.capture\(\)/);
  assert.match(hook, /focused\.current === input && input\.isFocused\(\)/);
  assert.match(hook, /cancelAnimationFrame\(pendingFrame\.current\)/);
  assert.match(hook, /subscriptions\.forEach\(subscription => subscription\.remove\(\)\)/);
  assert.match(hook, /onScrollBeginDrag = useCallback\(\(\) => \{ typingInput.current = null; workGate\.beginDrag\(\); \}, \[workGate\]\)/);
  assert.match(hook, /onScrollEndDrag = useCallback\(\(\) => \{ workGate\.endDrag\(\); \}, \[workGate\]\)/);
  // Inset reconciliation precedes both focus-only gates; dragging must not
  // short-circuit keyboard show/hide or restart a stale focus measurement.
  const inset = hook.indexOf('const nextInset = resolveEditorKeyboardInset');
  const reveal = hook.indexOf('!request.canReveal()');
  assert.ok(inset >= 0 && reveal > inset);
  assert.match(hook, /if \(!current\(\) \|\| !ownsFocus\(\) \|\| !request\.canReveal\(\) \|\|/);
  assert.match(input, /const editor = useContext\(EditorInputFocusContext\)/);
  assert.match(input, /if \(previous && previous !== input\) editor\?\.blur\(previous\)/);
  assert.match(input, /editor\.focus\(nativeInput\.current\)/);
  assert.match(input, /editor\.blur\(nativeInput\.current\)/);
  assert.match(input, /onChangeText\(text\);\s*const input = nativeInput.current;\s*if \(input\?\.isFocused\(\)\) editor\?\.change\(input\)/);
  const change = hook.slice(hook.indexOf('const change = useCallback'), hook.indexOf('const blur = useCallback'));
  assert.match(change, /!active.current \|\| !config.current.enabled \|\| focused.current !== input \|\| !input.isFocused\(\)/);
  assert.match(change, /if \(!keyboardFrame.current && !config.current.customDockActive\) return;\s*if \(region !== undefined\) revealTarget.current = region;\s*typingInput.current = input;[\s\S]*?schedule\(\)/);
  assert.match(hook, /const inputFocus = useMemo\(\(\) => \(\{ focus, change, blur \}\), \[focus, change, blur\]\)/);
  assert.match(hook, /const moved = Math.abs\(next - offset.current\) >= 1;\s*offset.current = next/);
  assert.match(hook, /if \(moved && input && focused.current === input && input.isFocused\(\) && \(keyboardFrame.current \|\| config.current.customDockActive\)\) schedule\(\)/);
  assert.match(hook, /const hide = \(\) => \{ keyboardFrame.current = undefined; typingInput.current = null; setNativeKeyboardVisible\(false\); schedule\(\); \}/);
  assert.match(hook, /focused.current = null;\s*typingInput.current = null/);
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

test('Android normalizes the keyboard boundary before the shared 16dp focus reveal and uses native ref handles', () => {
  const hook = read('src/shared/ui/use-editor-keyboard.ts');
  const focus = read('src/shared/ui/editor-input-focus.ts');
  const field = read('src/shared/ui/input-field.tsx');
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  assert.match(hook, /if \(Platform\.OS === 'android'\) \{/);
  assert.match(hook, /!frame && !ownsFocus\(\) && !Keyboard\.metrics\(\)/);
  assert.match(hook, /resolveAndroidEditorKeyboardTop\(\s*keyboardTop, frame\.height, baseline\?\.bottom \?\? screen\.height,\s*baseline\?\.bottomSafeArea \?\? config\.current\.bottomSafeArea/);
  assert.match(hook, /baseline\.screenWidth !== screen\.width \|\| baseline\.screenHeight !== screen\.height/);
  assert.match(hook, /resolveAndroidEditorViewportHeight\(viewportHeight\.current, height, nextInset \?\? bottomSafeArea\)/);
  assert.match(scaffold, /bottomClearance: accountFormTokens\.verticalPadding,\s*bottomSafeArea: insets\.bottom/);
  assert.match(focus, /EditorInputHandle = ComponentRef<typeof TextInput>/);
  assert.match(field, /useRef<EditorInputHandle \| null>\(null\)/);
  assert.match(hook, /useRef<ComponentRef<typeof View>>\(null\)/);
  assert.match(hook, /useRef<ComponentRef<typeof ScrollView>>\(null\)/);
  assert.match(hook, /Keyboard\.metrics\(\) \?\? undefined/);
});


test('a field-local error expands the reveal region without changing native focus ownership', () => {
  const hook = read('src/shared/ui/use-editor-keyboard.ts');
  const focus = read('src/shared/ui/editor-input-focus.ts');
  const amount = read('src/shared/ui/use-amount-keypad.ts');
  assert.match(focus, /change: \(input: EditorInputHandle, revealTarget\?: EditorRevealHandle \| null\) => void/);
  assert.match(hook, /const revealTarget = useRef<EditorRevealHandle \| null>\(null\)/);
  assert.match(hook, /const region = revealTarget.current \?\? input/);
  assert.match(hook, /if \(focused.current !== input\) \{ typingInput.current = null; revealTarget.current = null; \}/);
  assert.match(hook, /focused.current = null;\s*typingInput.current = null;\s*revealTarget.current = null;/);
  assert.match(hook, /if \(region !== undefined\) revealTarget.current = region/);
  assert.match(hook, /contentRef.current !== content \|\| scrollRef.current !== scroll \|\|\s*\(revealTarget.current \?\? input\) !== region/);
  assert.match(amount, /editor\?\.change\(active.target.input, active.draft.error \? revealRef.current : null\)/);
});
