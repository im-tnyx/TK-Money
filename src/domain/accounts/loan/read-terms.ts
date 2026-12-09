import { validateAccount, type Account } from '../account';
import { requireAccountFields } from '../account-validation';
import { validateMoney, type Money } from '../../money/money';
import { BASIC_LOAN_CALCULATION_MODEL } from './basic-amortization';
import { projectBasicLoanStatement } from './basic-loan-statement';
import type { BasicLoanOpeningPlan } from './create-codec';
import type { LoanEnteredTerms } from './entered-terms';

/** Read-only original terms from verified creation evidence, bound to an
 * immutable account and its attested opening date. No receipt or command ID
 * is exposed to presentation and no current-date payment is inferred. */
export type LoanReadTerms = Readonly<{
  accountId: string;
  model: typeof BASIC_LOAN_CALCULATION_MODEL;
  effectiveDate: string;
  terms: LoanEnteredTerms;
}>;

export function captureLoanReadTerms(plan: BasicLoanOpeningPlan): LoanReadTerms {
  return Object.freeze({ accountId: plan.account.id, model: plan.baseline.statement.model,
    effectiveDate: plan.effectiveDate, terms: plan.terms });
}

/** Recompute the original attested schedule, never roll it forward using a
 * clock. The signed ledger balance remains the source of recorded debt.
 * This opening-only contract must change before admitting Loan movements. */
export function projectLoanReadTerms(accountValue: Account, balanceValue: Money, input: unknown) {
  const account = validateAccount(accountValue), balance = validateMoney(balanceValue);
  const raw = requireAccountFields(input, ['accountId', 'model', 'effectiveDate', 'terms']);
  const terms = requireAccountFields(raw.terms, ['name', 'currency', 'principal', 'emiAmount', 'fees',
    'otherCharges', 'interestRateText', 'startDate', 'firstEmiDate']);
  if (account.type !== 'loan' || account.status !== 'active' || raw.accountId !== account.id ||
      raw.model !== BASIC_LOAN_CALCULATION_MODEL || terms.name !== account.name ||
      terms.currency !== account.currency || balance.currency !== account.currency || balance.minorUnits > 0) {
    throw new Error('Loan read evidence inconsistent');
  }
  const optionalCharge = (value: unknown): Money | null => {
    if (value === null) return null;
    const money = validateMoney(requireAccountFields(value, ['currency', 'minorUnits']));
    if (money.currency !== account.currency || money.minorUnits < 0) throw new Error('Loan charge inconsistent');
    return money;
  };
  const fees = optionalCharge(terms.fees), otherCharges = optionalCharge(terms.otherCharges);
  const statement = projectBasicLoanStatement({
    scheduleInput: { model: raw.model, principal: terms.principal, emiAmount: terms.emiAmount,
      annualRateText: terms.interestRateText, startDate: terms.startDate, firstEmiDate: terms.firstEmiDate },
    asOf: raw.effectiveDate,
  });
  if (statement.status !== 'projected' || statement.originalPrincipal.currency !== account.currency ||
      statement.projectedRemainingPrincipal.minorUnits !== -balance.minorUnits) {
    throw new Error('Loan opening principal does not reconcile');
  }
  return Object.freeze({ statement, outstanding: statement.projectedRemainingPrincipal, fees, otherCharges });
}
