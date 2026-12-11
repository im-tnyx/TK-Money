import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccount, type Account } from '../../src/domain/accounts/account';
import { proposeAccountArchive } from '../../src/domain/accounts/account-lifecycle';
import { createMoney } from '../../src/domain/money/money';
import { deriveAccountBalance, projectLedgerBalances } from '../../src/domain/ledger/balance';
import { planAccountOpening } from '../../src/domain/ledger/opening';
import { validateLedgerEvent, type LedgerEvent } from '../../src/domain/ledger/ledger-validation';
import { planTransfer } from '../../src/domain/ledger/transfer';
import { planCorrection, planReversal } from '../../src/domain/ledger/reversal';
import type { PostingCurrency } from '../../src/domain/money/currency';

const max = Number.MAX_SAFE_INTEGER;
const dates = { effectiveDate: '2026-12-07', recordedAt: '2026-12-07T00:00:00.000Z' } as const;
const basic = (id: string, currency: PostingCurrency = 'INR') => ({ id, name: id, type: 'cash', currency });
const metadata = (id: string) => ({ eventId: id, entryId: `${id}-entry`, operationKey: `${id}-key`, ...dates });
const opening = (id: string, units: number, accounts: readonly Account[] = [], events: readonly LedgerEvent[] = [], currency: PostingCurrency = 'INR') =>
  planAccountOpening(basic(id, currency), createMoney(currency, units), units === 0 ? null : metadata(`open-${id}`), accounts, events);
const entryEvent = (id: string, kind: 'opening' | 'income' | 'expense', account: Account, units: number) =>
  validateLedgerEvent({ id, kind, operationKey: `${id}-key`, ...dates }, [
    { id: `${id}-entry`, eventId: id, accountId: account.id, money: createMoney(account.currency, units) },
  ], [account]);
const transfer = (id: string, a: Account, b: Account, units: number, accounts: readonly Account[], history: readonly LedgerEvent[]) =>
  planTransfer({ sourceAccountId: a.id, destinationAccountId: b.id, amount: createMoney(a.currency, units), eventId: id,
    sourceEntryId: `${id}-debit`, destinationEntryId: `${id}-credit`, operationKey: `${id}-key`, ...dates }, accounts, history);
const reverse = (id: string, original: LedgerEvent, accounts: readonly Account[], events: readonly LedgerEvent[]) =>
  planReversal({ originalEventId: original.header.id, eventId: id, entryIds: original.entries.map((_, i) => `${id}-${i}`), operationKey: `${id}-key`, ...dates }, accounts, events);
const correct = (id: string, original: LedgerEvent, units: number, accounts: readonly Account[], events: readonly LedgerEvent[]) =>
  planCorrection({ originalEventId: original.header.id,
    reversal: { eventId: `${id}-reverse`, entryIds: original.entries.map((_, i) => `${id}-reverse-${i}`), operationKey: `${id}-reverse-key`, ...dates },
    replacement: { eventId: `${id}-replace`, entryIds: original.entries.map((_, i) => `${id}-replace-${i}`), operationKey: `${id}-replace-key`, amount: createMoney(original.entries[0].money.currency, units) },
  }, accounts, events);

test('opening rejects resulting same-currency aggregate overflow but accepts exact limit', () => {
  const prior = opening('a', max - 1);
  assert.ok(prior.opening);
  const history = [prior.opening];
  assert.throws(() => opening('b', 2, [prior.account], history), RangeError);
  const next = opening('b', 1, [prior.account], history);
  assert.ok(next.opening);
  assert.equal(projectLedgerBalances([prior.account, next.account], [...history, next.opening]).currencies[0].balance.minorUnits, max);
  assert.equal(history.length, 1);
});

test('zero opening rejects an unrepresentable supplied aggregate; currency totals remain separate', () => {
  const a = createAccount(basic('a'));
  const b = createAccount(basic('b'));
  const history = [entryEvent('oa', 'opening', a, max), entryEvent('ob', 'opening', b, 1)];
  assert.throws(() => opening('c', 0, [a, b], history), RangeError);
  assert.throws(() => opening('c', 1, [a, b], history, 'USD'), RangeError);
  const usd = opening('usd', max, [a], [history[0]], 'USD');
  assert.ok(usd.opening);
  assert.deepEqual(projectLedgerBalances([a, usd.account], [history[0], usd.opening]).currencies.map(({ currency, balance }) => [currency, balance.minorUnits]), [['INR', max], ['USD', max]]);
});

