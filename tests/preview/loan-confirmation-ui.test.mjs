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
  assert.match(hook, /useAddAccount\(v9Runtime: V9Runtime \| V10Runtime \| null = null, integrated\?: IntegratedAddOptions\)/);
  assert.match(hook, /const saveEditor = v9Runtime \|\| isolated \? v9Editor : legacySaveEditor/);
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
  assert.match(detail, /model\?\.accountType === 'loan' \? <LoanDetailSection key=\{model\.accountId\} model=\{model\}/);
  assert.match(model, /movements\[0\]\.effectiveDate !== statement\.asOf/);
  assert.match(common, /requireV7\(equal\(history\.loanTerms, row\.loanTerms\)\)/);
  assert.match(runtime, /equal\(matches\[0\]\.loanTerms, captureLoanReadTerms\(plan\)\)/);
  assert.match(isolated, /useIsolatedV9AccountRead\(runtime\)/);
  assert.match(isolated, /<AccountScreen \{\.\.\.presentation\.props\} \/>/);
  assert.match(isolated, /<AccountDetailScreen \{\.\.\.presentation\.props\} \/>/);
  assert.match(readHook, /kind: 'list', props: \{ onAdd: noop, addDisabled: true, overview/);
  assert.match(readHook, /kind: 'detail', props: \{ model, monthPicker: model \? month.picker : null,[\s\S]*?paymentModes: null, paymentSheet: null, canAddPaymentMode: false/);
  assert.match(readHook, /runtime\.readHistory\(selection\.id, view\.revision\)/);
  assert.match(readHook, /selection\.view === view && runtime\.getSnapshot\(\) === view/);
  assert.doesNotMatch(isolated, /\b(?:useState|useRef|useEffect|useSyncExternalStore|try|await)\b/);
  assert.match(section, /Confirmed through \{loan\.confirmedAsOf\}/);
  assert.match(section, /not payment history or a lender payoff quote/);
  assert.doesNotMatch(section, /expo-sqlite|confirmLoan|\.commit\(|\.stage\(|label="Pay"|label="Save"/);
  assert.equal((section.match(/<BottomSheet\b/g) ?? []).length, 1);
  assert.match(section, /useState<DetailGroup \| null>\(null\)/);
  assert.match(section, /setExpanded\(current => current === group \? null : group\)/);
  assert.match(section, /expanded === 'information'/);
  assert.match(section, /expanded === 'statement'/);
  assert.match(section, /expanded === 'charges'/);
  assert.match(section, /if \(!reduceMotion\) LayoutAnimation.configureNext/);
  assert.match(section, /presentation="tight-disclosure"/);
  assert.match(section, /gap: accountFormTokens.paymentMode.disclosureGap/);
  assert.match(section, /paddingHorizontal: layout.cardHorizontalPadding/);
  assert.match(section, /loan\?\.schedule.filter\(item => !item.throughConfirmation\).slice\(0, schedulePreviewCount\)/);
  assert.match(section, /loan.schedule.slice\(currentPage \* schedulePageSize, \(currentPage \+ 1\) \* schedulePageSize\)/);
  assert.match(section, /label="View All"[\s\S]*?open\('schedule'\)/);
  assert.match(section, /label="Transaction History" subtitle="Posted movements only" expanded=\{historyOpen\}/);
  assert.match(section, /historyOpen && \(model.days.length \? model.days.flatMap\(day => day.rows.map/);
  assert.doesNotMatch(section, /day\.date\} border=|>Paid</);
  assert.match(model, /projectBasicLoanSchedule\(\{ model: statement.model/);
  assert.match(model, /throughConfirmation: row.dueDate <= statement.asOf/);
  assert.doesNotMatch(provider + native, /IsolatedV9AccountReadScreen|createSharedV9AccountRuntime/);
  assert.doesNotMatch(isolated + readHook, /expo-sqlite|createSharedV9AccountRuntime\(|createIsolatedSharedV9AccountOwner\(|\.stage\(|\.commit\(/);
});

test('integrated Add mounts existing UI from a pinned ticket and disables the legacy editor even when entry is unavailable', () => {
  const screen = read(feature + 'isolated-v10-integrated-add-account-screen.tsx');
  const hook = read(feature + 'use-integrated-add-account.ts');
  const add = read(feature + 'use-add-account.ts');
  const legacy = read(feature + 'use-synthetic-shared-editor.ts');
  const editor = read(feature + 'use-v9-account-editor.ts');
  assert.match(screen, /<AddAccountScreen \{\.\.\.useIntegratedAddAccount\(adapter, entry, onExit, isSceneCurrent\)\} \/>/);
  assert.match(hook, /useState\(\(\) => \(\{ adapter, entry, binding: bindIntegratedAddAccount\(adapter, entry, isSceneCurrent\) \}\)\)/);
  assert.match(hook, /useSyncExternalStore\(initial.adapter.subscribe, initial.adapter.getSnapshot, initial.adapter.getSnapshot\)/);
  assert.match(hook, /live.current.adapter === initial.adapter && live.current.entry === initial.entry/);
  assert.match(hook, /focus !== null && focusRef.current === focus && navigation.isFocused\(\) &&\s*isSceneCurrent\(\)/);
  assert.match(hook, /useAddAccount\(initial.binding\?\.runtime \?\? null, \{/);
  assert.match(add, /const allowLegacy = !v9Runtime && !isolated;/);
  assert.match(add, /useSyntheticSharedEditor\([\s\S]*?\}, allowLegacy,\s*\);/);
  assert.match(legacy, /const enabled = __DEV__ && synthetic && allowLegacy;/);
  assert.match(add, /const saveEditor = v9Runtime \|\| isolated \? v9Editor : legacySaveEditor/);
  assert.match(editor, /admission \? admission.binding\?\.attachEditor\(\(\) => live.current\(\)\)/);
  assert.match(editor, /admission && !admission.isCurrent\(\)/);
  assert.match(add, /latestEdit.current === editRevision/);
  assert.doesNotMatch(hook + screen, /createIsolatedV10AccountComposition\(|createIntegratedAccountScreenAdapter\(|expo-sqlite|\/data\//);
});

test('integrated Add uses the existing two-phase close and guards saved exit and refresh-only retry', () => {
  const hook = read(feature + 'use-integrated-add-account.ts');
  const add = read(feature + 'use-add-account.ts');
  const editor = read(feature + 'use-v9-account-editor.ts');
  const binding = read(feature + 'integrated-add-account-binding.ts');
  assert.match(binding, /entry.target.kind !== 'add' \|\| !adapter.isEntryCurrent\(entry, isSceneCurrent\)/);
  assert.match(binding, /if \(held \|\| !isCurrent\(\)\) return null;/);
  assert.match(binding, /after.value.revision === before.value.revision/);
  assert.match(binding, /held = null; retired = true/);
  assert.match(add, /return scheduleAccountEditorClose\(closing, \{/);
  assert.match(add, /exitRoute.current.integrated \? \{\s*canGoBack: \(\) => true,\s*back: \(\) => exitRoute.current.integrated\?\.onExit\(\),\s*replace: \(\) => exitRoute.current.integrated\?\.onExit\(\)/);
  assert.match(hook, /onExit: \(\) => \{ if \(isSceneCurrent\(\)\) live.current.onExit\(initial.entry\); \}/);
  assert.match(editor, /function isSavedEditor[\s\S]*?\(!admission \|\| admission.isCurrent\(\)\)/);
  assert.match(editor, /function retryRefresh\(\) \{\s*if \(admission && \(!admission.isCurrent\(\) \|\| !focus.current\(\)\)\) return;/);
  assert.match(editor, /void b.lease.retryRefresh\(\)/);
  assert.match(add, /id => !closing.current && navigation.isFocused\(\) && saveEditor.isSavedEditor\(id\)/);
});
