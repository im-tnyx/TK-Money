import { requireAccountFields } from '../account-validation';
import { validateEffectiveDate } from '../../ledger/financial-date';
import type { Money } from '../../money/money';
import { captureInvestmentEnteredTerms, captureRetainedInvestmentEnteredTerms, type InvestmentEnteredTerms } from './entered-terms';

/** Proposed Basic Investment v1 opening model, not a receipt or storage
 * version. The amount is an explicitly asserted existing recorded position
 * in the account currency, not acquisition cost or a market quote. */
export const BASIC_INVESTMENT_OPENING_MODEL = 'recorded-existing-position-v1' as const;
export const BASIC_INVESTMENT_OPENING_ATTESTATION = 'basic-investment-existing-position-confirmed-v1' as const;

export type BasicInvestmentOpeningPreview = Readonly<{
  status: 'confirmation-required';
  model: typeof BASIC_INVESTMENT_OPENING_MODEL;
  terms: InvestmentEnteredTerms;
  effectiveDate: string;
  confirmationKey: string;
}>;
export type BasicInvestmentOpeningCandidate = Readonly<{
  status: 'confirmed-candidate';
  model: typeof BASIC_INVESTMENT_OPENING_MODEL;
  basis: 'user-attested-recorded-position';
  terms: InvestmentEnteredTerms;
  effectiveDate: string;
  attestation: typeof BASIC_INVESTMENT_OPENING_ATTESTATION;
  confirmationKey: string;
  openingAmount: Money;
  requiresOpeningEvent: boolean;
}>;
export type BasicInvestmentOpeningUnavailable = Readonly<{
  status: 'unavailable';
  reason: 'unsupported-model' | 'before-start';
}>;
export type BasicInvestmentOpeningResult = BasicInvestmentOpeningPreview |
  BasicInvestmentOpeningCandidate | BasicInvestmentOpeningUnavailable |
  Readonly<{ status: 'confirmation-mismatch' }>;

/** No clock, account ID, balance or ledger event. Start Date is retained
 * metadata; asOf is the explicit proposed opening effective civil date.
 * A future editor must read its own current local date and bind the review
 * to the exact live raw form origin. No historical posting is inferred.
 * The key is deterministic semantic binding, not a secret/signature or
 * evidence of a real user action. Keep it on-device and never log it. */
function prepare(input: unknown, captureTerms: (input: unknown) => InvestmentEnteredTerms): BasicInvestmentOpeningPreview | BasicInvestmentOpeningUnavailable {
  const raw = requireAccountFields(input, ['model', 'terms', 'asOf']);
  const terms = captureTerms(raw.terms);
  const effectiveDate = validateEffectiveDate(raw.asOf);
  if (raw.model !== BASIC_INVESTMENT_OPENING_MODEL) return Object.freeze({ status: 'unavailable', reason: 'unsupported-model' });
  if (terms.startDate > effectiveDate) return Object.freeze({ status: 'unavailable', reason: 'before-start' });
  const confirmationKey = JSON.stringify({
    contract: BASIC_INVESTMENT_OPENING_ATTESTATION, model: BASIC_INVESTMENT_OPENING_MODEL, terms, effectiveDate,
  });
  return Object.freeze({ status: 'confirmation-required', model: BASIC_INVESTMENT_OPENING_MODEL, terms, effectiveDate, confirmationKey });
}

export function prepareBasicInvestmentOpening(input: unknown): BasicInvestmentOpeningPreview | BasicInvestmentOpeningUnavailable {
  return prepare(input, captureInvestmentEnteredTerms);
}

/** An exact affirmative assertion is a pure non-posting candidate only.
 * The future confirmation UI must explain that Amount is the existing
 * recorded position on asOf (zero explicitly means no recorded position),
 * with no implied Bank funding, prior contribution, profit or valuation.
 * Recompute from original inputs; never accept a caller-supplied balance.
 * New Save admission, immutable retained decoding, identity allocation,
 * ledger history validation and atomic recovery belong to later slices. */
function confirm(input: unknown, confirmation: unknown, captureTerms: (input: unknown) => InvestmentEnteredTerms): BasicInvestmentOpeningResult {
  const preview = prepare(input, captureTerms);
  if (preview.status === 'unavailable' || confirmation === null) return preview;
  const raw = requireAccountFields(confirmation, ['attestation', 'confirmationKey']);
  if (raw.attestation !== BASIC_INVESTMENT_OPENING_ATTESTATION || raw.confirmationKey !== preview.confirmationKey) {
    return Object.freeze({ status: 'confirmation-mismatch' });
  }
  const { model, terms, effectiveDate, confirmationKey } = preview;
  // Exact existing position, no tenure/return/FX arithmetic and no event.
  const openingAmount = terms.amount;
  return Object.freeze({ status: 'confirmed-candidate', model, basis: 'user-attested-recorded-position',
    terms, effectiveDate, attestation: BASIC_INVESTMENT_OPENING_ATTESTATION, confirmationKey,
    openingAmount, requiresOpeningEvent: openingAmount.minorUnits !== 0 });
}

export function confirmBasicInvestmentOpening(input: unknown, confirmation: unknown): BasicInvestmentOpeningResult {
  return confirm(input, confirmation, captureInvestmentEnteredTerms);
}

/** Exact retained reconstruction only, not new financial admission. */
export function confirmRetainedBasicInvestmentOpening(input: unknown, confirmation: unknown): BasicInvestmentOpeningResult {
  return confirm(input, confirmation, captureRetainedInvestmentEnteredTerms);
}