test('opening rejects prior unsafe per-account or flow totals even if net total is representable', () => {
  const a = createAccount(basic('a'));
  const b = createAccount(basic('b'));
  const perAccountOverflow = [entryEvent('oa', 'opening', a, max), entryEvent('ia', 'income', a, 1), entryEvent('eb', 'expense', b, -1)];
  assert.throws(() => opening('c', 0, [a, b], perAccountOverflow), RangeError);
  const flowOverflow = [entryEvent('i1', 'income', a, max), entryEvent('i2', 'income', a, 1), entryEvent('e1', 'expense', a, -1)];
  assert.equal(deriveAccountBalance(a.id, [a], flowOverflow).minorUnits, max);
  assert.throws(() => opening('c', 1, [a], flowOverflow), RangeError);
});

test('opening, transfer, amount correction, income reversal and net flow agree across deterministic currency cases', () => {
  // Fixed seed and independent expected balances; no external state or clock.
  let seed = 0x5eed;
  const next = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return 1 + seed % 10000; };
  for (const currency of ['INR', 'USD', 'EUR', 'GBP'] as const) {
    for (let i = 0; i < 8; i++) {
      const initialA = 100000, initialB = 20000;
      const a = opening('a', initialA, [], [], currency);
      assert.ok(a.opening);
      const b = opening('b', initialB, [a.account], [a.opening], currency);
      assert.ok(b.opening);
      const accounts = [a.account, b.account];
      const income = next(), expense = next(), sent = next(), replacement = next();
      const received = entryEvent('income', 'income', a.account, income);
      const spent = entryEvent('expense', 'expense', a.account, -expense);
      const history = [a.opening, b.opening, received, spent];
      const original = transfer('transfer', a.account, b.account, sent, accounts, history);
      const corrected = correct('correction', original.event, replacement, accounts, [...history, original.event]);
      const withCorrection = [...history, original.event, corrected.reversal, corrected.replacement];
      const reversed = reverse('undo-income', received, accounts, withCorrection);
      const finalHistory = [...withCorrection, reversed.reversal];
      const projection = projectLedgerBalances(accounts, finalHistory);
      const expectedA = BigInt(initialA) - BigInt(expense) - BigInt(replacement);
      const expectedB = BigInt(initialB) + BigInt(replacement);
      assert.deepEqual(projection.accounts.map(({ balance }) => BigInt(balance.minorUnits)), [expectedA, expectedB]);
      assert.deepEqual(projection.currencies[0], { currency, balance: createMoney(currency, Number(expectedA + expectedB)), income: createMoney(currency, 0), expense: createMoney(currency, expense) });
      assert.deepEqual(projectLedgerBalances(accounts, [...finalHistory].reverse()), projection);
      assert.equal(deriveAccountBalance(a.account.id, accounts, finalHistory).minorUnits, Number(expectedA));
      assert.deepEqual(reversed.after, projection);
      assert.throws(() => reverse('again', received, accounts, finalHistory), /Duplicate reversal/);
    }
  }
});

test('exact-funded transfer permits zero-balance archive while historical entries remain readable', () => {
  const a = opening('a', 100);
  assert.ok(a.opening);
  const b = opening('b', 0, [a.account], [a.opening]);
  const accounts = [a.account, b.account];
  const plan = transfer('all', a.account, b.account, 100, accounts, [a.opening]);
  const history = [a.opening, plan.event];
  const archived = proposeAccountArchive(a.account, { accountId: a.account.id, balance: deriveAccountBalance(a.account.id, accounts, history) });
  assert.equal(archived.status, 'archived');
  assert.deepEqual(projectLedgerBalances([archived, b.account], history), projectLedgerBalances(accounts, history));
  assert.throws(() => reverse('restore-transfer', plan.event, [archived, b.account], history), /active/);
  assert.throws(() => transfer('to-archived', b.account, archived, 1, [archived, b.account], history), /active/);
});

test('later plans reject either half of a linked correction and accept the complete pair', () => {
  const a = opening('a', 100);
  assert.ok(a.opening);
  const b = opening('b', 0, [a.account], [a.opening]);
  const accounts = [a.account, b.account];
  const income = entryEvent('income', 'income', a.account, 20);
  const history = [a.opening, income];
  const corrected = correct('fix', income, 10, accounts, history);
  for (const half of [corrected.reversal, corrected.replacement]) {
    assert.throws(() => opening('c', 0, accounts, [...history, half]));
    assert.throws(() => transfer('t', a.account, b.account, 1, accounts, [...history, half]));
  }
  const complete = [...history, corrected.reversal, corrected.replacement];
  const c = opening('c', 0, accounts, complete);
  const result = transfer('t', a.account, c.account, 10, [...accounts, c.account], complete);
  assert.equal(result.source.after.minorUnits, 100);
  assert.equal(result.destination.after.minorUnits, 10);
});
