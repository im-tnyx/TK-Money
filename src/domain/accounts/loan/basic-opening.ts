import { requireAccountFields } from '../account-validation';
import { createMoney, type Money } from '../../money/money';
import { captureLoanEnteredTerms, captureRetainedLoanEnteredTerms, type LoanEnteredTerms } from './entered-terms';
import { projectBasicLoanStatement, type BasicLoanStatementResult } from './basic-loan-statement';

/** Candidate attestation only, not a durable receipt or migration version.
 * The future user-facing action must explain that the loan was disbursed,
 * original principal is the actual financed principal, the selected fixed
 * monthly model and unchanged terms match the agreement, all installments
 * scheduled through the effective date were paid in full as scheduled, and
 * no other principal movements or EMI-inclusive charges alter that split.
 * A caller may not synthesize this assertion from calendar dates.
 */
export const BASIC_LOAN_OPENING_ATTESTATION = 'basic-loan-schedule-confirmed-v1' as const;

type ProjectedStatement = Extract<BasicLoanStatementResult, { status: 'projected' }>;
type Unavailable = Extract<BasicLoanStatementResult, { status: 'unavailable' }>;

export type BasicLoanOpeningPreview = Readonly<{
  status: 'confirmation-required';
  terms: LoanEnteredTerms;
  statement: ProjectedStatement;
  confirmationKey: string;
}>;
export type BasicLoanOpeningCandidate = Readonly<{
  status: 'confirmed-candidate';
  basis: 'user-attested-basic-schedule';
  terms: LoanEnteredTerms;
  statement: ProjectedStatement;
  effectiveDate: string;
  attestation: typeof BASIC_LOAN_OPENING_ATTESTATION;
  confirmationKey: string;
  openingAmount: Money;
  requiresOpeningEvent: boolean;
}>;

/** Exact semantic snapshot binding, not a secret, signature, authorization
 * token, or proof of a real user action. Keep it on-device; never log it.
 * The future controller must bind the actual confirmation action to the
 * current editor origin and freshly observed local effective date.
 */
function prepare(input: unknown, captureTerms: (input: unknown) => LoanEnteredTerms): Unavailable | BasicLoanOpeningPreview {
  const raw = requireAccountFields(input, ['model', 'terms', 'asOf']);
  const terms = captureTerms(raw.terms);
  const statement = projectBasicLoanStatement({
    scheduleInput: { model: raw.model, principal: terms.principal, emiAmount: terms.emiAmount,
      annualRateText: terms.interestRateText, startDate: terms.startDate, firstEmiDate: terms.firstEmiDate },
    asOf: raw.asOf,
  });
  if (statement.status === 'unavailable') return statement;
  const confirmationKey = JSON.stringify({
    contract: BASIC_LOAN_OPENING_ATTESTATION,
    model: statement.model, terms, asOf: statement.asOf,
    installmentCount: statement.installmentsThroughDate.length,
    principal: statement.scheduledPrincipalThroughDate,
    interest: statement.scheduledInterestThroughDate,
    payment: statement.scheduledPaymentThroughDate,
    remaining: statement.projectedRemainingPrincipal,
  });
  return Object.freeze({ status: 'confirmation-required', terms, statement, confirmationKey });
}

export function prepareBasicLoanOpening(input: unknown): Unavailable | BasicLoanOpeningPreview {
  return prepare(input, captureLoanEnteredTerms);
}

/** Non-posting opening candidate. Recompute from the same original terms
 * instead of trusting client-provided amounts or a previous projection.
 * A null confirmation is only a preview. An exact affirmative assertion
 * produces signed opening Money, never a ledger event or account identity.
 * All actual write, fresh-clock, editor-origin and recovery gates remain
 * the responsibility of the later approved application/storage contract.
 */
function confirm(input: unknown, confirmation: unknown, captureTerms: (input: unknown) => LoanEnteredTerms):
    Unavailable | BasicLoanOpeningPreview | BasicLoanOpeningCandidate | Readonly<{ status: 'confirmation-mismatch' }> {
  const preview = prepare(input, captureTerms);
  if (preview.status === 'unavailable' || confirmation === null) return preview;
  const raw = requireAccountFields(confirmation, ['attestation', 'confirmationKey']);
  if (raw.attestation !== BASIC_LOAN_OPENING_ATTESTATION ||
      raw.confirmationKey !== preview.confirmationKey) return Object.freeze({ status: 'confirmation-mismatch' });
  const { terms, statement, confirmationKey } = preview;
  const openingAmount = createMoney(terms.currency, -statement.projectedRemainingPrincipal.minorUnits);
  return Object.freeze({ status: 'confirmed-candidate', basis: 'user-attested-basic-schedule',
    terms, statement, effectiveDate: statement.asOf, attestation: BASIC_LOAN_OPENING_ATTESTATION,
    confirmationKey, openingAmount, requiresOpeningEvent: openingAmount.minorUnits !== 0 });
}

export function confirmBasicLoanOpening(input: unknown, confirmation: unknown) {
  return confirm(input, confirmation, captureLoanEnteredTerms);
}

/** Exact retained structural reconstruction. Never use this to admit a
 * new editor or operation; the versioned storage owner must verify evidence. */
export function confirmRetainedBasicLoanOpening(input: unknown, confirmation: unknown) {
  return confirm(input, confirmation, captureRetainedLoanEnteredTerms);
}
