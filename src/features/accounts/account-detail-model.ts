import { validateAccount } from '../../domain/accounts/account';
import { validateAccountId } from '../../domain/accounts/account-validation';
import { isEventKind } from '../../domain/ledger/event-type';
import { validateEffectiveDate, validateRecordedAt } from '../../domain/ledger/financial-date';
import { validateLedgerId } from '../../domain/ledger/record-validation';
import { subtractMoney, sumMoney } from '../../domain/money/arithmetic';
import { createMoney, validateMoney, type Money } from '../../domain/money/money';
import type { AccountDetailTarget, AccountHistory, AccountMovement } from './application/account-history';

export type AccountDetailModel = Readonly<{
  name: string; currency: Money['currency']; deposit: string; withdraw: string; balance: string;
  days: readonly Readonly<{ date: string; dayOfMonth: string; weekday: string; monthYear: string; deposit: string; withdraw: string;
    rows: readonly Readonly<{ id: string; label: string; amount: string; runningBalance: string; time: string; direction: 'deposit' | 'withdraw' }>[] }>[];
}>;
type Formatter = (money: Money) => string;

/** Route values are untrusted. Never accept array params, amounts, or display names as identity. */
export function parseAccountDetailTarget(accountId: unknown, source: unknown): AccountDetailTarget | null {
  if (source !== 'saved' && source !== 'sample') return null;
  try { return Object.freeze({ accountId: validateAccountId(accountId), source }); }
  catch { return null; }
}
function labelFor(movement: AccountMovement): string {
  switch (movement.kind) {
    case 'opening': return 'Opening Balance';
    case 'income': return 'Income';
    case 'expense': return 'Expense';
    case 'transfer': return movement.money.minorUnits > 0 ? 'Transfer In' : 'Transfer Out';
    case 'reversal': return 'Reversal';
  }
}
function totals(currency: Money['currency'], movements: readonly AccountMovement[]) {
  const deposit = sumMoney(currency, movements.filter(row => row.money.minorUnits > 0).map(row => row.money));
  const withdraw = sumMoney(currency, movements.filter(row => row.money.minorUnits < 0).map(row => createMoney(currency, -row.money.minorUnits)));
  return { deposit, withdraw };
}
function compareDescending(a: string, b: string): number { return a > b ? -1 : a < b ? 1 : 0; }

/** Gross posted balance movements, not income/expense or spending categories.
 * Group by stored civil date; no local timezone reinterpretation or cross-account rows. */
export function buildAccountDetail(expectedId: string, input: AccountHistory, format: Formatter): AccountDetailModel {
  const id = validateAccountId(expectedId);
  const account = validateAccount(input.account);
  const balance = validateMoney(input.balance);
  if (account.id !== id || account.status !== 'active' || account.currency !== balance.currency || !Array.isArray(input.movements)) throw new Error('Invalid account history');
  const seen = new Set<string>();
  const movements: AccountMovement[] = input.movements.map(row => {
    const entryId = validateLedgerId(row.id);
    const money = validateMoney(row.money);
    if (row.accountId !== id || seen.has(entryId) || money.currency !== account.currency || money.minorUnits === 0 || !isEventKind(row.kind)) throw new Error('Invalid account movement');
    seen.add(entryId);
    return { id: entryId, accountId: id, kind: row.kind, effectiveDate: validateEffectiveDate(row.effectiveDate), recordedAt: validateRecordedAt(row.recordedAt), money };
  });
  const total = totals(account.currency, movements);
  if (subtractMoney(total.deposit, total.withdraw).minorUnits !== balance.minorUnits) throw new Error('Account history does not reconcile');
  const byDate = new Map<string, AccountMovement[]>();
  for (const movement of movements) {
    const day = byDate.get(movement.effectiveDate) ?? [];
    day.push(movement); byDate.set(movement.effectiveDate, day);
  }
  // Walk backward through the same deterministic display order and retain exact running balances.
  // Display the validated recorded instant in the device locale/timezone, not a fabricated effective time.
  const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
  let running = balance;
  const days = [...byDate.entries()].sort(([a], [b]) => compareDescending(a, b)).map(([date, rows]) => {
    const day = totals(account.currency, rows);
    rows.sort((a, b) => compareDescending(a.recordedAt, b.recordedAt) || compareDescending(a.id, b.id));
    const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(date + 'T00:00:00.000Z').getUTCDay()];
    return { date, dayOfMonth: String(Number(date.slice(8, 10))), weekday, monthYear: date.slice(5, 7) + '/' + date.slice(0, 4),
      deposit: format(day.deposit), withdraw: format(day.withdraw), rows: rows.map(row => {
        const runningBalance = format(running);
        running = subtractMoney(running, row.money);
        return { id: row.id, label: labelFor(row), amount: format(row.money), runningBalance, time: timeFormat.format(new Date(row.recordedAt)),
          direction: row.money.minorUnits > 0 ? 'deposit' as const : 'withdraw' as const };
      }) };

  });
  if (running.minorUnits !== 0) throw new Error('Account history does not reconcile');
  return { name: account.name, currency: account.currency, deposit: format(total.deposit), withdraw: format(total.withdraw), balance: format(balance), days };
}
