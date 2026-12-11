import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const read = (file) => readFileSync(path.join(process.cwd(), file), 'utf8');
const account = (file) => read('src/features/accounts/' + file);

test('shared InputField is one controlled native input with governed styles and no feature logic', () => {
  const input = read('src/shared/ui/input-field.tsx');
  assert.equal((input.match(/<TextInput\b/g) ?? []).length, 1);
  assert.match(input, /InputFieldVariant = 'plain' \| 'outline';/);
  assert.doesNotMatch(input, /soft-outline|softOutline|hairlineWidth|borderWidth:/);
  assert.match(input, /InputFieldTextRole = 'body' \| 'amount' \| 'display-name' \| 'display-amount'/);
  assert.match(input, /accessibilityState=\{\{ disabled \}\} editable=\{!disabled\}/);
  assert.match(input, /value=\{value\} onChangeText=\{\(text\) => \{\s*if \(disabled\) return;\s*onChangeText\(text\);\s*const input = nativeInput.current;\s*if \(input\?\.isFocused\(\)\) editor\?\.change\(input\);\s*\}\}/);
  assert.match(input, /placeholder=\{placeholder\} placeholderTextColor=\{colors\.textSecondary\}/);
  assert.match(input, /keyboardType=\{keyboardType\} maxLength=\{maxLength\}/);
  assert.match(input, /showSoftInputOnFocus=\{keyboardControl \? false : undefined\}/);
  assert.match(input, /submitBehavior=\{keyboardControl \? 'submit' : undefined\}/);
  assert.match(input, /onSubmitEditing=\{keyboardControl \? keyboardControl.onSubmit : undefined\}/);
  assert.match(input, /autoCapitalize=\{autoCapitalize\} autoCorrect=\{autoCorrect\} multiline=\{multiline\}/);
  assert.match(input, /numeric \? typographyTokens\.financialAmount : typographyTokens\.body/);
  assert.match(input, /textRole === 'display-name' && \[styles\.display, inputTokens\.displayName, fontStyle\('600'\)\]/);
  assert.match(input, /textRole === 'display-amount' && \[styles\.display, inputTokens\.displayAmount, financialFontStyle\('400'\)\]/);
  assert.match(input, /plain: inputTokens\.plain/);
  assert.match(input, /outline: inputTokens\.outline/);
  const tokens = read('src/shared/theme/tokens/components/input.ts');
  const primitives = read('src/shared/theme/tokens/primitive/values.ts');
  assert.match(tokens, /const inputMinHeight = size\.dp46;/);
  assert.match(tokens, /plain: \{ minHeight: inputMinHeight \}/);
  assert.match(tokens, /outline: \{ minHeight: inputMinHeight, borderWidth: selectionBorder\.unselected, borderRadius: radius\.xl \}/);
  assert.doesNotMatch(tokens, /size\.dp48|height:|maxHeight:/);
  assert.match(primitives, /dp1: 1,/);
  assert.doesNotMatch(primitives, /dp\d+_\d+:/);
  assert.doesNotMatch(tokens, /softOutline|soft-outline/);
  assert.match(input, /padding\?: keyof typeof inputTokens\.padding/);
  assert.match(input, /variant = 'plain', padding = 'none'/);
  assert.match(input, /styles\[variant\], inputTokens\.padding\[padding\], grow && styles\.grow/);
  assert.match(tokens, /none: \{ paddingHorizontal: 0, paddingVertical: 0 \}/);
  assert.match(tokens, /inset: \{ paddingHorizontal: spacing\.md, paddingVertical: spacing\.sm \}/);
  assert.match(input, /grow: \{ flex: 1, minWidth: 0 \}/);
  assert.doesNotMatch(input, /useState\(|useEffect\(|useRef\(|useRouter|useHapticFeedback|AsyncStorage|fetch\(|parseFloat\(|parseInt\(|maxHeight:/);
});

test('account name and money wrappers retain one input, currency remount and uniform display styling', () => {
  const fields = account('account-form-fields.tsx');
  assert.match(fields, /<InputField accessibilityLabel=\{label\} disabled=\{disabled\}\s*value=\{value\} onChangeText=\{onChange\} placeholder=\{label\}/);
  assert.match(fields, /textRole="display-name" grow/);
  assert.match(fields, /<InputField key=\{moneyInputKey\} accessibilityLabel=\{label \+ ', ' \+ currencyCode\} disabled=\{disabled\}\s*value=\{keypad.value\} onChangeText=\{keypad.onChange\} placeholder="0" accessibilityHint=\{hint\}\s*keyboardType=\{keypad.control \? 'default' : allowNegative \? Platform.OS === 'ios' \? 'numbers-and-punctuation' : 'numeric' : 'decimal-pad'\}\s*keyboardControl=\{keypad.control\}/);
  assert.match(fields, /textRole="display-amount" grow/);
  assert.match(read('src/shared/ui/currency-selector.tsx'), /accessibilityRole="radio"/);
  assert.match(fields, /<CurrencySelector choices=\{currencyChoices\} disabled=\{disabled\}/);
  assert.match(fields, /typographyTokens\.accountCurrencySymbol, fontStyle\('600'\)/);
});

test('loan rate, investment tenure, Bank nickname and Custom Group name retain their native options', () => {
  const loan = account('loan-fields.tsx');
  const investment = account('investment-fields.tsx');
  const bank = account('bank-payment-modes.tsx');
  const custom = account('custom-group-sheet.tsx');
  assert.match(loan, /<InputField accessibilityLabel="Interest Rate \(%\), optional" disabled=\{disabled\}\s*value=\{interestRate\} onChangeText=\{onInterestRate\} keyboardType="decimal-pad" placeholder="0"\s*textRole="display-amount" grow/);
  assert.match(investment, /<InputField accessibilityLabel="Tenure \(Months\), optional" disabled=\{disabled\}\s*value=\{tenure\} onChangeText=\{onTenure\} keyboardType="number-pad" maxLength=\{INVESTMENT_TENURE_MAX_LENGTH\}/);
  assert.match(bank, /<InputField accessibilityLabel="Payment Mode Name" disabled=\{disabled\} variant="outline" padding="inset"\s*value=\{name\} onChangeText=\{onName\} maxLength=\{BANK_MODE_NAME_MAX_LENGTH\}/);
  assert.match(custom, /<InputField key=\{sheet\.key\} accessibilityLabel="Group Name" disabled=\{disabled\} variant="outline" padding="inset"\s*value=\{sheet\.name\} onChangeText=\{sheet\.onName\} autoCapitalize="words" autoCorrect=\{false\} multiline=\{false\}\s*maxLength=\{MAX_CUSTOM_GROUP_NAME_LENGTH\}/);
  for (const source of [account('account-form-fields.tsx'), loan, investment, bank, custom]) {
    assert.match(source, /import \{ InputField \} from '\.\.\/\.\.\/shared\/ui\/input-field'/);
    assert.doesNotMatch(source, /\bTextInput\b/);
  }
});

test('plain account inputs use the zero default and only existing outlined editors opt into an inset', () => {
  for (const file of ['account-form-fields.tsx', 'loan-fields.tsx', 'investment-fields.tsx']) {
    assert.doesNotMatch(account(file), /<InputField[^>]*\bpadding=/);
  }
  for (const file of ['bank-payment-modes.tsx', 'custom-group-sheet.tsx']) {
    assert.match(account(file), /<InputField[^>]*variant="outline" padding="inset"/);
  }
});
