import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const read = (file) => readFileSync(path.join(process.cwd(), file), 'utf8');
const account = (file) => read('src/features/accounts/' + file);

test('shared InputField is one controlled native input with governed styles and no feature logic', () => {
  const input = read('src/shared/ui/input-field.tsx');
  assert.equal((input.match(/<TextInput\b/g) ?? []).length, 1);
  assert.match(input, /InputFieldVariant = 'plain' \| 'outline' \| 'soft-outline'/);
  assert.match(input, /InputFieldTextRole = 'body' \| 'amount' \| 'display-name' \| 'display-amount'/);
  assert.match(input, /accessibilityState=\{\{ disabled \}\} editable=\{!disabled\}/);
  assert.match(input, /value=\{value\} onChangeText=\{\(text\) => \{ if \(!disabled\) onChangeText\(text\); \}\}/);
  assert.match(input, /placeholder=\{placeholder\} placeholderTextColor=\{colors\.textSecondary\}/);
  assert.match(input, /keyboardType=\{keyboardType\} maxLength=\{maxLength\}/);
  assert.match(input, /autoCapitalize=\{autoCapitalize\} autoCorrect=\{autoCorrect\} multiline=\{multiline\}/);
  assert.match(input, /numeric \? typographyTokens\.financialAmount : typographyTokens\.body/);
  assert.match(input, /textRole === 'display-name' && \[inputTokens\.displayName, fontStyle\('600'\)\]/);
  assert.match(input, /textRole === 'display-amount' && \[inputTokens\.displayAmount, financialFontStyle\('400'\)\]/);
  assert.match(input, /plain: inputTokens\.plain/);
  assert.match(input, /outline: inputTokens\.outline/);
  assert.match(input, /'soft-outline': \{ \.\.\.inputTokens\.softOutline, borderWidth: StyleSheet\.hairlineWidth \}/);
  assert.match(input, /grow: \{ flex: 1, minWidth: 0 \}/);
  assert.doesNotMatch(input, /useState\(|useEffect\(|useRef\(|useRouter|useHapticFeedback|AsyncStorage|fetch\(|parseFloat\(|parseInt\(|maxHeight:/);
});

test('account name and money wrappers keep raw values, native currency remount and reference styling', () => {
  const fields = account('account-form-fields.tsx');
  assert.match(fields, /<InputField accessibilityLabel=\{label\} disabled=\{disabled\}\s*value=\{value\} onChangeText=\{onChange\} placeholder=\{label\}/);
  assert.match(fields, /textRole=\{referenceLayout \? 'display-name' : 'body'\} grow=\{referenceLayout\}/);
  assert.match(fields, /<InputField key=\{currencyCode\} accessibilityLabel=\{label \+ ', ' \+ currencyCode\} disabled=\{disabled\}\s*value=\{value\} onChangeText=\{onChange\} placeholder="0" keyboardType="decimal-pad"/);
  assert.match(fields, /textRole=\{referenceLayout \? 'display-amount' : 'amount'\} grow/);
  assert.match(fields, /accessibilityRole="radio"/);
  assert.match(fields, /referenceLayout && choices/);
  assert.match(fields, /amountSize: inputTokens\.displayAmount\.fontSize/);
});

test('loan rate, investment tenure, Bank nickname and Custom Group name retain their native options', () => {
  const loan = account('loan-fields.tsx');
  const investment = account('investment-fields.tsx');
  const bank = account('bank-payment-modes.tsx');
  const custom = account('custom-group-sheet.tsx');
  assert.match(loan, /<InputField accessibilityLabel="Interest Rate \(%\), optional" disabled=\{disabled\}\s*value=\{interestRate\} onChangeText=\{onInterestRate\} keyboardType="decimal-pad" placeholder="0"\s*textRole="amount" grow/);
  assert.match(investment, /<InputField accessibilityLabel="Tenure \(Months\), optional" disabled=\{disabled\}\s*value=\{tenure\} onChangeText=\{onTenure\} keyboardType="number-pad" maxLength=\{INVESTMENT_TENURE_MAX_LENGTH\}/);
  assert.match(bank, /<InputField accessibilityLabel="Payment Mode Name" disabled=\{disabled\} variant="outline"\s*value=\{name\} onChangeText=\{onName\} maxLength=\{BANK_MODE_NAME_MAX_LENGTH\}/);
  assert.match(custom, /<InputField key=\{sheet\.key\} accessibilityLabel="Group Name" disabled=\{disabled\} variant="soft-outline"\s*value=\{sheet\.name\} onChangeText=\{sheet\.onName\} autoCapitalize="words" autoCorrect=\{false\} multiline=\{false\}\s*maxLength=\{MAX_CUSTOM_GROUP_NAME_LENGTH\}/);
  for (const source of [account('account-form-fields.tsx'), loan, investment, bank, custom]) {
    assert.match(source, /import \{ InputField \} from '\.\.\/\.\.\/shared\/ui\/input-field'/);
    assert.doesNotMatch(source, /\bTextInput\b/);
  }
});
