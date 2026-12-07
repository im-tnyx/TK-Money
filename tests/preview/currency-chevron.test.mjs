import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const read = (file) => readFileSync(path.join(process.cwd(), 'src/features/currency', file), 'utf8');

test('Currency dropdown chevrons point down only for the expanded row', () => {
  const row = readFileSync(path.join(process.cwd(), 'src/shared/ui/selection-row.tsx'), 'utf8');
  const settings = read('currency-display-settings.tsx');
  const controller = read('use-currency-settings.ts');
  assert.match(row, /<DisclosureIndicator expanded=\{dropdown && expanded === true\} compact/);
  assert.match(row, /accessibilityState=\{\{ disabled, expanded, checked \}\}/);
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
  assert.match(sheet, /onDismiss=\{onDismiss\} onPressDismiss=\{onPressDismiss\}/);
  assert.match(sheet, /dismissDisabled=\{interactionDisabled\}/);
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
  assert.match(settings, /<Card>/);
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

test('Currency sheets use immediate onPress activation and retain a visibility-controlled Modal during dismissal', () => {
  const controller = read('use-currency-settings.ts');
  const sheet = read('currency-option-sheet.tsx');
  const row = readFileSync(path.join(process.cwd(), 'src/shared/ui/selection-row.tsx'), 'utf8');
  assert.match(row, /accessibilityState=\{\{ disabled, expanded, checked \}\} disabled=\{disabled\} onPress=\{onPress\}/);
  assert.match(controller, /function open\(kind: Picker, haptic = true\) \{\s*if \(activeSheet !== null \|\| disabled \|\| pending\.current \|\| \(kind === 'add' && !canAdd\)\) return;\s*setError\(null\);\s*setActiveSheet\(\{ kind \}\);\s*if \(haptic\) tap\(\);\s*\}/);
  assert.match(controller, /const presentedSheet = activeSheet \?\? sheetState\.last/);
  assert.match(controller, /last: next \?\? current\.last/);
  assert.match(controller, /sheet = \{ visible: activeSheet !== null,/);
  assert.match(controller, /usePreventRemove\(activeSheet !== null \|\| isSaving,/);
  assert.match(sheet, /const visible = sheet\?\.visible === true/);
  assert.match(sheet, /const interactionDisabled = !visible \|\| isSaving/);
  assert.match(sheet, /const onDismiss = visible \? sheet\?\.onDismiss : undefined/);
  assert.match(sheet, /const onPressDismiss = visible \? sheet\?\.onPressDismiss : undefined/);
  assert.doesNotMatch(sheet, /if \(!sheet\) return null/);
  assert.match(sheet, /<BottomSheet visible=\{visible\} contentMounted=\{sheet !== null\} title=\{title\}/);
  assert.match(sheet, /dismissDisabled=\{interactionDisabled\} onDismiss=\{onDismiss\} onPressDismiss=\{onPressDismiss\}/);
  const shell = readFileSync(path.join(process.cwd(), 'src/shared/ui/bottom-sheet.tsx'), 'utf8');
  assert.match(shell, /<Modal visible=\{visible\} transparent animationType=\{reduceMotion \? 'none' : 'fade'\}\s*onRequestClose=\{requestDismiss\}/);
  assert.equal((sheet.match(/disabled=\{interactionDisabled\}/g) ?? []).length, 1);
  assert.match(shell, /const blocked = isSheetDismissBlocked\(visible, dismissDisabled\)/);
});

test('Only currency screens opt into the larger Android elastic drag capture distance', () => {
  for (const file of ['main-currency-screen.tsx', 'sub-currency-screen.tsx', 'currency-detail-screen.tsx']) {
    assert.match(read(file), /<SettingsScaffold[^>]*elasticPullCaptureDistance=\{SETTINGS_ELASTIC_PULL_CAPTURE_DISTANCE\.currency\}/);
  }
  const settings = (file) => readFileSync(path.join(process.cwd(), 'src/features/settings', file), 'utf8');
  assert.match(settings('settings-scaffold.tsx'), /useSettingsScaffold\(elasticPullCaptureDistance\)/);
  assert.match(settings('use-settings-scaffold.ts'), /useSettingsScaffold\(elasticPullCaptureDistance: number = SETTINGS_ELASTIC_PULL_CAPTURE_DISTANCE\.standard\)/);
  assert.match(settings('use-settings-scaffold.ts'), /captureDistance: elasticPullCaptureDistance/);
  assert.match(settings('android-elastic-pull.ts'), /captureDistance = SETTINGS_ELASTIC_PULL_CAPTURE_DISTANCE\.standard/);
  assert.match(settings('android-elastic-pull.ts'), /platform === 'android' && !reduceMotion && getScrollOffset\(\) <= 0\s*&& dy > captureDistance && dy > Math\.abs\(dx\) \* 1\.5/);
  assert.doesNotMatch(settings('more-screen.tsx'), /elasticPullCaptureDistance/);
  assert.doesNotMatch(settings('app-settings-screen.tsx'), /elasticPullCaptureDistance/);
});

test('Currency Add uses the shared eligibility rule for both availability and picker options', () => {
  const controller = read('use-currency-settings.ts');
  const screen = read('sub-currency-screen.tsx');
  const list = read('use-sub-currency.ts');
  assert.match(controller, /const availableSubCurrencies = getAvailableSubCurrencies\(preferences\)/);
  assert.match(controller, /const canAdd = !disabled && availableSubCurrencies\.length > 0/);
  assert.match(controller, /options = availableSubCurrencies\.map\(/);
  assert.doesNotMatch(controller, /preferences\.subCodes\.length\s*<\s*\d/);
  assert.doesNotMatch(screen, /MAX_SUB_CURRENCIES|getAvailableSubCurrencies|subCurrencies\.length\s*>=?\s*[1-9]/);
  assert.match(screen, /disabled: !canAdd/);
  assert.match(controller, /preferences\.subCodes\.length > MAX_SUB_CURRENCIES/);
  assert.match(screen, /message=\{subCurrencyLimitMessage\}/);
  assert.match(list, /currencyReferenceSymbol\(item\.code\)/);
});
