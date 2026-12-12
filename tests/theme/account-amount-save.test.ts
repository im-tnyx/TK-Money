import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareAccountKeypadAmount, isAccountAmountSaveRender, type AccountAmountField } from '../../src/features/accounts/account-amount-save';
import { createAccountSetupSession, updateAccountSetup, type AccountGroup, type AccountSetupSession } from '../../src/features/accounts/account-setup-session';
import { defaultCurrencyPreferences } from '../../src/shared/currency/currency-preference';
import type { AmountKeypadTarget } from '../../src/shared/ui/amount-keypad-session';
import type { EditorInputHandle } from '../../src/shared/ui/editor-input-focus';
import { sharedV10FormContext } from '../../src/features/accounts/application/shared-v10-account-runtime';
import { validateSharedV8Form } from '../../src/features/accounts/application/shared-v8-account-runtime';
import { loanReviewOrigin } from '../../src/features/accounts/application/loan-confirmation-interaction';
import { investmentReviewOrigin } from '../../src/features/accounts/application/investment-confirmation-interaction';

const preferences = defaultCurrencyPreferences();
function setup(group: AccountGroup) {
  let session = updateAccountSetup(createAccountSetupSession(), { type: 'group.select', group, today: '2026-12-09' }, preferences);
  session = updateAccountSetup(session, { type: 'name', group, formRevision: session.formRevision, value: 'Synthetic Account' }, preferences);
  const origin = { currency: 'INR' as const, moneyRevision: session.moneyRevisions[group], formRevision: session.formRevision };
  if (group === 'loan') {
    session = updateAccountSetup(session, { type: 'loan.money', field: 'principal', value: '100000', ...origin }, preferences);
    session = updateAccountSetup(session, { type: 'loan.money', field: 'emiAmount', value: '5000', ...origin }, preferences);
    session = updateAccountSetup(session, { type: 'loan.rate', value: '12' }, preferences);
  } else if (group === 'credit-card') {
    session = updateAccountSetup(session, { type: 'card.money', field: 'creditLimit', value: '100000', ...origin }, preferences);
    session = updateAccountSetup(session, { type: 'card.money', field: 'outstandingAmount', value: '0', ...origin }, preferences);
  }
  return session;
}
function target(session: AccountSetupSession, field: AccountAmountField): AmountKeypadTarget {
  const group = session.group!; const draft = session.drafts[group]!;
  return { id: 'native-field', field, formKey: group + ':' + draft.currency + ':' + session.moneyRevisions[group] + ':' + session.formRevision,
    label: 'Untrusted display label', value: (draft as unknown as Record<string, string>)[field],
    policy: { currency: draft.currency, allowNegative: group === 'bank' && field === 'openingAmount' },
    input: { isFocused: () => true } as unknown as EditorInputHandle, isCurrent: () => true, apply: () => { throw Error('No native or financial side effect during projection'); } };
}
function origin(session: AccountSetupSession, revision = 2) {
  const context = sharedV10FormContext(session, ['INR'], revision, true);
  return context.kind === 'loan' ? loanReviewOrigin(context) : context.kind === 'investment' ? investmentReviewOrigin(context) : validateSharedV8Form(context)?.origin ?? null;
}

test('prospective application maps every monetary field across all six groups through the original reducer', () => {
  const cases: [AccountGroup, AccountAmountField][] = [['cash', 'openingAmount'], ['bank', 'openingAmount'], ['wallet', 'openingAmount'],
    ['credit-card', 'outstandingAmount'], ['credit-card', 'creditLimit'], ['loan', 'principal'], ['loan', 'emiAmount'], ['loan', 'fees'], ['loan', 'otherCharges'], ['investment', 'amount']];
  for (const [group, field] of cases) {
    let before = setup(group);
    if (group === 'loan' && (field === 'fees' || field === 'otherCharges')) before = updateAccountSetup(before, { type: 'loan.details.toggle' }, preferences);
    const ticket = target(before, field);
    const next = prepareAccountKeypadAmount(before, preferences, ticket, '5000.50'); assert.ok(next, group + ':' + field);
    assert.equal((next.drafts[group] as unknown as Record<string, string>)[field], '5000.50');
    assert.equal((before.drafts[group] as unknown as Record<string, string>)[field], ticket.value);
    assert.notEqual(origin(next), null, group + ':' + field);
  }
});

