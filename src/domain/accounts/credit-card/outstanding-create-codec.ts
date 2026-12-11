import { createAccount, type Account } from '../account';
import { normalizeNewAccountName, requireAccountFields } from '../account-validation';
import { accountAmountLimits, isAccountAmountDraft } from '../../money/amount-policy';
import { isPostingCurrency, postingPrecision } from '../../money/currency';
import { createMoney, type Money } from '../../money/money';
import { parseMoney } from '../../money/parser';
import { validateEffectiveDate, validateRecordedAt } from '../../ledger/financial-date';
import { validateOperationKey } from '../../ledger/operation-key';
import { validateLedgerId } from '../../ledger/record-validation';
import { validateLedgerEvent, type LedgerEvent } from '../../ledger/ledger-validation';
import { projectCreditCardLimitUsage } from './limit-usage';

/** New outstanding-first receipt version. The retained v3 manual observation
 * command/codec remains byte-for-byte separate. Not a database schema version. */
export const CREDIT_CARD_OUTSTANDING_PAYLOAD_VERSION = 4 as const;

export type CreditCardOutstandingCreateCommand = Readonly<{
  kind: 'credit-card'; payloadVersion: 4; accountId: string; name: string; currency: Money['currency'];
  creditLimit: string; outstandingAmount: string; billingDay: number; dueDay: number;
  effectiveDate: string; operationKey: string;
  opening: Readonly<{ eventId: string; entryId: string; operationKey: string; recordedAt: string }> | null;
}>;
export type CreditCardOutstandingMetadata = Readonly<{
  creditLimit: Money; billingDay: number; dueDay: number;
}>;
export type CreditCardOutstandingOpeningPlan = Readonly<{
  account: Account; metadata: CreditCardOutstandingMetadata;
  effectiveDate: string; operationKey: string; opening: LedgerEvent | null;
}>;
export type CreditCardOutstandingCreateSnapshot = Readonly<{
  payloadVersion: 4; command: CreditCardOutstandingCreateCommand; plan: CreditCardOutstandingOpeningPlan;
  json: string; canonicalPayload: string;
}>;

const termFields = ['currency', 'creditLimit', 'outstandingAmount', 'billingDay', 'dueDay'] as const;
function day(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 31) {
    throw new RangeError('Invalid Card day preference');
  }
  return value;
}
function magnitude(currency: Money['currency'], input: unknown, newAdmission: boolean): Money {
  if (newAdmission && !isAccountAmountDraft(currency, input)) throw new RangeError('Invalid Card amount or product limit');
  const value = parseMoney(currency, input);
  if (newAdmission && value.minorUnits > accountAmountLimits(currency).openingMagnitude) {
    throw new RangeError('Card amount exceeds product range');
  }
  return value;
}
function terms(input: unknown, newAdmission: boolean) {
  const raw = requireAccountFields(input, termFields);
  const currency = raw.currency;
  // Fixed v4 receipt precision/currency set, independent of future new-write policy.
  if (!isPostingCurrency(currency) || !['INR', 'USD', 'EUR', 'GBP'].includes(currency) ||
      postingPrecision(currency) !== 2) throw new TypeError('Unsupported outstanding Card currency');
  const creditLimit = magnitude(currency, raw.creditLimit, newAdmission);
  const outstanding = magnitude(currency, raw.outstandingAmount, newAdmission);
  // Verify same-currency normal-card bounds without saving the projection.
  projectCreditCardLimitUsage(creditLimit, outstanding);
  return Object.freeze({ creditLimit, outstanding, billingDay: day(raw.billingDay), dueDay: day(raw.dueDay) });
}

/** New form and new-write admission share the same exact monetary envelope.
 * Blank or incomplete outstanding is not zero. No observation or schedule. */
