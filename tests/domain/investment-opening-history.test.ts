import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccount, type Account } from '../../src/domain/accounts/account';
import { projectLedgerBalances } from '../../src/domain/ledger/balance';
import { projectCardOpeningHistory, projectLoanOpeningHistory, projectInvestmentOpeningHistory } from '../../src/domain/ledger/card-opening-history';
import { validateLedgerEvent } from '../../src/domain/ledger/ledger-validation';
import type { PostingCurrency } from '../../src/domain/money/currency';

const effectiveDate = '2026-12-09';
const recordedAt = '2026-12-09T00:00:00.000Z';
function account(id: string, type: Account['type'], currency: PostingCurrency = 'INR') {
  return createAccount({ id, name: id, type, currency });
}
function event(id: string, kind: 'opening' | 'income' | 'expense' | 'transfer', entries: readonly [Account, number][]) {
  return validateLedgerEvent({ id, kind, effectiveDate, recordedAt, operationKey: id + ':key' },
    entries.map(([a, minorUnits], i) => ({ id: id + ':' + i, eventId: id, accountId: a.id,
      money: { currency: a.currency, minorUnits } })), entries.map(([a]) => a));
}

function position(a: Account, units: number) {
  return { account: a, operationKey: a.id + ':create', opening: units === 0 ? null : event(a.id + ':open', 'opening', [[a, units]]) };
}
function history(positions: readonly ReturnType<typeof position>[]) {
  return projectInvestmentOpeningHistory(positions.map(p => p.account), positions.flatMap(p => p.opening ? [p.opening] : []), positions);
}

test('V10 projection keeps Investment asset, Loan and Card liabilities, zero and currencies distinct from flows', () => {
  const cash = account('cash', 'cash'), bank = account('bank', 'bank'), wallet = account('wallet', 'wallet');
  const card = position(account('card', 'credit-card'), -300), loan = position(account('loan', 'loan'), -500);
  const investment = position(account('investment', 'investment'), 12345);
  const zero = position(account('zero', 'investment'), 0), usd = position(account('usd', 'investment', 'USD'), 200);
  const evidence = [card, loan, investment, zero, usd];
  const events = [event('cash-open', 'opening', [[cash, 1000]]), event('bank-open', 'opening', [[bank, -200]]),
    event('wallet-open', 'opening', [[wallet, 100]]), event('cash-income', 'income', [[cash, 50]]),
    event('cash-expense', 'expense', [[cash, -20]]), ...evidence.flatMap(p => p.opening ? [p.opening] : [])];
  const result = projectInvestmentOpeningHistory([cash, bank, wallet, ...evidence.map(p => p.account)], events, evidence);
  assert.deepEqual(result.accounts.map(row => row.balance.minorUnits), [1030, -200, 100, -300, -500, 12345, 0, 200]);
  assert.deepEqual(result.currencies.map(row => [row.currency, row.balance.minorUnits, row.income.minorUnits, row.expense.minorUnits]),
    [['INR', 12475, 50, 20], ['USD', 200, 0, 0]]);
  assert.ok(Object.isFrozen(result) && Object.isFrozen(result.accounts) && Object.isFrozen(result.currencies));
});

test('Only explicit V10 entry point admits Investment; older basic and special policies remain unchanged', () => {
  const zero = position(account('zero', 'investment'), 0);
  assert.throws(() => projectLedgerBalances([zero.account], []));
  assert.throws(() => projectCardOpeningHistory([zero.account], [], [zero]));
  assert.throws(() => projectLoanOpeningHistory([zero.account], [], [zero]));
  assert.throws(() => projectInvestmentOpeningHistory([zero.account], [], []));
  assert.equal(history([zero]).accounts[0].balance.minorUnits, 0);
  const cash = account('cash', 'cash'), events = [event('cash', 'opening', [[cash, 1]])];
  assert.deepEqual(projectInvestmentOpeningHistory([cash], events, []), projectLoanOpeningHistory([cash], events, []));
});

test('Investment projection rejects missing, changed, duplicate and wrong-direction opening evidence', () => {
  const p = position(account('investment', 'investment'), 12345);
  assert.ok(p.opening);
  const opening = p.opening;
  for (const evidence of [[], [p, p], [{ ...p, opening: null }],
    [{ ...p, account: { ...p.account, name: 'Changed' } }],
    [{ ...p, opening: { ...opening, header: { ...opening.header, effectiveDate: '2026-12-08' } } }],
    [{ ...p, opening: { ...opening, entries: [{ ...opening.entries[0], money: { currency: 'INR', minorUnits: 12346 } }] } }]]) {
    assert.throws(() => projectInvestmentOpeningHistory([p.account], [opening], evidence));
  }
  assert.throws(() => history([position(p.account, -1)]));
  assert.throws(() => projectInvestmentOpeningHistory([{ ...p.account, status: 'archived' }], [opening], [p]));
  assert.throws(() => projectInvestmentOpeningHistory([p.account], [], [p]));
});

test('Investment rejects later movements, cross-lane transfers, second opening and global identity reuse', () => {
  const p = position(account('investment', 'investment'), 1), bank = account('bank', 'bank');
  assert.ok(p.opening);
  const opening = p.opening, accounts = [p.account, bank];
  const bankOpening = event('bank-open', 'opening', [[bank, 5]]);
  for (const extra of [event('income', 'income', [[p.account, 1]]), event('expense', 'expense', [[p.account, -1]]),
    event('transfer', 'transfer', [[bank, -1], [p.account, 1]]), event('second', 'opening', [[p.account, 1]]),
    { ...bankOpening, header: { ...bankOpening.header, id: opening.header.id } },
    { ...bankOpening, header: { ...bankOpening.header, operationKey: opening.header.operationKey } },
    { ...bankOpening, entries: [{ ...bankOpening.entries[0], id: opening.entries[0].id }] }]) {
    assert.throws(() => projectInvestmentOpeningHistory(accounts, [opening, extra], [p]));
  }
  assert.throws(() => projectInvestmentOpeningHistory(accounts, [opening, bankOpening], [{ ...p, operationKey: bankOpening.header.operationKey }]));
});

test('V10 checks positive and negative currency subtotals independently before accepting a net position', () => {
  const max = Number.MAX_SAFE_INTEGER, asset = position(account('asset', 'investment'), max);
  const debt = position(account('debt', 'loan'), -max);
  assert.equal(history([asset, debt]).currencies[0].balance.minorUnits, 0);
  assert.throws(() => history([asset, debt, position(account('extra', 'investment'), 1)]), /overflow/);
  const cash = account('cash', 'cash'), overdraft = account('bank', 'bank');
  assert.ok(asset.opening && debt.opening);
  const events = [asset.opening, debt.opening];
  assert.throws(() => projectInvestmentOpeningHistory([asset.account, debt.account, cash], [...events, event('cash', 'opening', [[cash, 1]])], [asset, debt]), /overflow/);
  assert.throws(() => projectInvestmentOpeningHistory([asset.account, debt.account, overdraft], [...events, event('bank', 'opening', [[overdraft, -1]])], [asset, debt]), /overflow/);
  const usd = position(account('usd', 'investment', 'USD'), max);
  assert.deepEqual(history([asset, usd]).currencies.map(row => row.balance.minorUnits), [max, max]);
});
