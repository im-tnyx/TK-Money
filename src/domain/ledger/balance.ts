import { validateAccountId } from '../accounts/account-validation';
import { sumMoney } from '../money/arithmetic';
import { POSTING_CURRENCIES, type PostingCurrency } from '../money/currency';
import { createMoney, type Money } from '../money/money';
import { validateBasicLedgerHistory } from './history';

export type AccountBalance = Readonly<{ accountId: string; balance: Money }>;
export type CurrencyTotals = Readonly<{ currency: PostingCurrency; balance: Money; income: Money; expense: Money }>;
export type BalanceProjection = Readonly<{
  accounts: readonly AccountBalance[];
  currencies: readonly CurrencyTotals[];
}>;

/** All supplied events, not an as-of, available-funds or authoritative storage query. */
export function deriveAccountBalance(accountId: unknown, accountsInput: unknown, eventsInput: unknown): Money {
  const id = validateAccountId(accountId);
  const history = validateBasicLedgerHistory(accountsInput, eventsInput);
  const account = history.accounts.find((item) => item.id === id);
  if (!account) throw new Error('Unknown account identity');
  const amounts: Money[] = [];
  for (const event of history.events) {
    for (const entry of event.entries) if (entry.accountId === id) amounts.push(entry.money);
  }
  return sumMoney(account.currency, amounts);
}

/** Validate the whole supplied snapshot before computing exact currency-separated totals. */
export function projectLedgerBalances(accountsInput: unknown, eventsInput: unknown): BalanceProjection {
  const history = validateBasicLedgerHistory(accountsInput, eventsInput);
  const reversed = new Set(history.events.flatMap(({ header }) => header.kind === 'reversal' ? [header.originalEventId] : []));
  const byAccount = new Map<string, Money[]>();
  const byCurrency = new Map<PostingCurrency, { balance: Money[]; income: Money[]; expense: Money[] }>();
  for (const account of history.accounts) {
    byAccount.set(account.id, []);
    if (!byCurrency.has(account.currency)) byCurrency.set(account.currency, { balance: [], income: [], expense: [] });
  }
  for (const { header, entries } of history.events) {
    for (const entry of entries) {
      const bucket = byCurrency.get(entry.money.currency)!;
      byAccount.get(entry.accountId)!.push(entry.money);
      bucket.balance.push(entry.money);
      if (header.kind === 'income' && !reversed.has(header.id)) bucket.income.push(entry.money);
      if (header.kind === 'expense' && !reversed.has(header.id)) bucket.expense.push(createMoney(entry.money.currency, -entry.money.minorUnits));
    }
  }
  const accounts = history.accounts.map((account) => Object.freeze({
    accountId: account.id, balance: sumMoney(account.currency, byAccount.get(account.id)!),
  }));
  const currencies: CurrencyTotals[] = [];
  for (const currency of Object.keys(POSTING_CURRENCIES) as PostingCurrency[]) {
    const bucket = byCurrency.get(currency);
    if (!bucket) continue;
    currencies.push(Object.freeze({ currency, balance: sumMoney(currency, bucket.balance),
      income: sumMoney(currency, bucket.income), expense: sumMoney(currency, bucket.expense) }));
  }
  return Object.freeze({ accounts: Object.freeze(accounts), currencies: Object.freeze(currencies) });
}
