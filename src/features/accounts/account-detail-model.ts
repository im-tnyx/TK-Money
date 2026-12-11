import { projectInvestmentReadTerms } from '../../domain/accounts/investment/read-terms';
import { projectLoanReadTerms } from '../../domain/accounts/loan/read-terms';
import { projectBasicLoanSchedule } from '../../domain/accounts/loan/basic-amortization';
import type { AccountType } from '../../domain/accounts/account-type';
import { projectCreditCardDetail } from './credit-card-detail-model';
import { creditCardBillingCycle, type BillingCycleWindow } from '../../domain/accounts/credit-card/billing-cycle';
import type { CreditCardDetailModel } from './credit-card-detail-model';
import { validateAccount } from '../../domain/accounts/account';
import { validateAccountId } from '../../domain/accounts/account-validation';
import { isEventKind } from '../../domain/ledger/event-type';
import { validateEffectiveDate, validateRecordedAt } from '../../domain/ledger/financial-date';
import { validateLedgerId } from '../../domain/ledger/record-validation';
import { subtractMoney, sumMoney } from '../../domain/money/arithmetic';
import { createMoney, validateMoney, type Money } from '../../domain/money/money';
import type { AccountDetailTarget, AccountHistory, AccountMovement } from './application/account-history';

export type LoanDetailModel = Readonly<{
  confirmedAsOf: string; originalPrincipal: string; outstandingPrincipal: string; emiAmount: string;
  annualRate: string; startDate: string; firstEmiDate: string; scheduledInstallments: string;
  scheduledPrincipal: string; scheduledInterest: string; scheduledPayments: string;
  remainingInstallments: string; totalInstallments: string; finalScheduledDate: string;
  principalReduction: string; principalProgress: number;
  schedule: readonly Readonly<{ installment: number; date: string; monthLabel: string; payment: string;
    principal: string; interest: string; remainingPrincipal: string; throughConfirmation: boolean }>[];
  nextScheduled: Readonly<{ date: string; payment: string; paymentDiffersFromEmi: boolean }> | null;
  fees: string | null; otherCharges: string | null;
}>;

export type InvestmentDetailModel = Readonly<{
  recordedPosition: string; startDate: string; confirmedAsOf: string; tenure: string | null;
}>;

export type CreditCardCycleActivity = BillingCycleWindow & Readonly<{ current: boolean; deposit: string; withdraw: string; total: string }>;

export type AccountDetailModel = Readonly<{
  accountId: string; accountType: AccountType; name: string; currency: Money['currency']; deposit: string; withdraw: string; balance: string;
  monthly: Readonly<{ month: string; deposit: string; withdraw: string; total: string }>;
  creditCard: CreditCardDetailModel | null;
  cardBillingCycles?: readonly CreditCardCycleActivity[];
  loan?: LoanDetailModel;
  investment?: InvestmentDetailModel;
  days: readonly Readonly<{ date: string; dayOfMonth: string; weekday: string; monthYear: string; deposit: string; withdraw: string;
    rows: readonly Readonly<{ id: string; label: string; subtitle: string; amount: string; runningBalance: string; time: string; direction: 'deposit' | 'withdraw' }>[] }>[];
}>;
export type AccountDetailBillingSelection = Readonly<{ accountId: string; end: string }>;

