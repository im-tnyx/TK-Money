import { createAccount, type Account } from '../account';
import { requireAccountFields } from '../account-validation';
import { isPostingCurrency, postingPrecision } from '../../money/currency';
import type { Money } from '../../money/money';
import { validateRecordedAt } from '../../ledger/financial-date';
import { validateOperationKey } from '../../ledger/operation-key';
import { validateLedgerId } from '../../ledger/record-validation';
import { validateLedgerEvent, type LedgerEvent } from '../../ledger/ledger-validation';
import { BASIC_LOAN_CALCULATION_MODEL } from './basic-amortization';
import { BASIC_LOAN_OPENING_ATTESTATION, confirmBasicLoanOpening, confirmRetainedBasicLoanOpening,
  type BasicLoanOpeningCandidate } from './basic-opening';
import type { LoanEnteredTerms } from './entered-terms';

/** Isolated next receipt candidate; not registered in any SQLite owner.
 * Keep v1 calculation/attestation semantics stable for retained v6 decoding. */
export const BASIC_LOAN_CREATE_PAYLOAD_VERSION = 6 as const;

export type BasicLoanCreateCommand = Readonly<{
  kind: 'loan'; payloadVersion: 6; accountId: string; name: string; currency: Money['currency'];
  model: typeof BASIC_LOAN_CALCULATION_MODEL;
  principal: string; emiAmount: string; fees: string; otherCharges: string; interestRate: string;
  startDate: string; firstEmiDate: string; effectiveDate: string;
  confirmation: Readonly<{ attestation: typeof BASIC_LOAN_OPENING_ATTESTATION; confirmationKey: string }>;
  operationKey: string;
  opening: Readonly<{ eventId: string; entryId: string; operationKey: string; recordedAt: string }> | null;
}>;

export type BasicLoanOpeningPlan = Readonly<{
  account: Account; terms: LoanEnteredTerms;
  baseline: BasicLoanOpeningCandidate;
  effectiveDate: string; operationKey: string; opening: LedgerEvent | null;
}>;
export type BasicLoanCreateSnapshot = Readonly<{
  payloadVersion: 6; command: BasicLoanCreateCommand; plan: BasicLoanOpeningPlan;
  json: string; canonicalPayload: string;
}>;

const termFields = ['name', 'currency', 'principal', 'emiAmount', 'fees', 'otherCharges',
  'interestRate', 'startDate', 'firstEmiDate'] as const;

function decimal(amount: Money | null): string {
  if (amount === null) return '';
  const digits = String(amount.minorUnits).padStart(3, '0');
  return digits.slice(0, -2) + '.' + digits.slice(-2);
}

