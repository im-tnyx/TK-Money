import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(path, 'utf8');
const feature = 'src/features/accounts/';

test('Investment confirmation reuses the one existing sheet and exact currency-coded amount without redesign', () => {
  const screen = read(feature + 'add-account-screen.tsx');
  const sheet = read(feature + 'account-group-picker.tsx');
  const hook = read(feature + 'use-add-account.ts');
  const content = read(feature + 'investment-confirmation-content.tsx');
  assert.equal((sheet.match(/<BottomSheet\b/g) ?? []).length, 1);
  assert.match(screen, /investmentReview=\{investmentReview\}/);
  assert.match(sheet, /investmentReview \? <InvestmentConfirmationContent \{\.\.\.investmentReview\} \/>/);
  assert.match(sheet, /investmentReview \? <InvestmentConfirmationFooter \{\.\.\.investmentReview\} \/>/);
  assert.match(sheet, /'Review Investment'/);
  assert.match(content, /Confirm & Save/);
  assert.match(content, /variant="filled" size="lg" width="full"/);
  assert.match(content, /if \(state.phase !== 'investment-review'\) return null/);
  for (const wording of ['Recorded Position', 'Start Date', 'Opening Effective Date', 'Tenure', 'Not entered',
    'existing recorded investment position', 'Explicit zero means no recorded position and no opening entry',
    'not an inferred market quote or acquisition cost', 'No prior contribution, Bank funding, income, expense, profit or valuation is inferred',
    'No maturity date or automatic return is calculated']) assert.ok(content.includes(wording), wording);
  assert.match(hook, /investmentReview: !baseSheetRequested[\s\S]*?formatExactAccountAmount\(money, \{ grouping: resolveNumberGrouping\(money.currency, display.grouping\), position: 'none', symbol: '' \}\)/);
  assert.match(hook, /v9Editor.dismissReview\(v9Editor.investmentReview.state\)/);
  assert.doesNotMatch(content, /<Modal\b|<BottomSheet\b|expo-sqlite|captureNewBasicInvestmentCreate/);
});