export function validateNewOutstandingCardTerms(input: unknown) {
  return terms(input, true);
}
function decimal(minorUnits: number): string {
  const digits = String(minorUnits).padStart(3, '0');
  return digits.slice(0, -2) + '.' + digits.slice(-2);
}
function capture(input: unknown, newAdmission: boolean): CreditCardOutstandingCreateSnapshot {
  const raw = requireAccountFields(input, ['kind', 'payloadVersion', 'accountId', 'name', ...termFields,
    'effectiveDate', 'operationKey', 'opening']);
  if (raw.kind !== 'credit-card' || raw.payloadVersion !== CREDIT_CARD_OUTSTANDING_PAYLOAD_VERSION) {
    throw new TypeError('Expected outstanding-first Card v4 command');
  }
  const account = createAccount({ id: raw.accountId, name: newAdmission ? normalizeNewAccountName(raw.name) : raw.name,
    type: 'credit-card', currency: raw.currency });
  const parsed = terms({ currency: raw.currency, creditLimit: raw.creditLimit, outstandingAmount: raw.outstandingAmount,
    billingDay: raw.billingDay, dueDay: raw.dueDay }, newAdmission);
  const { creditLimit, outstanding, billingDay, dueDay } = parsed;
  const metadata: CreditCardOutstandingMetadata = Object.freeze({ creditLimit, billingDay, dueDay });
  const effectiveDate = validateEffectiveDate(raw.effectiveDate), operationKey = validateOperationKey(raw.operationKey);
  let event: LedgerEvent | null = null;
  if (outstanding.minorUnits === 0) {
    if (raw.opening !== null) throw new TypeError('Zero outstanding requires null opening');
  } else {
    const item = requireAccountFields(raw.opening, ['eventId', 'entryId', 'operationKey', 'recordedAt']);
    const openingKey = validateOperationKey(item.operationKey);
    if (openingKey === operationKey) throw new Error('Create and opening operation keys must differ');
    const eventId = validateLedgerId(item.eventId);
    event = validateLedgerEvent({ id: eventId, kind: 'opening', effectiveDate, operationKey: openingKey,
      recordedAt: validateRecordedAt(item.recordedAt) }, [{ id: validateLedgerId(item.entryId), eventId,
      accountId: account.id, money: createMoney(account.currency, -outstanding.minorUnits) }], [account]);
  }
  const opening = event && Object.freeze({ eventId: event.header.id, entryId: event.entries[0].id,
    operationKey: event.header.operationKey, recordedAt: event.header.recordedAt });
  const command: CreditCardOutstandingCreateCommand = Object.freeze({
    kind: 'credit-card', payloadVersion: CREDIT_CARD_OUTSTANDING_PAYLOAD_VERSION,
    accountId: account.id, name: account.name, currency: account.currency,
    creditLimit: decimal(creditLimit.minorUnits), outstandingAmount: decimal(outstanding.minorUnits),
    billingDay, dueDay, effectiveDate, operationKey, opening,
  });
  const plan: CreditCardOutstandingOpeningPlan = Object.freeze({ account, metadata, effectiveDate, operationKey, opening: event });
  const canonicalPayload = JSON.stringify({
    version: CREDIT_CARD_OUTSTANDING_PAYLOAD_VERSION, kind: command.kind, accountId: command.accountId,
    name: command.name, currency: command.currency, creditLimitMinorUnits: creditLimit.minorUnits,
    outstandingAmountMinorUnits: outstanding.minorUnits, billingDay, dueDay, effectiveDate, operationKey, opening,
  });
  return Object.freeze({ payloadVersion: CREDIT_CARD_OUTSTANDING_PAYLOAD_VERSION, command, plan,
    json: JSON.stringify(command), canonicalPayload });
}

/** Pure new-admitted candidate, never a persisted receipt. */
export function captureNewOutstandingCreditCardCreate(input: unknown): CreditCardOutstandingCreateSnapshot {
  return capture(input, true);
}
/** Structural retained v4 decoder: no current product/name caps on old facts. */
export function captureOutstandingCreditCardCreateSnapshot(input: unknown): CreditCardOutstandingCreateSnapshot {
  return capture(input, false);
}
export function decodeOutstandingCreditCardCreateSnapshot(version: unknown, json: unknown): CreditCardOutstandingCreateSnapshot {
  if (version !== CREDIT_CARD_OUTSTANDING_PAYLOAD_VERSION || typeof json !== 'string') throw new TypeError('Unsupported Card v4 snapshot');
  const value = captureOutstandingCreditCardCreateSnapshot(JSON.parse(json));
  if (value.json !== json) throw new Error('Noncanonical Card v4 snapshot');
  return value;
}
export function verifyOutstandingCreditCardCreateEvidence(version: unknown, canonicalPayload: unknown,
    json: unknown): CreditCardOutstandingCreateSnapshot {
  const value = decodeOutstandingCreditCardCreateSnapshot(version, json);
  if (value.canonicalPayload !== canonicalPayload) throw new Error('Card v4 evidence payload mismatch');
  return value;
}
/** Exact identities and facts, only after a future repository verifies all actual rows. */
export function verifyOutstandingCreditCardCreateReplay(version: unknown, canonicalPayload: unknown,
    json: unknown, input: unknown): CreditCardOutstandingCreateSnapshot {
  const retained = verifyOutstandingCreditCardCreateEvidence(version, canonicalPayload, json);
  if (captureOutstandingCreditCardCreateSnapshot(input).json !== retained.json) throw new Error('Card v4 replay conflict');
  return retained;
}
