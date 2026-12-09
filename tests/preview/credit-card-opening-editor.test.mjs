import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(path, 'utf8');

test('Owner-approved Card form preserves existing inputs and adds only two calculated read-only values', () => {
  const fields = read('src/features/accounts/credit-card-fields.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  assert.match(fields, /<AccountMoneyField label="Outstanding Amount" value=\{outstandingAmount\} onChange=\{onOutstandingAmount\} \{\.\.\.currency\} \/>/);
  assert.equal((fields.match(/<AccountMoneyField\b/g) ?? []).length, 2);
  assert.match(fields, /<AccountMoneyField label="Total Credit Limit"[^]*?currencyChoices=\{currencyChoices\}/);
  assert.match(fields, /Calculated Available Limit: /);
  assert.match(fields, /Calculated Credit Utilization: /);
  assert.match(fields, /availableLimitDisplay \?\? 'Unavailable'/);
  assert.match(fields, /creditUtilizationDisplay \?\? 'Unavailable'/);
  assert.match(controller, /creditCardDraftMetrics\(cardDraft, !!current.moneyInputErrors\['credit-card'\]\?\.length\)/);
  assert.match(controller, /formatExactAccountAmount\(cardMetrics.availableLimit/);
  assert.doesNotMatch(fields, /Opening Debt|Confirm Opening Details|openingConfirmation|<Button\b|<Card\b|<BottomSheet\b|expo-sqlite/);
  assert.equal(existsSync('src/features/accounts/credit-card-opening-fields.tsx'), false);
  assert.equal(existsSync('src/features/accounts/use-isolated-v6-credit-card-editor.ts'), false);
  assert.equal(existsSync('src/features/accounts/application/credit-card-opening-editor.ts'), false);
});

test('Outstanding-first UI never routes calculated availability into the historical manual receipt or activates native V6', () => {
  const form = read('src/features/accounts/application/shared-v6-account-form.ts');
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  const fixture = read('tests/data/retained-v3-card-opening-editor-fixture.ts');
  assert.match(form, /context: retainedV3CreditCardFormContext\(session, currencies, editRevision, false, null\)/);
  assert.match(fixture, /Historical v3 confirmation regression harness/);
  assert.doesNotMatch(provider + controller, /createIsolatedSharedV6AccountOwner|createSharedV6AccountRuntime|retainedV3CreditCardFormContext|retained-v3-card-/);
  assert.match(controller, /disabled: !saveEditor.canSave \|\| exitRequested/);
});