/** Read-only presentation of already verified activity; never recomputes money. */
export function projectAccountDetailBilling(model: AccountDetailModel | null, selection: AccountDetailBillingSelection | null) {
  const cycles = model?.cardBillingCycles;
  const cycle = (selection && selection.accountId === model?.accountId ? cycles?.find(item => item.end === selection.end) : undefined) ?? cycles?.[0];
  const isCreditCard = model?.accountType === 'credit-card';
  const activity = isCreditCard ? cycle : model?.monthly;
  const visibleDays = isCreditCard && cycle ? model?.days.filter(day => day.date >= cycle.start && day.date <= cycle.end) : model?.days;
  return { cycle, activity, visibleDays };
}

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
export function currentAccountMonth(now = new Date()): string {
  return validateEffectiveDate(String(now.getFullYear()).padStart(4, '0') + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-01').slice(0, 7);
}

function currentAccountDate(now = new Date()): string {
  return validateEffectiveDate(currentAccountMonth(now) + '-' + String(now.getDate()).padStart(2, '0'));
}

/** Current configured window plus all windows containing recorded movements.
 * Opening selects a history window, but is not new credit/withdraw activity. */
function buildCreditCardCycleActivity(currency: Money['currency'], movements: readonly AccountMovement[], billingDay: number,
  asOf: string, format: Formatter): readonly CreditCardCycleActivity[] | undefined {
  const current = creditCardBillingCycle(asOf, billingDay);
  if (!current) return undefined;
  const groups = new Map<string, { window: BillingCycleWindow; rows: AccountMovement[] }>();
  groups.set(current.end, { window: current, rows: [] });
  for (const row of movements) {
    const window = creditCardBillingCycle(row.effectiveDate, billingDay);
    if (!window) return undefined;
    let group = groups.get(window.end);
    if (!group) {
      group = { window, rows: [] };
      groups.set(window.end, group);
    }
    if (row.kind !== 'opening') group.rows.push(row);
  }
  const ordered = [...groups.values()].sort((a, b) => a.window.end === b.window.end ? 0 :
    a.window.end === current.end ? -1 : b.window.end === current.end ? 1 : compareDescending(a.window.end, b.window.end));
  return Object.freeze(ordered.map(({ window, rows }) => {
    const activity = totals(currency, rows);
    return Object.freeze({ ...window, current: window.end === current.end,
      deposit: format(activity.deposit), withdraw: format(activity.withdraw),
      total: format(subtractMoney(activity.withdraw, activity.deposit)) });
  }));
}

export function buildAccountDetail(expectedId: string, input: AccountHistory, format: Formatter, month = currentAccountMonth(), asOf = currentAccountDate()): AccountDetailModel {
  validateEffectiveDate(month + '-01');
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
  // Opening positions are not monthly activity. Preserve full history and its reconciliation above.
  const monthly = totals(account.currency, movements.filter(row => row.kind !== 'opening' && row.effectiveDate.slice(0, 7) === month));
  const net = account.type === 'credit-card' ? subtractMoney(monthly.withdraw, monthly.deposit) : subtractMoney(monthly.deposit, monthly.withdraw);
  const creditCard = account.type === 'credit-card' ? projectCreditCardDetail(balance, input.cardTerms, format) : null;
  if (account.type !== 'credit-card' && input.cardTerms !== undefined) throw new Error('Unexpected card terms');
  const cardBillingCycles = account.type === 'credit-card' && input.cardTerms?.billingDay !== undefined
    ? buildCreditCardCycleActivity(account.currency, movements, input.cardTerms.billingDay, asOf, format) : undefined;
  let loan: LoanDetailModel | undefined;
  if (input.loanTerms !== undefined) {
    const { statement, outstanding, fees, otherCharges } = projectLoanReadTerms(account, balance, input.loanTerms);
    if (balance.minorUnits === 0 ? movements.length !== 0 : movements.length !== 1 ||
        movements[0].kind !== 'opening' || movements[0].effectiveDate !== statement.asOf) {
      throw new Error('Loan opening history does not reconcile');
    }
    const next = statement.nextScheduledInstallment;
    // Read presentation only: reuse the exact amortization model and the attested terms, never today's clock.
    const schedule = projectBasicLoanSchedule({ model: statement.model, principal: statement.originalPrincipal,
      emiAmount: statement.emiAmount, annualRateText: statement.annualRateText, startDate: statement.startDate,
      firstEmiDate: statement.firstEmiDate });
    if (schedule.status !== 'projected' || schedule.installments.length !== statement.totalInstallmentCount ||
        schedule.installments.filter(row => row.dueDate <= statement.asOf).length !== statement.installmentsThroughDate.length) {
      throw new Error('Loan display schedule does not reconcile');
    }
    const denominator = BigInt(statement.originalPrincipal.minorUnits);
    const bps = (BigInt(statement.scheduledPrincipalThroughDate.minorUnits) * 20000n + denominator) / (denominator * 2n);
    const fraction = (bps % 100n).toString().padStart(2, '0').replace(/0+$/, '');
    const monthLabel = new Intl.DateTimeFormat(undefined, { month: 'short', year: 'numeric', timeZone: 'UTC' });
    loan = Object.freeze({ confirmedAsOf: statement.asOf, originalPrincipal: format(statement.originalPrincipal),
      outstandingPrincipal: format(outstanding), emiAmount: format(statement.emiAmount), annualRate: statement.annualRateText + '%',
      startDate: statement.startDate, firstEmiDate: statement.firstEmiDate,
      scheduledInstallments: String(statement.installmentsThroughDate.length),
      scheduledPrincipal: format(statement.scheduledPrincipalThroughDate), scheduledInterest: format(statement.scheduledInterestThroughDate),
      scheduledPayments: format(statement.scheduledPaymentThroughDate), remainingInstallments: String(statement.remainingInstallmentCount),
      totalInstallments: String(statement.totalInstallmentCount), finalScheduledDate: statement.finalScheduledDate,
      principalReduction: (bps / 100n).toString() + (fraction ? '.' + fraction : '') + '%', principalProgress: Number(bps) / 10000,
      schedule: Object.freeze(schedule.installments.map(row => Object.freeze({ installment: row.installment,
        date: row.dueDate, monthLabel: monthLabel.format(new Date(row.dueDate + 'T00:00:00Z')),
        payment: format(row.scheduledPayment), principal: format(row.scheduledPrincipal), interest: format(row.scheduledInterest),
        remainingPrincipal: format(row.closingPrincipal), throughConfirmation: row.dueDate <= statement.asOf }))),
      nextScheduled: next ? Object.freeze({ date: next.dueDate, payment: format(next.scheduledPayment),
        paymentDiffersFromEmi: next.scheduledPayment.minorUnits !== statement.emiAmount.minorUnits }) : null,
      fees: fees === null ? null : format(fees), otherCharges: otherCharges === null ? null : format(otherCharges) });
  }
  let investment: InvestmentDetailModel | undefined;
  if (input.investmentTerms !== undefined) {
    const recorded = projectInvestmentReadTerms(account, balance, input.investmentTerms);
    if (balance.minorUnits === 0 ? movements.length !== 0 : movements.length !== 1 ||
        movements[0].kind !== 'opening' || movements[0].effectiveDate !== recorded.effectiveDate) {
      throw new Error('Investment opening history does not reconcile');
    }
    investment = Object.freeze({ recordedPosition: format(recorded.terms.amount), startDate: recorded.terms.startDate,
      confirmedAsOf: recorded.effectiveDate, tenure: recorded.terms.tenureMonths === null ? null : String(recorded.terms.tenureMonths) + ' months' });
  }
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
        return { id: row.id, label: investment && row.kind === 'opening' ? 'Recorded Opening Position' : labelFor(row),
          // Display hint only: an opening position is not an income/expense category.
          subtitle: row.kind === 'opening' ? 'Adjustment · ' + account.name : account.name,
          amount: format(row.money), runningBalance, time: timeFormat.format(new Date(row.recordedAt)),
          direction: row.money.minorUnits > 0 ? 'deposit' as const : 'withdraw' as const };
      }) };

  });
  if (running.minorUnits !== 0) throw new Error('Account history does not reconcile');
  return { accountId: id, accountType: account.type, name: account.name, currency: account.currency, deposit: format(total.deposit), withdraw: format(total.withdraw), balance: format(balance),
    monthly: { month, deposit: format(monthly.deposit), withdraw: format(monthly.withdraw), total: format(net) }, creditCard, ...(cardBillingCycles ? { cardBillingCycles } : {}), ...(loan ? { loan } : {}), ...(investment ? { investment } : {}), days };
}