test('Save eligibility belongs to the prospective form, including required and optional blank policies', () => {
  let loan = setup('loan');
  loan = updateAccountSetup(loan, { type: 'loan.money', field: 'principal', value: '', currency: 'INR',
    moneyRevision: loan.moneyRevisions.loan, formRevision: loan.formRevision }, preferences);
  assert.equal(origin(loan, 1), null);
  const next = prepareAccountKeypadAmount(loan, preferences, target(loan, 'principal'), '5000.00'); assert.ok(next); assert.notEqual(origin(next), null);
  for (const [group, field, required] of [['loan', 'principal', true], ['credit-card', 'creditLimit', true],
    ['loan', 'fees', false], ['loan', 'otherCharges', false], ['cash', 'openingAmount', false], ['bank', 'openingAmount', false], ['wallet', 'openingAmount', false]] as const) {
    let before = setup(group);
    if (group === 'loan' && (field === 'fees' || field === 'otherCharges')) before = updateAccountSetup(before, { type: 'loan.details.toggle' }, preferences);
    const blank = prepareAccountKeypadAmount(before, preferences, target(before, field), ''); assert.ok(blank);
    assert.equal(origin(blank) === null, required, field);
  }
});

test('negative opening is admitted only for Bank and forged sign policies or nonliteral drafts fail closed', () => {
  const bank = setup('bank'), next = prepareAccountKeypadAmount(bank, preferences, target(bank, 'openingAmount'), '-500.00');
  assert.ok(next); assert.notEqual(origin(next), null);
  for (const group of ['cash', 'wallet', 'loan', 'credit-card', 'investment'] as const) {
    const before = setup(group), field = group === 'loan' ? 'principal' : group === 'credit-card' ? 'outstandingAmount' : group === 'investment' ? 'amount' : 'openingAmount';
    const ticket = target(before, field);
    assert.equal(prepareAccountKeypadAmount(before, preferences, ticket, '-500.00'), null);
    assert.equal(prepareAccountKeypadAmount(before, preferences, { ...ticket, policy: { ...ticket.policy, allowNegative: true } }, '-500.00'), null);
  }
  for (const input of ['5000+200', '5000-200', '5000+10%', '5000÷0', '5000.', '10000000.00', '1.001'])
    assert.equal(prepareAccountKeypadAmount(bank, preferences, target(bank, 'openingAmount'), input), null, input);
});

test('stale field, currency, value and form/money revision tickets cannot project an amount onto another draft', () => {
  const before = setup('cash'), ticket = target(before, 'openingAmount');
  for (const patch of [{ field: 'principal' }, { formKey: ticket.formKey + ':stale' }, { value: 'stale' },
    { policy: { currency: 'USD', allowNegative: false } }]) assert.equal(prepareAccountKeypadAmount(before, preferences, { ...ticket, ...patch }, '5000.00'), null);
  assert.equal(prepareAccountKeypadAmount({ ...before, formRevision: before.formRevision + 1 }, preferences, ticket, '5000.00'), null);
  assert.equal(prepareAccountKeypadAmount({ ...before, moneyRevisions: { ...before.moneyRevisions, cash: 1 } }, preferences, ticket, '5000.00'), null);
  const hidden = setup('loan');
  assert.equal(prepareAccountKeypadAmount(hidden, preferences, target(hidden, 'fees'), ''), null);
});

test('a verified continuation requires exact session/preferences/edit/origin, not merely equal money', () => {
  const before = setup('cash'), session = prepareAccountKeypadAmount(before, preferences, target(before, 'openingAmount'), '5000.00'); assert.ok(session);
  const expected = { session, preferences, editRevision: 2, origin: origin(session)!, owner: {}, focus: {} };
  const actual = { ...expected, latestEdit: 2, mounted: true, focused: true };
  assert.equal(isAccountAmountSaveRender(expected, actual), true);
  for (const change of [{ session: { ...session } }, { preferences: { ...preferences } }, { editRevision: 1 }, { latestEdit: 3 }, { origin: null }, { origin: 'old-render' },
    { owner: {} }, { focus: {} }, { focus: null }, { mounted: false }, { focused: false }])
    assert.equal(isAccountAmountSaveRender(expected, { ...actual, ...change }), false);
});
