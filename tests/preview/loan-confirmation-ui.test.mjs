import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(path, 'utf8');
const feature = 'src/features/accounts/';

test('Loan confirmation uses the single existing sheet and shared Button, with full model and attestation wording', () => {
  const screen = read(feature + 'add-account-screen.tsx');
  const sheet = read(feature + 'account-group-picker.tsx');
  const content = read(feature + 'loan-confirmation-content.tsx');
  assert.match(screen, /loanReview=\{loanReview\}/);
  assert.equal((sheet.match(/<BottomSheet\b/g) ?? []).length, 1);
  assert.match(sheet, /loanReview \? <LoanConfirmationContent \{\.\.\.loanReview\} \/>/);
  assert.match(sheet, /footer=\{loanReview \? <LoanConfirmationFooter \{\.\.\.loanReview\} \/>/);
  assert.match(content, /Review Fixed-rate Loan/);
  assert.match(content, /Confirm & Save/);
  assert.match(content, /variant="filled" size="lg" width="full"/);
  for (const text of ['actual financed principal', 'unchanged terms', 'paid in full as scheduled', 'EMI-inclusive charges',
    'Scheduled Principal', 'Scheduled Interest', 'Calculated Remaining Principal', 'not a lender payoff quote']) {
    assert.ok(content.includes(text), text);
  }
  assert.doesNotMatch(content, /<Modal\b|<BottomSheet\b|expo-sqlite|captureNewBasicLoanCreate/);
});

test('V9 screen is explicit isolated injection; legacy provider and native owner do not activate V9', () => {
  const hook = read(feature + 'use-add-account.ts');
  const editor = read(feature + 'use-v9-account-editor.ts');
  const interaction = read(feature + 'application/loan-confirmation-interaction.ts');
  const composition = read(feature + 'isolated-v9-add-account-screen.tsx');
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  const native = read('src/platform/accounts/synthetic-accounts-owner.ts');
  assert.match(hook, /useAddAccount\(v9Runtime: V9Runtime \| V10Runtime \| null = null\)/);
  assert.match(hook, /const saveEditor = v9Runtime \? v9Editor : legacySaveEditor/);
  assert.match(hook, /if \(v9Editor.hasActiveReview\(\)\) return;/);
  assert.match(hook, /if \(v9Editor.loanReview\?\.active \|\| v9Editor.hasActiveReview\(\)\) \{\s*if \(v9Editor.loanReview\?\.active\) v9Editor.dismissReview\(v9Editor.loanReview.state\);\s*return;/);
  assert.match(hook, /latestEdit.current === editRevision/);
  assert.match(composition, /useAddAccount\(runtime\)/);
  assert.match(interaction, /lease.reviewLoan\(form, BASIC_LOAN_CALCULATION_MODEL\)/);
  assert.match(interaction, /state = null; \/\/ Consume before the asynchronous Save/);
  assert.match(interaction, /lease.confirmLoan\(expected.review, true\)/);
  assert.match(editor, /useSyncExternalStore/);
  assert.doesNotMatch(provider + native, /createSharedV9AccountRuntime|createIsolatedSharedV9AccountOwner|IsolatedV9AddAccountScreen/);
  assert.doesNotMatch(editor + composition, /expo-sqlite|createSharedV9AccountRuntime\(|createIsolatedSharedV9AccountOwner\(/);
});

test('Verified Loan read integration uses existing list and detail surfaces without activating native storage or posting schedules', () => {
  const list = read(feature + 'account-screen.tsx');
  const overview = read(feature + 'account-overview.ts');
  const detail = read(feature + 'account-detail-screen.tsx');
  const section = read(feature + 'loan-detail-section.tsx');
  const model = read(feature + 'account-detail-model.ts');
  const isolated = read(feature + 'isolated-v9-account-read-screen.tsx');
  const readHook = read(feature + 'use-isolated-v9-account-read.ts');
  const runtime = read(feature + 'application/shared-v9-account-runtime.ts');
  const common = read(feature + 'application/shared-v7-account-runtime.ts');
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  const native = read('src/platform/accounts/synthetic-accounts-owner.ts');
  assert.match(list, /total\.loanOutstanding && <Text[^>]*>Outst\. Principal/);
  assert.match(list, /row\.loanOutstanding\?\.amount \?\? row\.amount/);
  assert.match(overview, /projectLoanReadTerms\(account, balance, row\.loanTerms\)\.outstanding/);
  assert.match(detail, /model\?\.loan && <LoanDetailSection loan=\{model\.loan\}/);
  assert.match(model, /movements\[0\]\.effectiveDate !== statement\.asOf/);
  assert.match(common, /requireV7\(equal\(history\.loanTerms, row\.loanTerms\)\)/);
  assert.match(runtime, /equal\(matches\[0\]\.loanTerms, captureLoanReadTerms\(plan\)\)/);
  assert.match(isolated, /useIsolatedV9AccountRead\(runtime\)/);
  assert.match(isolated, /<AccountScreen \{\.\.\.presentation\.props\} \/>/);
  assert.match(isolated, /<AccountDetailScreen \{\.\.\.presentation\.props\} \/>/);
  assert.match(readHook, /kind: 'list', props: \{ onAdd: noop, addDisabled: true, overview/);
  assert.match(readHook, /kind: 'detail', props: \{ model, paymentModes: null, paymentSheet: null, canAddPaymentMode: false/);
  assert.match(readHook, /runtime\.readHistory\(selection\.id, view\.revision\)/);
  assert.match(readHook, /selection\.view === view && runtime\.getSnapshot\(\) === view/);
  assert.doesNotMatch(isolated, /\b(?:useState|useRef|useEffect|useSyncExternalStore|try|await)\b/);
  assert.match(section, /Confirmed through \{loan\.confirmedAsOf\}/);
  assert.match(section, /not payment history or a lender payoff quote/);
  assert.doesNotMatch(section, /<Button\b|<BottomSheet\b|expo-sqlite|confirmLoan|\.commit\(/);
  assert.doesNotMatch(provider + native, /IsolatedV9AccountReadScreen|createSharedV9AccountRuntime/);
  assert.doesNotMatch(isolated + readHook, /expo-sqlite|createSharedV9AccountRuntime\(|createIsolatedSharedV9AccountOwner\(|\.stage\(|\.commit\(/);
});
