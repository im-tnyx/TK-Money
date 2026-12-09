import { createAccount, type Account } from '../account';
import { requireAccountFields } from '../account-validation';
import { isPostingCurrency, postingPrecision } from '../../money/currency';
import type { Money } from '../../money/money';
import { validateRecordedAt } from '../../ledger/financial-date';
import { validateOperationKey } from '../../ledger/operation-key';
import { validateLedgerId } from '../../ledger/record-validation';
import { validateLedgerEvent, type LedgerEvent } from '../../ledger/ledger-validation';
import { BASIC_INVESTMENT_OPENING_MODEL, BASIC_INVESTMENT_OPENING_ATTESTATION, confirmBasicInvestmentOpening,
  confirmRetainedBasicInvestmentOpening, type BasicInvestmentOpeningCandidate } from './basic-opening';
import type { InvestmentEnteredTerms } from './entered-terms';

/** Isolated receipt payload v7, NOT a SQLite schema version or registration
 * in any existing owner. Preserve v1 model/attestation for retained decode. */
export const BASIC_INVESTMENT_CREATE_PAYLOAD_VERSION = 7 as const;

export type BasicInvestmentCreateCommand = Readonly<{
  kind: 'investment'; payloadVersion: 7; accountId: string; name: string; currency: Money['currency'];
  model: typeof BASIC_INVESTMENT_OPENING_MODEL;
  amount: string; startDate: string; tenure: string; effectiveDate: string;
  confirmation: Readonly<{ attestation: typeof BASIC_INVESTMENT_OPENING_ATTESTATION; confirmationKey: string }>;
  operationKey: string;
  opening: Readonly<{ eventId: string; entryId: string; operationKey: string; recordedAt: string }> | null;
}>;
export type BasicInvestmentOpeningPlan = Readonly<{
  account: Account; terms: InvestmentEnteredTerms; baseline: BasicInvestmentOpeningCandidate;
  effectiveDate: string; operationKey: string; opening: LedgerEvent | null;
}>;
export type BasicInvestmentCreateSnapshot = Readonly<{
  payloadVersion: 7; command: BasicInvestmentCreateCommand; plan: BasicInvestmentOpeningPlan;
  json: string; canonicalPayload: string;
}>;

const termFields = ['name', 'currency', 'amount', 'startDate', 'tenure'] as const;

function capture(input: unknown, newAdmission: boolean): BasicInvestmentCreateSnapshot {
  const raw = requireAccountFields(input, ['kind', 'payloadVersion', 'accountId', ...termFields,
    'model', 'effectiveDate', 'confirmation', 'operationKey', 'opening']);
  if (raw.kind !== 'investment' || raw.payloadVersion !== BASIC_INVESTMENT_CREATE_PAYLOAD_VERSION ||
      raw.model !== BASIC_INVESTMENT_OPENING_MODEL) throw new TypeError('Expected Basic Investment v7 command');
  const currency = raw.currency;
  // Fixed v7 historical posting currency and precision envelope.
  if (!isPostingCurrency(currency) || !['INR', 'USD', 'EUR', 'GBP'].includes(currency) ||
      postingPrecision(currency) !== 2) throw new TypeError('Unsupported Investment v7 currency');
  const inputTerms = Object.fromEntries(termFields.map(field => [field, raw[field]]));
  const baselineInput = { model: raw.model, terms: inputTerms, asOf: raw.effectiveDate };
  const baseline = (newAdmission ? confirmBasicInvestmentOpening : confirmRetainedBasicInvestmentOpening)(baselineInput, raw.confirmation);
  if (baseline.status !== 'confirmed-candidate') throw new Error('Basic Investment opening confirmation required');
  const { terms, effectiveDate } = baseline;
  const account = createAccount({ id: raw.accountId, name: terms.name, currency, type: 'investment' });
  const operationKey = validateOperationKey(raw.operationKey);
  let event: LedgerEvent | null = null;
  if (!baseline.requiresOpeningEvent) {
    if (raw.opening !== null) throw new TypeError('Zero Investment position requires null opening');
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
  const digits = String(terms.amount.minorUnits).padStart(3, '0');
  const command: BasicInvestmentCreateCommand = Object.freeze({
    kind: 'investment', payloadVersion: BASIC_INVESTMENT_CREATE_PAYLOAD_VERSION, accountId: account.id, name: account.name, currency,
    model: BASIC_INVESTMENT_OPENING_MODEL, amount: digits.slice(0, -2) + '.' + digits.slice(-2),
    startDate: terms.startDate, tenure: terms.tenureMonths === null ? '' : String(terms.tenureMonths),
    effectiveDate, confirmation, operationKey, opening,
  });
  const plan: BasicInvestmentOpeningPlan = Object.freeze({ account, terms, baseline, effectiveDate, operationKey, opening: event });
  // Independent canonical evidence recomputes the exact opening position;
  // never trust a caller-provided balance, market quote or derived amount.
  const canonicalPayload = JSON.stringify({
    version: BASIC_INVESTMENT_CREATE_PAYLOAD_VERSION, kind: command.kind, accountId: account.id, terms, model: command.model,
    effectiveDate, confirmation, operationKey, opening,
    baseline: { openingMinorUnits: baseline.openingAmount.minorUnits, requiresOpeningEvent: baseline.requiresOpeningEvent },
  });
  return Object.freeze({ payloadVersion: BASIC_INVESTMENT_CREATE_PAYLOAD_VERSION, command, plan,
    json: JSON.stringify(command), canonicalPayload });
}

/** New candidate admission only. Actual user action, live origin/local date
 * and exclusive owner verification remain application/storage gates. */
export function captureNewBasicInvestmentCreate(input: unknown): BasicInvestmentCreateSnapshot { return capture(input, true); }
/** Structural retained decoding only; never authorize a new operation. */
export function captureBasicInvestmentCreateSnapshot(input: unknown): BasicInvestmentCreateSnapshot { return capture(input, false); }

export function decodeBasicInvestmentCreateSnapshot(version: unknown, json: unknown): BasicInvestmentCreateSnapshot {
  if (version !== BASIC_INVESTMENT_CREATE_PAYLOAD_VERSION || typeof json !== 'string') throw new TypeError('Unsupported Investment v7 snapshot');
  const result = captureBasicInvestmentCreateSnapshot(JSON.parse(json));
  if (result.json !== json) throw new Error('Noncanonical Investment v7 snapshot');
  return result;
}

export function verifyBasicInvestmentCreateEvidence(version: unknown, canonicalPayload: unknown, json: unknown): BasicInvestmentCreateSnapshot {
  const result = decodeBasicInvestmentCreateSnapshot(version, json);
  if (result.canonicalPayload !== canonicalPayload) throw new Error('Investment v7 evidence payload mismatch');
  return result;
}

/** Exact canonical replay only. The future versioned storage owner must
 * independently verify persisted rows, global identities, original receipt
 * and both recovery lanes before returning or acknowledging a result. */
export function verifyBasicInvestmentCreateReplay(version: unknown, canonicalPayload: unknown,
    json: unknown, input: unknown): BasicInvestmentCreateSnapshot {
  const retained = verifyBasicInvestmentCreateEvidence(version, canonicalPayload, json);
  if (captureBasicInvestmentCreateSnapshot(input).json !== retained.json) throw new Error('Investment v7 replay conflict');
  return retained;
}
