import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(path, 'utf8');

test('Owner-approved Card form preserves existing inputs and adds only two calculated read-only values', () => {
  const fields = read('src/features/accounts/credit-card-fields.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  assert.match(fields, /<AccountMoneyField label="Outstanding Amount" value=\{outstandingAmount\} onChange=\{onOutstandingAmount\} \{\.\.\.currency\} amountField="outstandingAmount" \/>/);
  assert.equal((fields.match(/<AccountMoneyField\b/g) ?? []).length, 2);
  assert.match(fields, /<AccountMoneyField label="Total Credit Limit"[^]*?currencyChoices=\{currencyChoices\}/);
  assert.match(fields, /Calculated Available Limit: /);
  assert.match(fields, /Calculated Credit Utilization: /);
  assert.match(fields, /availableLimitDisplay \?\? '\\u2014'/);
  assert.match(fields, /creditUtilizationDisplay \?\? '\\u2014'/);
  assert.doesNotMatch(fields, /Unavailable/);
  assert.match(controller, /creditCardDraftMetrics\(cardDraft, !!current.moneyInputErrors\['credit-card'\]\?\.length\)/);
  assert.match(controller, /formatExactAccountAmount\(cardMetrics.availableLimit/);
  assert.doesNotMatch(fields, /Opening Debt|Confirm Opening Details|openingConfirmation|<Button\b|<BottomSheet\b|expo-sqlite|Payment From|Auto Pay|label="From"|<Toggle\b/);
  assert.equal((fields.match(/<Card\b/g) ?? []).length, 1);
  assert.match(fields, /<Card layout="content" border="outline">/);
  assert.match(fields, />Calculated values<\/Text>/);
  assert.match(fields, /<\/Card>\s*<\/>;\s*\}/);
  assert.match(controller, /creditUtilizationBasisPoints: cardMetrics\?\.utilizationBasisPoints \?\? null/);
  assert.match(fields, /\{creditUtilizationBasisPoints !== null && <View accessible=\{false\} pointerEvents="none"/);
  assert.match(fields, /backgroundColor: colors\.surfaceBorder/);
  assert.match(fields, /width: `\$\{creditUtilizationBasisPoints \/ 100\}%` as const, backgroundColor: colors\.accent/);
  assert.match(fields, /height: accountFormTokens\.calculatedValues\.trackHeight/);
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
  assert.doesNotMatch(provider + controller, /createIsolatedSharedV6AccountOwner|createSharedV6AccountRuntime|createIsolatedSharedV7AccountOwner|createSharedV7AccountJournal|retainedV3CreditCardFormContext|retained-v3-card-/);
  assert.match(controller, /disabled: !saveEditor.canSave \|\| exitRequested/);
});

test('Outstanding-first v4 form prepares a new canonical candidate but does not activate or route into the legacy writer', () => {
  const form = read('src/features/accounts/application/outstanding-card-form.ts');
  const current = read('src/features/accounts/application/shared-v6-account-form.ts');
  const route = read('src/features/accounts/use-add-account.ts');
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  assert.match(form, /session\.drafts\['credit-card'\]/);
  assert.match(form, /validateNewOutstandingCardTerms\(/);
  assert.match(form, /captureNewOutstandingCreditCardCreate\(/);
  assert.match(form, /opening: value\.debtMinorUnits === 0 \? null/);
  assert.match(current, /retainedV3CreditCardFormContext\(session, currencies, editRevision, false, null\)/);
  assert.doesNotMatch(route + provider, /outstanding-card-form|createSyntheticOutstandingCardIdentityFactory|createSharedV6AccountRuntime|createIsolatedSharedV6AccountOwner|createIsolatedSharedV7AccountOwner|createSharedV7AccountJournal/);
});

test('V7 shares the existing runtime and overview/detail models without live native activation',()=>{
  const runtime=read('src/features/accounts/application/shared-v7-account-runtime.ts');
  const journal=read('src/data/accounts/shared-v6-account-journal.ts');
  const provider=read('src/platform/accounts/accounts-provider.tsx');
  const route=read('src/features/accounts/use-add-account.ts');
  const list=read('src/features/accounts/use-integrated-account-overview.ts');
  assert.match(runtime,/createVersionedAccountRuntime<SharedV7CreateCommand, SharedV7AccountRow, SharedV7FormContext, SharedV7FormValue>/);
  assert.match(runtime,/context: outstandingCardFormContext\(session, currencies, revision, ready\)/);
  assert.match(runtime,/list: async \(\) => verifySharedV7Rows\(await repository.list\(\)\)/);
  assert.match(runtime,/buildAccountOverview\(view.rows, preferences.mainCode/);
  assert.match(runtime,/if \(runtime.getSnapshot\(\) !== view\) return null/);
  assert.match(journal,/readHistory\(accountId: string\)[\s\S]*?requireSharedEvidence\(slot.state.status === 'empty'\)/);
  assert.doesNotMatch(provider+route+list,/createSharedV7AccountRuntime|createSharedV7AccountJournal|createIsolatedSharedV7AccountOwner/);
  assert.doesNotMatch(runtime,/expo-sqlite|\/data\/|sampleAccountOverview|sampleAccountHistory/);
});
