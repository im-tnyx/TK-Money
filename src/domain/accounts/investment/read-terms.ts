import { validateAccount, type Account } from '../account';
import { requireAccountFields } from '../account-validation';
import { validateEffectiveDate } from '../../ledger/financial-date';
import { validateMoney, type Money } from '../../money/money';
import { BASIC_INVESTMENT_OPENING_MODEL } from './basic-opening';
import type { BasicInvestmentOpeningPlan } from './create-codec';
import type { InvestmentEnteredTerms } from './entered-terms';

/** Attested original position facts, not a market value or new-write input.
 * No receipt, command key or identity other than the account ID is exposed. */
export type InvestmentReadTerms = Readonly<{
  accountId: string; model: typeof BASIC_INVESTMENT_OPENING_MODEL;
  effectiveDate: string; terms: InvestmentEnteredTerms;
}>;
export function captureInvestmentReadTerms(plan: BasicInvestmentOpeningPlan): InvestmentReadTerms {
  return Object.freeze({ accountId: plan.account.id, model: plan.baseline.model,
    effectiveDate: plan.effectiveDate, terms: plan.terms });
}

/** Historical structural validation independent of current product caps.
 * Exact ledger reconciliation, never an inferred return or maturity. */
export function projectInvestmentReadTerms(accountValue: Account, balanceValue: Money, input: unknown): InvestmentReadTerms {
  const account = validateAccount(accountValue), balance = validateMoney(balanceValue);
  const raw = requireAccountFields(input, ['accountId', 'model', 'effectiveDate', 'terms']);
  const terms = requireAccountFields(raw.terms, ['name', 'currency', 'amount', 'startDate', 'tenureMonths']);
  const amount = validateMoney(requireAccountFields(terms.amount, ['currency', 'minorUnits']));
  const effectiveDate = validateEffectiveDate(raw.effectiveDate), startDate = validateEffectiveDate(terms.startDate);
  const tenure = terms.tenureMonths;
  if (account.type !== 'investment' || account.status !== 'active' || raw.accountId !== account.id ||
      raw.model !== BASIC_INVESTMENT_OPENING_MODEL || terms.name !== account.name ||
      terms.currency !== account.currency || !['INR', 'USD', 'EUR', 'GBP'].includes(account.currency) ||
      amount.currency !== account.currency || balance.currency !== account.currency ||
      balance.minorUnits < 0 || amount.minorUnits !== balance.minorUnits || startDate > effectiveDate ||
      !(tenure === null || (typeof tenure === 'number' && Number.isSafeInteger(tenure) && tenure >= 0 && tenure <= 999))) {
    throw new Error('Investment read evidence inconsistent');
  }
  return Object.freeze({ accountId: account.id, model: BASIC_INVESTMENT_OPENING_MODEL, effectiveDate,
    terms: Object.freeze({ name: account.name, currency: account.currency, amount, startDate, tenureMonths: tenure }) });
}