function capture(input: unknown, newAdmission: boolean): BasicLoanCreateSnapshot {
  const raw = requireAccountFields(input, ['kind', 'payloadVersion', 'accountId', ...termFields,
    'model', 'effectiveDate', 'confirmation', 'operationKey', 'opening']);
  if (raw.kind !== 'loan' || raw.payloadVersion !== BASIC_LOAN_CREATE_PAYLOAD_VERSION ||
      raw.model !== BASIC_LOAN_CALCULATION_MODEL) throw new TypeError('Expected Basic Loan v6 command');
  const currency = raw.currency;
  if (!isPostingCurrency(currency) || !['INR', 'USD', 'EUR', 'GBP'].includes(currency) ||
      postingPrecision(currency) !== 2) throw new TypeError('Unsupported Loan v6 currency');
  const inputTerms = Object.fromEntries(termFields.map(field => [field, raw[field]]));
  const baselineInput = { model: raw.model, terms: inputTerms, asOf: raw.effectiveDate };
  const baseline = (newAdmission ? confirmBasicLoanOpening : confirmRetainedBasicLoanOpening)(baselineInput, raw.confirmation);
  if (baseline.status !== 'confirmed-candidate') throw new Error('Basic Loan opening confirmation required');
  const { terms, statement, effectiveDate } = baseline;
  const account = createAccount({ id: raw.accountId, name: terms.name, currency, type: 'loan' });
  const operationKey = validateOperationKey(raw.operationKey);
  let event: LedgerEvent | null = null;
  if (!baseline.requiresOpeningEvent) {
    if (raw.opening !== null) throw new TypeError('Zero principal requires null opening');
  } else {
    const item = requireAccountFields(raw.opening, ['eventId', 'entryId', 'operationKey', 'recordedAt']);
    const openingKey = validateOperationKey(item.operationKey);
    if (openingKey === operationKey) throw new Error('Create and opening operation keys must differ');
    const eventId = validateLedgerId(item.eventId);
    event = validateLedgerEvent({ id: eventId, kind: 'opening', effectiveDate, operationKey: openingKey,
      recordedAt: validateRecordedAt(item.recordedAt) }, [{ id: validateLedgerId(item.entryId), eventId,
      accountId: account.id, money: baseline.openingAmount }], [account]);
  }
  const opening = event && Object.freeze({ eventId: event.header.id, entryId: event.entries[0].id,
    operationKey: event.header.operationKey, recordedAt: event.header.recordedAt });
  const confirmation = Object.freeze({ attestation: baseline.attestation, confirmationKey: baseline.confirmationKey });
  const command: BasicLoanCreateCommand = Object.freeze({
    kind: 'loan', payloadVersion: BASIC_LOAN_CREATE_PAYLOAD_VERSION, accountId: account.id, name: account.name, currency,
    model: BASIC_LOAN_CALCULATION_MODEL, principal: decimal(terms.principal), emiAmount: decimal(statement.emiAmount),
    fees: decimal(terms.fees), otherCharges: decimal(terms.otherCharges), interestRate: statement.annualRateText,
    startDate: terms.startDate, firstEmiDate: terms.firstEmiDate, effectiveDate, confirmation, operationKey, opening,
  });
  const plan: BasicLoanOpeningPlan = Object.freeze({ account, terms, baseline, effectiveDate, operationKey, opening: event });
  // Independent canonical evidence includes the exact derived prefix. Never
  // accept a caller-provided outstanding, fee total, payment or balance.
  const canonicalPayload = JSON.stringify({
    version: BASIC_LOAN_CREATE_PAYLOAD_VERSION, kind: command.kind, accountId: account.id, terms, model: command.model,
    effectiveDate, confirmation, operationKey, opening,
    baseline: { installments: statement.installmentsThroughDate.length,
      principalMinorUnits: statement.scheduledPrincipalThroughDate.minorUnits,
      interestMinorUnits: statement.scheduledInterestThroughDate.minorUnits,
      paymentMinorUnits: statement.scheduledPaymentThroughDate.minorUnits,
      openingMinorUnits: baseline.openingAmount.minorUnits },
  });
  return Object.freeze({ payloadVersion: BASIC_LOAN_CREATE_PAYLOAD_VERSION, command, plan,
    json: JSON.stringify(command), canonicalPayload });
}

/** New candidate must pass the current input envelope and exact attestation.
 * Actual action/origin/date admission remains a later application gate. */
export function captureNewBasicLoanCreate(input: unknown): BasicLoanCreateSnapshot { return capture(input, true); }

/** Retained structural candidate, not permission to stage a new operation. */
export function captureBasicLoanCreateSnapshot(input: unknown): BasicLoanCreateSnapshot { return capture(input, false); }

export function decodeBasicLoanCreateSnapshot(version: unknown, json: unknown): BasicLoanCreateSnapshot {
  if (version !== BASIC_LOAN_CREATE_PAYLOAD_VERSION || typeof json !== 'string') throw new TypeError('Unsupported Loan v6 snapshot');
  const result = captureBasicLoanCreateSnapshot(JSON.parse(json));
  if (result.json !== json) throw new Error('Noncanonical Loan v6 snapshot');
  return result;
}

export function verifyBasicLoanCreateEvidence(version: unknown, canonicalPayload: unknown, json: unknown): BasicLoanCreateSnapshot {
  const result = decodeBasicLoanCreateSnapshot(version, json);
  if (result.canonicalPayload !== canonicalPayload) throw new Error('Loan v6 evidence payload mismatch');
  return result;
}

/** Exact command replay only. Actual persisted account, ledger rows, global
 * identities, original receipt and both recovery lanes must be verified by
 * the same future versioned SQLite owner before acknowledging a result. */
export function verifyBasicLoanCreateReplay(version: unknown, canonicalPayload: unknown,
    json: unknown, input: unknown): BasicLoanCreateSnapshot {
  const retained = verifyBasicLoanCreateEvidence(version, canonicalPayload, json);
  if (captureBasicLoanCreateSnapshot(input).json !== retained.json) throw new Error('Loan v6 replay conflict');
  return retained;
}
