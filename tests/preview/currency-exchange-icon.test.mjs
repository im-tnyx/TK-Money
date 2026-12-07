import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import test from 'node:test';

const read = (file) => readFileSync(file, 'utf8');

test('Auto Pay uses only the shared SVG arrows, independent of draft currency and font', () => {
  const credit = read('src/features/accounts/credit-card-fields.tsx');
  const row = read('src/features/accounts/account-form-fields.tsx');
  const roles = read('src/shared/theme/tokens/typography/roles.ts');
  assert.match(credit, /<AccountFieldRow leading=\{\{ icon: 'autoPay' \}\} reserveCaption=\{false\}>/);
  assert.match(credit, /<Toggle value=\{false\} disabled accessibilityLabel="Auto Pay" accessibilityHint="Not available yet" \/>/);
  assert.match(row, /autoPay: 'currency_exchange_arrows'/);
  assert.match(row, /<MaterialSymbol name=\{fieldSymbols\[icon\]\} size=\{accountFormTokens\.leading\.iconSize\} color=\{color\}/);
  assert.doesNotMatch(credit + row + roles, /CurrencyExchangeIcon|currencyExchange:|currencyExchangeSymbol/);
  assert.equal(existsSync('src/shared/ui/currency-exchange-icon.tsx'), false);
  assert.doesNotMatch(credit + row, /react-native-svg|<Path\b/);
});

test('the shared material catalog preserves the pinned outer contours and excludes center currency', () => {
  const icons = read('src/shared/ui/material-symbol.tsx');
  const path = icons.match(/currency_exchange_arrows: \{\s*weight: 300, viewBox: '0 -960 960 960',\s*d: '([^']+)'/)?.[1];
  assert.ok(path);
  assert.ok(path.startsWith('M480-60q-117 0-212.35-57.93'));
  assert.ok(path.includes('ZM60.39-490q2.69-87.15'));
  assert.equal((path.match(/M/g) ?? []).length, 2);
  assert.doesNotMatch(path, /m-28\.31-147\.69|628\.31-420/);
});
