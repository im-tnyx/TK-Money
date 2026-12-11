import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(path, 'utf8');

test('one Amount Field hosts the expression and only monetary inputs opt into the dock', () => {
  const fields = read('src/features/accounts/account-form-fields.tsx');
  const input = read('src/shared/ui/input-field.tsx');
  const screen = read('src/features/accounts/add-account-screen.tsx');
  const hook = read('src/shared/ui/use-amount-keypad.ts');
  const keypad = read('src/shared/ui/amount-keypad.tsx');
  const money = fields.slice(fields.indexOf('export function AccountMoneyField'), fields.indexOf('const styles'));
  assert.equal((money.match(/<InputField\b/g) ?? []).length, 1);
  assert.match(money, /useAmountField\(\{ fieldKey: moneyInputKey \+ ':' \+ label, label, currency: currencyCode, value, allowNegative, disabled, onChange \}\)/);
  assert.match(money, /value=\{keypad.value\} onChangeText=\{keypad.onChange\}/);
  assert.match(money, /keyboardControl=\{keypad.control\}/);
  assert.doesNotMatch(fields.slice(fields.indexOf('export function AccountNameField'), fields.indexOf('export function AccountMoneyField')), /keyboardControl|useAmountField/);
  assert.doesNotMatch(read('src/features/accounts/loan-fields.tsx') + read('src/features/accounts/investment-fields.tsx'), /keyboardControl|useAmountField/);
  assert.match(input, /showSoftInputOnFocus=\{keyboardControl \? false : undefined\}/);
  assert.equal((input.match(/<TextInput\b/g) ?? []).length, 1);
  assert.match(hook, /value: active\?\.draft.text \?\? options.value/);
  assert.match(hook, /: options.onChange/);
  assert.match(screen, /<AmountKeypadContext.Provider value=\{amountKeypadContext\}>/);
  assert.equal((screen.match(/<AmountKeypad\b/g) ?? []).length, 1);
  assert.doesNotMatch(keypad, /<TextInput|<InputField|<BottomSheet|<Modal|AsyncStorage|expo-sqlite/);
});
test('one dock shares the measured editor viewport and never coexists with a visible native IME or sheet', () => {
  const screen = read('src/features/accounts/add-account-screen.tsx');
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  const hook = read('src/shared/ui/use-editor-keyboard.ts');
  const controller = read('src/shared/ui/use-amount-keypad.ts');
  const accountController = read('src/features/accounts/use-add-account.ts');
  assert.match(accountController, /keypadEnabled = !view.sheetVisible && view.paymentMenu === null && !!activeForm && !activeForm.disabled/);
  assert.match(screen, /keyboardDock=\{amountKeypad \? <AmountKeypad \{...amountKeypad\} \/> : undefined\}/);
  assert.match(scaffold, /const showDock = keyboardEnabled && scrollEnabled && !keyboard.nativeKeyboardVisible && keyboard.keyboardInset === null && keyboardDock != null;/);
  assert.match(scaffold, /<\/ScrollView>\s*\{showDock && keyboardDock\}/);
  assert.match(scaffold, /customDockActive: keyboardDock != null/);
  assert.match(scaffold, /paddingBottom: showDock \? 0 : \(keyboard.keyboardInset \?\? insets.bottom\)/);
  assert.match(hook, /setNativeKeyboardVisible\(true\)/);
  assert.match(hook, /setNativeKeyboardVisible\(false\)/);
  assert.match(controller, /if \(!input.isFocused\(\) && Keyboard.isVisible\(\)\) Keyboard.dismiss\(\)/);
  assert.match(controller, /BackHandler.addEventListener\('hardwareBackPress', \(\) => controller.dismiss\(\)\)/);
  assert.match(controller, /editor\?\.change\(active.target.input, active.draft.error \? revealRef.current : null\)/);
  assert.match(accountController, /disabled: view.saveAction.disabled \|\| keypadSession !== null/);
  assert.match(accountController, /if \(!keypad.controller.blocksSave\(\)\) view.saveAction.onPress\(\)/);
});
test('headerless keypad follows the mobile appearance with contrast-safe accent and approved 5 by 4 arrangement', () => {
  const keypad = read('src/shared/ui/amount-keypad.tsx');
  const tokens = read('src/shared/theme/tokens/components/amount-keypad.ts');
  const facade = read('src/shared/theme/tokens.ts');
  assert.match(keypad, /\['\+', '-', '×', '÷'\],\s*\['7', '8', '9', '%'\],\s*\['4', '5', '6', '\.'\],\s*\['1', '2', '3', '⌫'\],\s*\['00', '0', '=', 'OK'\]/);
  assert.doesNotMatch(keypad, /styles\.header|styles\.close|Cancel amount entry|name="close"|financialFontStyle|fontStyle\(/);
  assert.match(keypad, /const scheme = useColorScheme\(\) \?\? \(isDark \? 'dark' : 'light'\)/);
  assert.match(keypad, /const appearance = amountKeypadTokens.appearance\[scheme\]/);
  assert.match(keypad, /resolveButtonAppearance\(resolveThemeColors\(scheme, accentColor\), scheme === 'dark', 'filled', 'accent'\)/);
  assert.match(keypad, /operators.has\(key\) \? appearance.operator : appearance.key/);
  assert.match(keypad, /<MaterialSymbol name="backspace" size=\{amountKeypadTokens.iconSize\} color=\{appearance.foreground\}/);
  assert.doesNotMatch(keypad, /name="keyboard_backspace"|name="delete"/);
  assert.match(keypad, /onPress=\{\(\) => onKey\(key\)\}/);
  assert.match(keypad, /borderTopLeftRadius: amountKeypadTokens.dockRadius,\s*borderTopRightRadius: amountKeypadTokens.dockRadius/);
  assert.match(keypad, /dock: \{ flexShrink: 0, overflow: 'hidden'/);
  assert.match(keypad, /paddingBottom: insets.bottom/);
  assert.match(keypad, /<View onAccessibilityEscape=\{onDismiss\}/);
  assert.match(keypad, /<Text numberOfLines=\{1\} adjustsFontSizeToFit/);
  assert.match(keypad, /minHeight: amountKeypadTokens.keyHeight, borderRadius: amountKeypadTokens.keyRadius/);
  assert.match(keypad, /onLongPress=\{key === '⌫' \? \(\) => onKey\('Clear'\) : key === '00' \? \(\) => onKey\('000'\) : undefined\}/);
  assert.match(keypad, /'%': 'Percentage'/);
  assert.match(keypad, /accessibilityHint=\{key === '⌫' \? 'Long press to clear' : key === '00' \? 'Long press for triple zero' : undefined\}/);
  assert.match(keypad, /name: 'tripleZero', label: 'Triple zero'/);
  assert.match(keypad, /actionName === 'tripleZero'\) onKey\('000'\)/);
  assert.match(keypad, /new Set<CalculatorKey>\(\['\+', '-', '×', '÷', '%', '=', '\.', '⌫'\]\)/);
  assert.match(tokens, /keyHeight: size.dp48/);
  assert.doesNotMatch(tokens, /headerHeight|headerPadding/);
  assert.match(tokens, /appearance: amountKeypadPalette/);
  assert.match(tokens, /iconSize: size.dp28/);
  assert.match(tokens, /gap: size.dp6,\s*horizontalPadding: size.dp6,\s*topPadding: size.dp16,\s*bottomPadding: size.dp8/);
  assert.match(tokens, /keyLabel: \{ fontSize: fontSize.sp24, fontWeight: fontWeight.w400 \}/);
  assert.match(facade, /export \{ amountKeypadTokens \} from '\.\/tokens\/components\/amount-keypad'/);
});

test('outside form taps dismiss only their original amount session without taking over scrolling or other inputs', () => {
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  const screen = read('src/features/accounts/add-account-screen.tsx');
  const hook = read('src/shared/ui/use-amount-keypad.ts');
  const keypad = read('src/shared/ui/amount-keypad.tsx');
  const glyph = read('src/shared/ui/material-symbol.tsx');
  const accountController = read('src/features/accounts/use-add-account.ts');
  assert.match(screen, /keyboardDockTouches=\{keyboardDockTouches\} onKeyboardDockDrag=\{onKeyboardDockDrag\}/);
  assert.match(accountController, /keyboardDockTouches: keypad.outsideTouches,\s*onKeyboardDockDrag: keypad.cancelOutsideTap/);
  assert.match(scaffold, /<View ref=\{keyboard.contentRef\} collapsable=\{false\} \{\.\.\.\(showDock \? keyboardDockTouches : undefined\)\}/);
  assert.match(scaffold, /onScrollBeginDrag=\{\(\) => \{ onKeyboardDockDrag\?\.\(\); keyboard.onScrollBeginDrag\(\); \}\}/);
  assert.match(hook, /createAmountKeypadOutsideTap\(amountKeypadTokens.touchSlop, controller.cancel\)/);
  assert.match(hook, /const target = controller.activeTarget\(\)/);
  assert.match(hook, /!target \|\| !target.input.isFocused\(\) \|\| event.nativeEvent.touches.length !== 1/);
  assert.match(hook, /const handle = findNodeHandle\(target.input\)/);
  assert.match(hook, /if \(handle === null \|\| String\(event.nativeEvent.target\) === String\(handle\)\) return/);
  assert.match(hook, /outsideTap.begin\(target, touchPoint\(event\)\)/);
  assert.match(hook, /onTouchMove: event => outsideTap.move\(event.nativeEvent.touches.length === 1 \? touchPoint\(event\) : null\)/);
  assert.match(hook, /onTouchEnd: event => outsideTap.finish\(event.nativeEvent.touches.length === 0 \? touchPoint\(event\) : null\)/);
  assert.match(hook, /onTouchCancel: outsideTap.reset/);
  assert.doesNotMatch(hook, /onStartShouldSetResponder|onMoveShouldSetResponder/);
  assert.match(glyph, /backspace: \{\s*weight: 400, viewBox: '0 -960 960 960'/);
  assert.match(glyph, /FILL=0, wght=400, GRAD=0, opsz=20/);
  assert.match(glyph, /d: 'M371-240q-16.73 0-31.36-7/);
  assert.doesNotMatch(keypad, /onTouchStart|onTouchEnd|keyboardDockTouches/);
});


test('amount keypad feedback reuses the preference-gated provider once after session admission', () => {
  const hook = read('src/shared/ui/use-amount-keypad.ts');
  const session = read('src/shared/ui/amount-keypad-session.ts');
  const keypad = read('src/shared/ui/amount-keypad.tsx');
  const preference = read('src/platform/haptic-feedback-controller.ts');
  assert.match(hook, /import \{ useHapticFeedback \} from '\.\.\/\.\.\/platform\/haptic-feedback'/);
  assert.match(hook, /const \{ tap \} = useHapticFeedback\(\)/);
  assert.match(hook, /createAmountKeypadSession\(setPublication, tap\)/);
  assert.match(session, /press\(target: AmountKeypadTarget, key: CalculatorKey\) \{\s*const session = current\(target\);\s*if \(!session\) return;[\s\S]*?try \{ onKeyAdmitted\(\); \} catch \{[^}]*\}\s*const step = pressCalculatorKey\(session.draft, key, target.policy\)/);
  assert.equal((session.match(/\bonKeyAdmitted\(\);/g) ?? []).length, 1);
  assert.match(preference, /if \(state.isReady && !state.hasReadError && state.enabled\) playTap\(\)/);
  assert.doesNotMatch(keypad + hook + session, /expo-haptics|Vibration\.vibrate|onPressIn=.*tap/);
  assert.match(keypad, /onPress=\{\(\) => onKey\(key\)\}/);
  assert.match(keypad, /onLongPress=\{key === '⌫' \? \(\) => onKey\('Clear'\) : key === '00' \? \(\) => onKey\('000'\) : undefined\}/);
  assert.match(keypad, /actionName === 'tripleZero'\) onKey\('000'\)/);
});


test('calculator errors appear below the active money row and never alter keyboard content or geometry', () => {
  const fields = read('src/features/accounts/account-form-fields.tsx');
  const hook = read('src/shared/ui/use-amount-keypad.ts');
  const screen = read('src/features/accounts/add-account-screen.tsx');
  const keypad = read('src/shared/ui/amount-keypad.tsx');
  const row = fields.slice(fields.indexOf('export function AccountFieldRow'), fields.indexOf('export function AccountDateValue'));
  const money = fields.slice(fields.indexOf('export function AccountMoneyField'), fields.indexOf('const styles'));
  const name = fields.slice(fields.indexOf('export function AccountNameField'), fields.indexOf('export function AccountMoneyField'));
  assert.match(hook, /const active = context\?\.session\?\.target.id === id \? context.session : null/);
  assert.match(hook, /error: active\?\.draft.error \?\? null/);
  assert.match(money, /<AccountFieldRow label=\{label\} leading=\{\{ symbol: currencySymbol \}\} error=\{keypad.error\} revealRef=\{keypad.revealRef\}>/);
  assert.match(row, /\{children\}\s*<\/View>\s*\{error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite"/);
  assert.match(row, /styles.fieldError, typographyTokens.caption, fontStyle\('400'\), \{ color: colors.destructive \}\]\}>\{error\}<\/Text>/);
  assert.match(fields, /fieldError: \{ marginStart: accountFormTokens.leading.labelInset, includeFontPadding: false \}/);
  assert.doesNotMatch(name, /error=\{keypad|useAmountField/);
  assert.doesNotMatch(keypad, /\berror\b|accessibilityLiveRegion|accessibilityRole="alert"/);
  assert.match(screen, /<AmountKeypad \{\.\.\.amountKeypad\} \/>/);
  assert.doesNotMatch(screen, /<AmountKeypad\s+error=|session.draft.error/);
  assert.match(read('src/features/accounts/use-add-account.ts'), /disabled: view.saveAction.disabled \|\| keypadSession !== null/);
  assert.match(row, /<View ref=\{revealRef\} collapsable=\{revealRef \? false : undefined\} style=\{styles.field\}>/);
  assert.match(hook, /editor\?\.change\(active.target.input, active.draft.error \? revealRef.current : null\)/);
});


test('only the account controller owns keypad admission, Save and Close while screen forwards the prepared view model', () => {
  const screen = read('src/features/accounts/add-account-screen.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  const hook = read('src/shared/ui/use-amount-keypad.ts');
  const session = read('src/shared/ui/amount-keypad-session.ts');
  assert.doesNotMatch(screen, /\buseAmountKeypad\b|\.controller\b|blocksSave|keypadEnabled|keypadSession/);
  assert.match(screen, /<AmountKeypadContext.Provider value=\{amountKeypadContext\}>/);
  assert.match(screen, /onBack: onClose, backIcon: 'close'/);
  assert.match(screen, /rightAction: saveAction/);
  assert.match(controller, /const keypad = useAmountKeypad\(keypadEnabled\)/);
  assert.match(controller, /amountKeypadContext: \{ controller: keypad.controller, session: keypadSession \}/);
  assert.match(controller, /onKey: \(key: CalculatorKey\) => keypad.controller.press\(keypadSession.target, key\)/);
  assert.match(controller, /onDismiss: \(\) => keypad.controller.cancel\(keypadSession.target\)/);
  assert.match(controller, /onClose: \(\) => \{ keypad.controller.dismiss\(\); view.onClose\(\); \}/);
  assert.match(hook, /useState<AmountKeypadPublication>\(\{ session: null, revision: 0 \}\)/);
  assert.match(hook, /controller.rendered\(publication\); \}, \[controller, publication\]/);
  assert.match(session, /onChange\(\{ session: next, revision: \+\+revision \}\)/);
  assert.match(session, /publication.revision === revision && publication.session === null && active === null/);
});


test('the keypad panel uses the existing theme surface material, never an opaque keyboard palette or duplicate blur', () => {
  const keypad = read('src/shared/ui/amount-keypad.tsx');
  const background = read('src/shared/ui/surface-background.tsx');
  const palette = read('src/shared/theme/tokens/foundation/palette.ts');
  const material = read('src/shared/theme/surface-material.ts');
  assert.match(keypad, /import \{ SurfaceBackground \} from '\.\/surface-background'/);
  assert.match(keypad, /<SurfaceBackground variant="sheet" borderEdge="top" \/>\s*<ScrollView/);
  assert.equal((keypad.match(/<SurfaceBackground\b/g) ?? []).length, 1);
  assert.doesNotMatch(keypad, /appearance\.(dock|border)|borderTopWidth|<BlurView|expo-blur/);
  assert.match(keypad, /backgroundColor: key === 'OK' \? action.backgroundColor : operators.has\(key\) \? appearance.operator : appearance.key/);
  assert.doesNotMatch(palette.slice(palette.indexOf('export const amountKeypadPalette')), /\bdock:|\bborder:/);
  assert.match(background, /const \{ colors, isDark, resolvedSurfaceStyle, glassEffect \} = useAppTheme\(\)/);
  assert.match(background, /<View pointerEvents="none" style=\{\[StyleSheet.absoluteFill, styles.clip, card && styles.card\]\}>/);
  assert.match(background, /const material = resolveSurfaceMaterial\(variant, resolvedSurfaceStyle, glassEffect, Platform.OS, contentTarget\?\.current != null\)/);
  assert.match(background, /const contentTarget = variant === 'bar' && borderEdge \? target : null/);
  assert.match(material, /platform === 'ios' \|\| \(platform === 'android' && hasContentTarget && profile === 'bar'\)/);
  assert.match(material, /profile === 'sheet' \? 'surfaceLiquidSheet'/);
});
