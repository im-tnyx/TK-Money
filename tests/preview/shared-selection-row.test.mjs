import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
const read = (file) => readFileSync(path.join(process.cwd(), file), 'utf8');

test('SelectionRow owns shared geometry, optional slots, disclosure and accessible interactions', () => {
  const row = read('src/shared/ui/selection-row.tsx');
  assert.equal((row.match(/<Pressable\b/g) ?? []).length, 1);
  assert.match(row, /\{leading\}[\s\S]*?\{valueLeading\}[\s\S]*?\{trailing\}/);
  assert.match(row, /onPress && showChevron/);
  assert.match(row, /<DisclosureIndicator expanded=\{dropdown && expanded === true\} compact/);
  assert.match(row, /accessibilityState=\{\{ disabled, expanded, checked \}\} disabled=\{disabled\} onPress=\{onPress\}/);
  assert.match(row, /accessibilityActions=\{onDelete && !disabled/);
  assert.match(row, /event\.nativeEvent\.actionName === 'delete'\) onDelete\(\)/);
  assert.match(row, /feedback === 'subtle' \? pressed && styles\.pressed : \(pressed \|\| disabled\) && styles\.dim/);
  assert.match(row, /resolvedSurfaceStyle === 'glass' \? colors\.surfaceLiquidBorder : colors\.surfaceBorder/);
  assert.match(read('src/shared/ui/disclosure-indicator.tsx'), /disclosureTokens\.compactSize/);
  assert.match(read('src/shared/ui/disclosure-indicator.tsx'), /const name = expanded \? 'keyboard_arrow_down' : I18nManager\.isRTL \? 'chevron_left' : 'chevron_right'/);
  assert.match(read('src/shared/ui/disclosure-indicator.tsx'), /<MaterialSymbol name=\{name\} size=\{size\}/);
  assert.doesNotMatch(row, /useRouter|useHapticFeedback|AsyncStorage|useState\(|useEffect\(/);
});

test('shared rows preserve navigation, dropdown, switch and whole-card swipe composition', () => {
  const more = read('src/features/settings/more-screen.tsx');
  const settings = read('src/features/settings/app-settings-screen.tsx');
  const groups = read('src/features/accounts/account-groups-screen.tsx');
  const sub = read('src/features/currency/sub-currency-screen.tsx');
  const display = read('src/features/currency/currency-display-settings.tsx');
  const currency = read('src/features/currency/currency-ui.tsx');
  for (const source of [more, settings, groups, sub, display]) {
    assert.match(source, /import \{ SelectionRow \} from '\.\.\/\.\.\/shared\/ui\/selection-row'/);
    assert.doesNotMatch(source, /<CurrencyRow|styles\.chevron\b/);
  }
  assert.equal((more.match(/<SelectionRow\b/g) ?? []).length, 5);
  assert.match(settings, /expanded=\{activeGroup === group\} dropdown separator=\{index > 0\}/);
  assert.match(settings, /<SelectionRow label="Haptic feedback" accessibilityRole="switch"[\s\S]*?checked=\{hapticsOn\}[\s\S]*?showChevron=\{false\} onPress=\{toggleHaptics\}/);
  assert.match(groups, /<SelectionRow key=\{id\} label=\{label\} separator=\{index > 0\} leading=\{<AccountGroupIcon group=\{id\} \/>\}/);
  assert.doesNotMatch(groups, /Show Descriptions|showDescriptions|onToggleDescriptions/);
  for (const source of [groups, sub]) assert.match(source, /<SwipeDeleteRow[\s\S]*?<Card><SelectionRow[\s\S]*?<\/Card>\s*<\/SwipeDeleteRow>/);
  assert.match(display, /expanded=\{active === key\} dropdown/);
  assert.match(currency, /export \{ SelectionRow as CurrencyRow \} from '\.\.\/\.\.\/shared\/ui\/selection-row'/);
  assert.doesNotMatch(currency, /function CurrencyRow|styles\.chevron\b/);
});
