import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { getRoutes } = require('../../node_modules/expo-router/build/getRoutes');

function routeKeys(directory, root = directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const current = path.join(directory, entry.name);
    if (entry.isDirectory()) return routeKeys(current, root);
    return /\.[jt]sx?$/.test(entry.name) ? [`./${path.relative(root, current)}`] : [];
  });
}

test('Expo Router keeps App and Currency settings inside the More tab Stack', () => {
  const keys = routeKeys(path.join(process.cwd(), 'src/app'));
  const context = () => ({ default: () => null });
  context.keys = () => keys;
  context.resolve = (key) => key;
  context.id = 'settings-route-test';
  const root = getRoutes(context, { skipGenerated: true });
  const tabs = root.children.find((route) => route.route === '(tabs)');
  assert.equal(tabs.type, 'layout');
  assert.deepEqual(tabs.children.map((route) => route.route).sort(), ['account', 'more', 'stats', 'transactions']);
  const more = tabs.children.find((route) => route.route === 'more');
  assert.equal(more.type, 'layout');
  assert.deepEqual(more.children.map((route) => route.route).sort(), ['currency-detail', 'currency-main', 'currency-sub', 'index', 'settings']);
});

test('More shows Currency and Settings headings in order, with App settings below Settings', () => {
  const source = readFileSync(path.join(process.cwd(), 'src/features/settings/more-screen.tsx'), 'utf8');
  const currencyHeading = source.indexOf('<CurrencyHeading>Currency</CurrencyHeading>');
  const main = source.indexOf('label="Main Currency"');
  const sub = source.indexOf('label="Sub Currency"');
  const settings = source.indexOf('accessibilityLabel="App settings"');
  const settingsHeading = source.indexOf('<CurrencyHeading>Settings</CurrencyHeading>');
  assert.ok(currencyHeading >= 0 && currencyHeading < main && main < sub && sub < settingsHeading && settingsHeading < settings);
});

test('Sub Currency renders its list heading and card only when saved Sub Currencies exist', () => {
  const source = readFileSync(path.join(process.cwd(), 'src/features/currency/sub-currency-screen.tsx'), 'utf8');
  assert.match(source, /\{subCurrencies\.length > 0 && <>\s*<CurrencyHeading>Sub Currencies<\/CurrencyHeading>\s*<View style=\{\{ gap: swipeAction\.cardGap \}\}>\{subCurrencies\.map\([\s\S]*?<\/View>\s*\{hasReferenceRates && <CurrencyMessage message="Reference rates · Frankfurter" \/>\}\s*<\/>\}/);
  assert.doesNotMatch(source, /label="None"|Use Add to select an optional Sub Currency/);
  assert.match(source, /<CurrencyHeading>Main Currency<\/CurrencyHeading>/);
  assert.match(source, /accessibilityLabel: 'Add Sub Currency'/);
});

test('Sub Currency Add uses the shared circular Back button geometry and SVG icon size', () => {
  const root = process.cwd();
  const bar = readFileSync(path.join(root, 'src/shared/ui/top-bar.tsx'), 'utf8');
  const sub = readFileSync(path.join(root, 'src/features/currency/sub-currency-screen.tsx'), 'utf8');
  const main = readFileSync(path.join(root, 'src/features/currency/main-currency-screen.tsx'), 'utf8');
  assert.match(sub, /label: '\+', icon: 'add', accessibilityLabel: 'Add Sub Currency', disabled: !canAdd/);
  assert.match(main, /label: 'Change', accessibilityLabel: 'Change Main Currency'/);
  assert.match(bar, /const hasTextAction = rightAction !== undefined && !isIconAction/);
  assert.equal((bar.match(/hasTextAction && styles\.sideWithAction/g) ?? []).length, 2);
  assert.match(bar, /isIconAction \? styles\.backButton : styles\.rightButton/);
  assert.match(bar, /\{isIconAction \? \(\s*<View style=\{\[styles\.iconCircle, \{ borderColor: colors\.backButtonBorder \}\]\}>\s*<SurfaceBackground \/>\s*<Svg accessible=\{false\} width=\{topBar\.backIconSize\} height=\{topBar\.backIconSize\}/);
  assert.match(bar, /width: topBar\.backButtonSize,\s*height: topBar\.backButtonSize,\s*borderRadius: topBar\.backButtonSize \/ 2/);
  assert.match(bar, /accessibilityState=\{\{ disabled: rightAction\.disabled \?\? false \}\}\s*disabled=\{rightAction\.disabled\}/);
});

test('Only Sub Currency list cards use compact rows without reducing the shared touch target or gutters', () => {
  const root = process.cwd();
  const ui = readFileSync(path.join(root, 'src/features/currency/currency-ui.tsx'), 'utf8');
  const sub = readFileSync(path.join(root, 'src/features/currency/sub-currency-screen.tsx'), 'utf8');
  const more = readFileSync(path.join(root, 'src/features/settings/more-screen.tsx'), 'utf8');
  const display = readFileSync(path.join(root, 'src/features/currency/currency-display-settings.tsx'), 'utf8');
  assert.match(ui, /compact = false/);
  assert.match(ui, /row: \{ minHeight: settingsRow\.minHeight, paddingVertical: settingsRow\.paddingVertical, paddingHorizontal: layout\.cardHorizontalPadding/);
  assert.match(ui, /compactRow: \{ paddingVertical: settingsRow\.compactPaddingVertical \}/);
  assert.match(ui, /labelGroup: \{ flex: 1, gap: settingsRow\.labelGap \}/);
  assert.match(ui, /compactLabelGroup: \{ gap: settingsRow\.compactLabelGap \}/);
  assert.match(ui, /card: \{ borderRadius: surfaceShape\.cornerRadius/);
  assert.match(ui, /<View style=\{\[styles\.labelGroup, compact && styles\.compactLabelGroup\]\}>/);
  assert.equal((ui.match(/styles\.row, compact && styles\.compactRow/g) ?? []).length, 2);
  assert.match(sub, /<CurrencyRow compact symbol=\{currentMain\.symbol\}/);
  assert.match(sub, /financialLabel compact onPress=\{onPress\}/);
  assert.doesNotMatch(more, /<CurrencyRow[^>]*\bcompact\b/);
  assert.doesNotMatch(display, /<CurrencyRow[^>]*\bcompact\b/);
});

test('More and Currency rows consume named settings layout tokens; TopBar consumes the action-width token', () => {
  const root = process.cwd();
  const get = (file) => readFileSync(path.join(root, file), 'utf8');
  const more = get('src/features/settings/more-screen.tsx');
  const sheet = get('src/features/currency/currency-option-sheet.tsx');
  const bar = get('src/shared/ui/top-bar.tsx');
  assert.match(more, /minHeight: settingsRow\.minHeight/);
  assert.match(more, /paddingVertical: settingsRow\.paddingVertical/);
  assert.match(sheet, /minHeight: settingsRow\.minHeight/);
  assert.match(sheet, /paddingVertical: settingsRow\.selectionPaddingVertical/);
  assert.match(bar, /sideWithAction: \{ width: topBar\.textActionSideWidth \}/);
});
