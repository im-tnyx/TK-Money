import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (file) => readFileSync(file, 'utf8');

test('Auto Pay uses the selected draft currency with one shared decorative exchange icon', () => {
  const credit = read('src/features/accounts/credit-card-fields.tsx');
  const row = read('src/features/accounts/account-form-fields.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  const icon = read('src/shared/ui/currency-exchange-icon.tsx');
  assert.match(credit, /<AccountFieldRow leading=\{\{ currencyExchange: currencyCode \}\} reserveCaption=\{false\}>/);
  assert.match(credit, /<Toggle value=\{false\} disabled accessibilityLabel="Auto Pay" accessibilityHint="Not available yet" \/>/);
  assert.match(controller, /currencyCode: draft\.currency/);
  assert.match(row, /<CurrencyExchangeIcon code=\{leading\.currencyExchange\} size=\{accountFormTokens\.leading\.iconSize\} color=\{color\}/);
  assert.match(icon, /<MaterialGlyph size=\{size\} color=\{color\} viewBox="0 -960 960 960" d=\{exchangeArrows\}/);
  assert.match(icon, /currencyInfo\(code\)\.symbol/);
  assert.match(icon, /typographyTokens\.currencyExchangeSymbol/);
  assert.match(icon, /allowFontScaling=\{false\}/);
  assert.match(icon, /pointerEvents="none" accessible=\{false\} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"/);
  assert.doesNotMatch(icon, /react-native-svg|<Svg\b|<Path\b|useState\(|AsyncStorage|fetch\(/);
  assert.doesNotMatch(credit + row, /autoPay: 'autorenew'|react-native-svg|<Path\b/);
});

test('exchange arrows preserve the pinned Google outer contours and exclude the static dollar subpath', () => {
  const icon = read('src/shared/ui/currency-exchange-icon.tsx');
  const path = icon.match(/const exchangeArrows = '([^']+)'/)?.[1];
  assert.ok(path);
  assert.ok(path.startsWith('M480-60q-117 0-212.35-57.93'));
  assert.ok(path.includes('ZM60.39-490q2.69-87.15'));
  assert.equal((path.match(/M/g) ?? []).length, 2);
  assert.doesNotMatch(path, /m-28\.31-147\.69|628\.31-420/);
});
