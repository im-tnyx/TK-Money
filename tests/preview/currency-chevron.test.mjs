import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const read = (file) => readFileSync(path.join(process.cwd(), 'src/features/currency', file), 'utf8');

test('Currency dropdown chevrons point down only for the expanded row', () => {
  const row = read('currency-ui.tsx');
  const settings = read('currency-display-settings.tsx');
  const controller = read('use-currency-settings.ts');
  assert.match(row, /rotate: dropdown && expanded \? '135deg' : I18nManager\.isRTL \? '225deg' : '45deg'/);
  assert.match(row, /accessibilityState=\{\{ disabled, expanded \}\}/);
  assert.match(settings, /expanded=\{active === key\} dropdown/);
  assert.match(controller, /active: activeSheet\?\.kind \?\? null/);
  for (const key of ['position', 'decimals', 'grouping']) {
    assert.ok(controller.includes("key: '" + key + "'"));
    assert.ok(controller.includes("open('" + key + "')"));
  }
});

test('Both currency detail screens use the shared active dropdown state and reset on close', () => {
  for (const file of ['main-currency-screen.tsx', 'currency-detail-screen.tsx']) {
    assert.match(read(file), /<CurrencyDisplaySettings rows=\{rows\} active=\{active\} disabled=\{disabled\}/);
  }
  const controller = read('use-currency-settings.ts');
  const sheet = read('currency-option-sheet.tsx');
  assert.match(controller, /function dismiss\(\) \{\s*if \(!pending\.current && !isSaving\) \{ setActiveSheet\(null\); setError\(null\); \}/);
  assert.match(controller, /if \(saved\) \{\s*setActiveSheet\(null\)/);
  assert.match(controller, /return \(\) => \{ focused\.current = false; setActiveSheet\(null\); setError\(null\); \}/);
  assert.match(sheet, /onRequestClose=\{onDismiss\}/);
  assert.match(sheet, /onPress=\{onPressDismiss\}/);
});

test('Currency preview and display settings have no redundant visible caption or heading', () => {
  const ui = read('currency-ui.tsx');
  const preview = ui.slice(ui.indexOf('export function CurrencyPreview('), ui.indexOf('export function CurrencyMessage('));
  const settings = read('currency-display-settings.tsx');
  assert.doesNotMatch(preview, /Display preview only/);
  assert.match(preview, /accessibilityLabel=\{'Example amount: ' \+ preview\}/);
  assert.match(preview, />\{label\}<\/Text>/);
  assert.match(preview, />\{preview\}<\/Text>/);
  assert.doesNotMatch(settings, /CurrencyHeading|Display Settings/);
  assert.match(settings, /<CurrencyCard>/);
  assert.match(settings, /expanded=\{active === key\} dropdown/);
  assert.match(read('main-currency-screen.tsx'), /<CurrencyPreview label=\{label\} preview=\{preview\}/);
  assert.match(read('currency-detail-screen.tsx'), /<CurrencyReferencePreview label=\{label\} preview=\{preview\}/);
  for (const file of ['main-currency-screen.tsx', 'currency-detail-screen.tsx']) {
    assert.match(read(file), /<CurrencyDisplaySettings rows=\{rows\}/);
  }
});

test('reference lookup is shared by hydrated Sub list and detail only', () => {
  const detail = read('use-currency-detail.ts');
  const sub = read('use-sub-currency.ts');
  const lifecycle = read('use-reference-rate.ts');
  const screen = read('sub-currency-screen.tsx');
  assert.match(detail, /const base = view\.screenProps\.isReady \? view\.screenProps\.detailCode : null/);
  assert.match(detail, /useReferenceRate\(base, mainCode\)/);
  assert.match(sub, /useReferenceRates\(view\.screenProps\.isReady \? subCodes : \[\], mainCode\)/);
  assert.match(lifecycle, /filter\(\(base\) => isCurrencyCode\(base\) && base !== quote\)/);
  assert.match(lifecycle, /if \(!selected\.length\) \{ setState\(null\); return; \}/);
  assert.match(lifecycle, /return \(\) => \{ controller\.abort\(\); \}/);
  assert.match(lifecycle, /!controller\.signal\.aborted && current\?\.key === key/);
  assert.match(lifecycle, /state\?\.key === key \? state\.results : \{\}/);
  assert.match(lifecycle, /\(rate\) => publish\(\{ base, quote, status: 'ready', rate \}\)/);
  assert.match(lifecycle, /\(\) => publish\(\{ base, quote, status: 'unavailable', rate: null \}\)/);
  assert.match(screen, /label=\{referenceLabel\} subtitle=\{referenceSubtitle\}/);
  assert.match(screen, /financialLabel compact onPress=\{onPress\}/);
  assert.doesNotMatch(read('use-main-currency.ts'), /getReferenceRate|useReferenceRate/);
});

test('Number Format sheet shows examples but the settings row retains its short label', () => {
  const controller = read('use-currency-settings.ts');
  assert.match(controller, /label: 'Number Format', value: groupings\.find\(\(option\) => option\.value === grouping\)!\.label/);
  assert.match(controller, /kind === 'grouping' && code && display/);
  assert.match(controller, /label: label \+ ' \(' \+ formatCurrencyPreview\(code, \{ position: 'none', decimalDigits: 0, grouping: value \}, 1_000_000\) \+ '\)'/);
  assert.match(controller, /selected: grouping === value,\s*onPress: \(\) => chooseDisplay\(\{ grouping: value \}, display\.grouping === value\)/);
});
