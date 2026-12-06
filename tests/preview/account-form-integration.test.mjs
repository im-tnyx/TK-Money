import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = (path) => readFileSync(path, 'utf8');

test('account currency selector has circular token-owned icons, visible ISO identity and trailing scrollable layout', () => {
  const selector = read('src/shared/ui/currency-selector.tsx');
  const tokens = read('src/shared/theme/tokens/components/account-form.ts');
  const fields = read('src/features/accounts/account-form-fields.tsx');
  assert.match(tokens, /radius: radius\.full/);
  assert.match(selector, /width: currencySelectorTokens\.iconSize, height: currencySelectorTokens\.iconSize/);
  assert.match(selector, /borderRadius: currencySelectorTokens\.radius/);
  assert.match(selector, /<ScrollView horizontal keyboardShouldPersistTaps="handled" nestedScrollEnabled/);
  assert.match(selector, /viewport: \{ flexGrow: 0, flexShrink: 1, minWidth: currencySelectorTokens\.touchSize \}/);
  assert.match(selector, /choices\.length \* currencySelectorTokens\.touchSize/);
  assert.match(selector, /justifyContent: 'flex-end'/);
  assert.doesNotMatch(selector, /flexWrap:/);
  assert.match(fields, /<View style=\{referenceLayout \? styles\.referenceRow : styles\.amountRow\}>[\s\S]*?<InputField key=\{moneyInputKey\}[\s\S]*?grow \/>\s*<\/View>\s*\{choices\}\s*<\/View>/);
  assert.match(fields, /amountInputWithChoices: \{ minWidth: accountFormTokens\.amountInputMinWidth \}/);
  assert.match(tokens, /amountInputMinWidth: size\.dp88/);
  assert.match(selector, />\{code\}<\/Text>/);
  assert.match(selector, /accessibilityState=\{\{ checked: selected, disabled \}\}/);
  assert.doesNotMatch(fields, /maxWidth: '56%'|currencyChoice:|referenceCurrency|<ScrollView/);
});

test('flat Credit Card, filled sheet actions and Bank action primitives', () => {
  const credit = read('src/features/accounts/credit-card-fields.tsx');
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const custom = read('src/features/accounts/custom-group-sheet.tsx');
  assert.doesNotMatch(credit, /<Card\b/);
  assert.match(bank, /<Button iconOnly/);
  assert.match(bank, /<Button label="\+ Add"/);
  assert.match(bank, /label="Apply"[^\n]*variant="filled"/);
  assert.match(custom, /variant="filled" tone=\{deleting/);
});

test('date grid, disclosure and form geometry use shared owners', () => {
  const credit = read('src/features/accounts/credit-card-fields.tsx');
  const calendar = read('src/features/accounts/calendar-date-choices.tsx');
  const row = read('src/shared/ui/selection-row.tsx');
  const grid = read('src/features/accounts/date-choice-grid.tsx');
  const input = read('src/shared/ui/input-field.tsx');
  assert.match(credit, /<DateChoiceGrid choices=\{choices\}/);
  assert.match(calendar, /<DateChoiceGrid choices=\{choices\}/);
  assert.match(row, /<DisclosureIndicator expanded=\{dropdown && expanded === true\}/);
  assert.match(grid, /minHeight: accountFormTokens\.touchSize/);
  assert.match(input, /numeric \? financialFontStyle\('400'\) : fontStyle\('400'\)/);
});