test('V10 confirmation binds explicit review identity, raw origin, date and one isolated owner; no native activation', () => {
  const hook = read(feature + 'use-add-account.ts');
  const editor = read(feature + 'use-v9-account-editor.ts');
  const interaction = read(feature + 'application/investment-confirmation-interaction.ts');
  const runtime = read(feature + 'application/shared-v10-account-runtime.ts');
  const composition = read(feature + 'isolated-v10-add-account-screen.tsx');
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  const native = read('src/platform/accounts/synthetic-accounts-owner.ts');
  const route = read('src/app/add-account.tsx');
  const journal = read('src/data/accounts/shared-v6-account-journal.ts');
  assert.match(hook, /v9Runtime && 'version' in v9Runtime \? sharedV10FormContext : sharedV9FormContext/);
  assert.match(hook, /if \(v9Editor.hasActiveReview\(\)\) return;/);
  assert.match(hook, /latestEdit.current === editRevision/);
  assert.match(editor, /rendered.kind === 'investment'[\s\S]*?createInvestmentConfirmationInteraction/);
  assert.match(editor, /reviewRef.current !== null \|\| investmentRef.current !== null/);
  assert.match(editor, /machine.getSnapshot\(\) !== expected \|\| expected.phase !== 'investment-review'/);
  assert.match(interaction, /lease.reviewInvestment\(rendered, BASIC_INVESTMENT_OPENING_MODEL\)/);
  assert.match(interaction, /state === expected && lease.isCurrent\(\) && canAct\(\) && investmentReviewOrigin\(readContext\(\)\) === origin/);
  assert.match(interaction, /state = null; \/\/ Consume before the asynchronous Save/);
  assert.match(interaction, /lease.confirmInvestment\(expected.review, true\)/);
  assert.match(runtime, /rendered.kind === 'loan' \|\| rendered.kind === 'investment'\) return false/);
  assert.match(runtime, /pending !== review/);
  assert.match(runtime, /captured.origin !== review.origin \|\| captured.input.asOf !== review.effectiveDate/);
  assert.match(runtime, /effectiveDate === value.candidate.effectiveDate/);
  assert.match(runtime, /if \(affirmed !== true\) return false/);
  assert.match(runtime, /equal\(matches\[0\].investmentTerms, captureInvestmentReadTerms\(plan\)\)/);
  assert.match(journal, /investmentTerms: captureInvestmentReadTerms\(investment.plan\)/);
  assert.match(composition, /useAddAccount\(runtime\)/);
  assert.doesNotMatch(provider + native + route, /createSharedV10AccountRuntime|createIsolatedSharedV10AccountOwner|IsolatedV10AddAccountScreen/);
  assert.doesNotMatch(editor + composition + interaction, /expo-sqlite|createSharedV10AccountRuntime\(|createIsolatedSharedV10AccountOwner\(|\.stage\(|\.commit\(/);
});

test('Investment read surfaces reuse existing list and detail and bind exact original terms to the same verified revision', () => {
  const overview = read(feature + 'account-overview.ts');
  const list = read(feature + 'account-screen.tsx');
  const detail = read(feature + 'account-detail-screen.tsx');
  const model = read(feature + 'account-detail-model.ts');
  const section = read(feature + 'investment-detail-section.tsx');
  const runtime = read(feature + 'application/shared-v10-account-runtime.ts');
  const common = read(feature + 'application/shared-v7-account-runtime.ts');
  const journal = read('src/data/accounts/shared-v6-account-journal.ts');
  const hook = read(feature + 'use-isolated-v9-account-read.ts');
  const composition = read(feature + 'isolated-v10-account-read-screen.tsx');
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  const native = read('src/platform/accounts/synthetic-accounts-owner.ts');
  assert.match(overview, /projectInvestmentReadTerms\(account, balance, row.investmentTerms\)/);
  assert.match(overview, /Incomplete Investment group evidence/);
  assert.match(list, /total.investmentRecorded && <Text[^>]*>Recorded Position/);
  assert.match(model, /movements\[0\].effectiveDate !== recorded.effectiveDate/);
  assert.match(model, /'Recorded Opening Position'/);
  assert.match(detail, /model\?\.investment && <InvestmentDetailSection investment=\{model.investment\}/);
  assert.match(section, /Position confirmed on \{investment.confirmedAsOf\}/);
  assert.match(section, /not a market valuation or acquisition cost/);
  assert.match(section, /investment.tenure \?\? 'Not entered'/);
  assert.match(runtime, /withVerifiedAccountReadSurface\(runtime,/);
  assert.match(runtime, /projectInvestmentReadTerms\(history.account, history.balance, history.investmentTerms\)/);
  assert.match(common, /requireV7\(equal\(history.investmentTerms, row.investmentTerms\)\)/);
  assert.match(common, /if \(runtime.getSnapshot\(\) !== view\) return null/);
  assert.match(journal, /slot.verified.investmentSnapshots\?\.get\(id\)/);
  assert.match(journal, /investmentTerms: captureInvestmentReadTerms\(investment.plan\)/);
  assert.match(hook, /runtime.readHistory\(selection.id, view.revision\)/);
  assert.match(hook, /selection.view === view && runtime.getSnapshot\(\) === view/);
  assert.match(hook, /kind: 'list', props: \{ onAdd: noop, addDisabled: true, overview/);
  assert.match(composition, /<AccountScreen \{\.\.\.presentation.props\} \/>/);
  assert.match(composition, /<AccountDetailScreen \{\.\.\.presentation.props\} \/>/);
  assert.doesNotMatch(section, /<Button\b|<BottomSheet\b|expo-sqlite|\.commit\(/);
  assert.doesNotMatch(provider + native, /IsolatedV10AccountReadScreen|createSharedV10AccountRuntime/);
  assert.doesNotMatch(composition + hook, /expo-sqlite|\.stage\(|\.commit\(/);
});
