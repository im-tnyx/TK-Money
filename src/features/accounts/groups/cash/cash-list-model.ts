import { validateAccount } from '../../../../domain/accounts/account';
import { requireAccountFields } from '../../../../domain/accounts/account-validation';
import { sumMoney } from '../../../../domain/money/arithmetic';
import { POSTING_CURRENCIES, type PostingCurrency } from '../../../../domain/money/currency';
import { validateMoney, type Money } from '../../../../domain/money/money';
import type { CashAccountRow } from '../../application/cash-repository';

export type CashListModel = Readonly<{
  active: readonly CashAccountRow[];
  archived: readonly CashAccountRow[];
  activeTotals: readonly Money[];
}>;

/** Both screens consume one validated projection. Totals are active Cash only, never FX. */
export function buildCashListModel(input: unknown): CashListModel {
  if (!Array.isArray(input)) throw new TypeError('Invalid Cash list');
  const active: CashAccountRow[] = [];
  const archived: CashAccountRow[] = [];
  const ids = new Set<string>();
  const buckets = new Map<PostingCurrency, Money[]>();
  for (const row of input) {
    const record = requireAccountFields(row, ['account', 'balance']);
    const account = validateAccount(record.account);
    const balance = validateMoney(requireAccountFields(record.balance, ['currency', 'minorUnits']));
    if (account.type !== 'cash' || account.currency !== balance.currency || ids.has(account.id)) throw new Error('Invalid Cash row');
    ids.add(account.id);
    const item = Object.freeze({ account, balance });
    if (account.status === 'archived') { archived.push(item); continue; }
    active.push(item);
    const amounts = buckets.get(balance.currency) ?? [];
    amounts.push(balance);
    buckets.set(balance.currency, amounts);
  }
  const activeTotals = (Object.keys(POSTING_CURRENCIES) as PostingCurrency[]).flatMap(currency => {
    const amounts = buckets.get(currency);
    return amounts ? [sumMoney(currency, amounts)] : [];
  });
  return Object.freeze({ active: Object.freeze(active), archived: Object.freeze(archived), activeTotals: Object.freeze(activeTotals) });
}
