import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const read = (file) => readFileSync(path.join(process.cwd(), file), 'utf8');

test('Main Currency Change retains the themed toolbar pill, symmetric slots and text fit', () => {
  const bar = read('src/shared/ui/top-bar.tsx');
  const button = read('src/shared/ui/button.tsx');
  const main = read('src/features/currency/main-currency-screen.tsx');
  assert.match(main, /label: 'Change', accessibilityLabel: 'Change Main Currency', disabled, onPress: onChange/);
  assert.match(bar, /<Button presentation="toolbar" variant="outline" tone="accent"\s*label=\{rightAction\.label\}/);
  assert.equal((bar.match(/hasTextAction && styles\.sideWithAction/g) ?? []).length, 2);
  assert.match(bar, /sideWithAction: \{ width: topBar\.textActionSideWidth \}/);
  assert.match(bar, /leadingAction: \{ width: topBar\.backButtonSize \+ topBar\.sidePadding \* 2, height: '100%' \}/);
  assert.match(button, /toolbarTextSlot: \{ alignItems: 'flex-end', paddingEnd: buttonTokens\.toolbar\.endPadding \}/);
  assert.match(button, /toolbarTextVisual: \{ width: '100%', paddingHorizontal: buttonTokens\.toolbar\.textHorizontalPadding \}/);
  assert.match(button, /numberOfLines=\{toolbar \? 1 : undefined\} adjustsFontSizeToFit=\{toolbar \? true : undefined\}/);
  assert.match(button, /minimumFontScale=\{toolbar \? buttonTokens\.toolbar\.minimumFontScale : undefined\}/);
});

test('Saved Sub Currency detail uses the shared toolbar delete icon and existing confirmation', () => {
  const bar = read('src/shared/ui/top-bar.tsx');
  const detail = read('src/features/currency/currency-detail-screen.tsx');
  const controller = read('src/features/currency/use-currency-settings.ts');
  assert.match(bar, /icon\?: 'add' \| 'delete' \| 'save'/);
  assert.match(bar, /const isIconAction = rightAction\?\.icon === 'add' \|\| rightAction\?\.icon === 'delete' \|\| rightAction\?\.icon === 'save'/);
  assert.match(bar, /if \(icon === 'delete'\) return \(\{ color, size \}\) => <MaterialSymbol name="delete" size=\{size\} color=\{color\} \/>/);
  assert.match(bar, /<Button presentation="toolbar" variant="outline" iconOnly\s*tone=\{rightAction\.icon === 'delete' \? 'destructive' : 'neutral'\}/);
  assert.match(bar, /icon=\{toolbarIcon\(rightAction\.icon\)\}/);
  assert.match(detail, /rightAction=\{isReady && detailCode \? \{\s*label: 'Remove Currency', icon: 'delete', accessibilityLabel: 'Remove ' \+ detailCode \+ ' currency',\s*disabled, onPress: onRemove,\s*\} : undefined\}/);
  assert.doesNotMatch(detail, /CurrencyRemoveButton/);
  assert.match(controller, /function remove\(\) \{ requestRemove\(detailCode\); \}/);
  assert.match(controller, /const target = savedSubCode\(selected, preferences\)/);
  assert.match(controller, /setActiveSheet\(\{ kind: 'confirm-remove', code: target, expected: preferences \}\)/);
  assert.match(controller, /if \(action\.type === 'remove' && mode === 'detail'\) setReturnAfterRemove\(true\)/);
  assert.match(controller, /type: 'remove', code: selected, confirmed: true/);
});

test('TopBar delegates rendering and touch guards to Button but retains semantic icons and one haptic', () => {
  const bar = read('src/shared/ui/top-bar.tsx');
  const button = read('src/shared/ui/button.tsx');
  assert.equal((bar.match(/<Button\b/g) ?? []).length, 3);
  assert.doesNotMatch(bar, /<Pressable\b|borderRadius:|styles\.iconCircle|styles\.textPill/);
  assert.match(bar, /<Button presentation="toolbar" variant="outline" tone="neutral" iconOnly\s*icon=\{toolbarIcon\(backIcon\)\}/);
  assert.match(bar, /if \(icon === 'back'\) return \(\{ color, size \}\) => <MaterialSymbol name=\{I18nManager\.isRTL \? 'chevron_right' : 'chevron_left'\} size=\{size\} color=\{color\}/);
  assert.match(bar, /if \(icon === 'close'\) return \(\{ color, size \}\) => <MaterialSymbol name="close" size=\{size\} color=\{color\}/);
  assert.doesNotMatch(bar, /react-native-svg|<Svg\b|<Path\b/);
  assert.match(bar, /onPress=\{\(\) => \{ tap\(\); onBack\(\); \}\}/);
  assert.equal((bar.match(/if \(rightAction\.disabled\) return; tap\(\); rightAction\.onPress\(\);/g) ?? []).length, 2);
  assert.match(button, /toolbarSlot: \{ flex: 1, alignItems: 'center', justifyContent: 'center' \}/);
  assert.match(button, /toolbarVisual: \{\s*height: buttonTokens\.toolbar\.visualSize, borderWidth: StyleSheet\.hairlineWidth/);
  assert.match(button, /toolbarCircle: \{ width: buttonTokens\.toolbar\.visualSize \}/);
  assert.match(button, /<SurfaceBackground \/>\s*\{content\}/);
  assert.doesNotMatch(button, /useHapticFeedback/);
});

test('Add Account keeps the disabled circular Save symbol visible without enabling saving or feedback', () => {
  const bar = read('src/shared/ui/top-bar.tsx');
  const button = read('src/shared/ui/button.tsx');
  const screen = read('src/features/accounts/add-account-screen.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  assert.match(controller, /saveAction: \{ label: 'Save', icon: 'save' as const, accessibilityLabel: 'Save Account', disabled: true, onPress: \(\) => \{\} \}/);
  assert.match(screen, /<TopBar title="Add Account"[^\n]*rightAction=\{saveAction\}/);
  assert.match(bar, /const disabledSave = rightAction\?\.icon === 'save' && rightAction\.disabled === true/);
  assert.match(bar, /disabled=\{rightAction\.disabled\}\s*keepDisabledVisible=\{disabledSave\}\s*accessibilityHint=\{disabledSave \? 'Saving is not available yet' : undefined\}/);
  assert.match(bar, /if \(icon === 'save'\) return \(\{ color, size \}\) => <MaterialSymbol name="save" size=\{size\} color=\{color\} \/>/);
  assert.doesNotMatch(bar, /M3 10 L8 15 L17 5/);
  assert.match(button, /const visibleDisabled = toolbar && props\.keepDisabledVisible === true && disabled && !loading/);
  assert.match(button, /resolveToolbarButtonAppearance\(colors, tone, visibleDisabled\)/);
  assert.match(button, /shouldMuteButton\(pressed, blocked, visibleDisabled\) && styles\.muted/);
  assert.match(button, /accessibilityState=\{\{ disabled: blocked, busy: loading \}\}/);
  assert.match(button, /disabled=\{blocked\}/);
  assert.match(button, /onPress=\{\(\) => \{ if \(!blocked\) onPress\(\); \}\}/);
});
