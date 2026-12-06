import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

test('Main Currency Change uses a themed pill with the Back button height and border', () => {
  const root = process.cwd();
  const bar = readFileSync(path.join(root, 'src/shared/ui/top-bar.tsx'), 'utf8');
  const main = readFileSync(path.join(root, 'src/features/currency/main-currency-screen.tsx'), 'utf8');
  assert.match(main, /label: 'Change', accessibilityLabel: 'Change Main Currency', disabled, onPress: onChange/);
  assert.match(bar, /<View style=\{\[styles\.textPill, \{ borderColor: colors\.backButtonBorder \}\]\}>\s*<SurfaceBackground \/>\s*<Text numberOfLines=\{1\} adjustsFontSizeToFit/);
  assert.match(bar, /textPill: \{\s*width: '100%',\s*height: topBar\.backButtonSize,\s*borderRadius: topBar\.backButtonSize \/ 2,\s*borderWidth: StyleSheet\.hairlineWidth/);
  assert.match(bar, /rightButton: \{ flex: 1, justifyContent: 'center', alignItems: 'flex-end', paddingEnd: topBar\.sidePadding \}/);
  assert.match(bar, /styles\.actionLabel, \{ color: colors\.accent \}/);
});

test('Saved Sub Currency detail uses the shared circular delete icon instead of a body button', () => {
  const root = process.cwd();
  const bar = readFileSync(path.join(root, 'src/shared/ui/top-bar.tsx'), 'utf8');
  const detail = readFileSync(path.join(root, 'src/features/currency/currency-detail-screen.tsx'), 'utf8');
  const controller = readFileSync(path.join(root, 'src/features/currency/use-currency-settings.ts'), 'utf8');
  assert.match(bar, /icon\?: 'add' \| 'delete'/);
  assert.match(bar, /const isIconAction = rightAction\?\.icon === 'add' \|\| rightAction\?\.icon === 'delete'/);
  assert.match(bar, /d=\{rightAction\.icon === 'delete'/);
  assert.match(bar, /isIconAction \? styles\.backButton : styles\.rightButton/);
  assert.match(bar, /<Svg accessible=\{false\} width=\{topBar\.backIconSize\} height=\{topBar\.backIconSize\} viewBox="0 0 20 20">\s*<Path\s+d=\{rightAction\.icon === 'delete'/);
  assert.match(detail, /rightAction=\{isReady && detailCode \? \{\s*label: 'Remove Currency', icon: 'delete', accessibilityLabel: 'Remove ' \+ detailCode \+ ' currency',\s*disabled, onPress: onRemove,\s*\} : undefined\}/);
  assert.doesNotMatch(detail, /CurrencyRemoveButton/);
  assert.match(controller, /function remove\(\) \{ requestRemove\(detailCode\); \}/);
  assert.match(controller, /const target = savedSubCode\(selected, preferences\)/);
  assert.match(controller, /setActiveSheet\(\{ kind: 'confirm-remove', code: target, expected: preferences \}\)/);
  assert.match(controller, /if \(action\.type === 'remove' && mode === 'detail'\) setReturnAfterRemove\(true\)/);
  assert.match(controller, /type: 'remove', code: selected, confirmed: true/);
});

test('Only the delete icon uses the semantic destructive foreground in the shared TopBar', () => {
  const bar = readFileSync(path.join(process.cwd(), 'src/shared/ui/top-bar.tsx'), 'utf8');
  assert.match(bar, /stroke=\{rightAction\.icon === 'delete' \? colors\.destructive : disabledSave \? colors\.textSecondary : colors\.textPrimary\}/);
  assert.equal((bar.match(/colors\.destructive/g) ?? []).length, 1);
  assert.match(bar, /stroke=\{colors\.textPrimary\}/);
  assert.match(bar, /styles\.iconCircle, \{ borderColor: colors\.backButtonBorder \}/);
  assert.match(bar, /styles\.actionLabel, \{ color: colors\.accent \}/);
});

test('Add Account keeps the disabled circular Save check visible without enabling saving or feedback', () => {
  const read = (file) => readFileSync(path.join(process.cwd(), file), 'utf8');
  const bar = read('src/shared/ui/top-bar.tsx');
  const screen = read('src/features/accounts/add-account-screen.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');

  assert.match(controller, /saveAction: \{ label: 'Save', icon: 'save' as const, accessibilityLabel: 'Save Account', disabled: true, onPress: \(\) => \{\} \}/);
  assert.match(screen, /<TopBar title="Add Account"[^\n]*rightAction=\{saveAction\}/);
  assert.match(bar, /const disabledSave = rightAction\?\.icon === 'save' && rightAction\.disabled === true/);
  assert.match(bar, /\{rightAction && \(\s*<Pressable/);
  assert.match(bar, /accessibilityState=\{\{ disabled: rightAction\.disabled \?\? false \}\}/);
  assert.match(bar, /accessibilityHint=\{disabledSave \? 'Saving is not available yet' : undefined\}/);
  assert.match(bar, /disabled=\{rightAction\.disabled\}/);
  assert.match(bar, /onPress=\{\(\) => \{ if \(rightAction\.disabled\) return; tap\(\); rightAction\.onPress\(\); \}\}/);
  assert.match(bar, /\(pressed \|\| \(rightAction\.disabled && !disabledSave\)\) && styles\.pressed/);
  assert.match(bar, /rightAction\.icon === 'save' \? 'M3 10 L8 15 L17 5'/);
  assert.match(bar, /stroke=\{rightAction\.icon === 'delete' \? colors\.destructive : disabledSave \? colors\.textSecondary : colors\.textPrimary\}/);
});
