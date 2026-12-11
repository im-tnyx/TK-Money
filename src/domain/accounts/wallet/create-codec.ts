import { normalizeNewAccountName, requireAccountFields } from '../account-validation';
import { parseNewOpeningAmount } from '../../money/amount-policy';
import { isPostingCurrency, postingPrecision } from '../../money/currency';
import type { Money } from '../../money/money';
import { parseMoney } from '../../money/parser';
import { validateEffectiveDate } from '../../ledger/financial-date';
import { validateOperationKey } from '../../ledger/operation-key';
import { planAccountOpening, type AccountOpeningPlan } from '../../ledger/opening';

/** Independent receipt payload v5, not a SQLite schema version.
 * Reuse the approved basic asset opening planner, never Cash receipt semantics. */
export const WALLET_CREATE_PAYLOAD_VERSION = 5 as const;
export type WalletCreateCommand = Readonly<{
  kind: 'wallet'; payloadVersion: 5; accountId: string; name: string; currency: Money['currency'];
  openingAmount: string; effectiveDate: string; operationKey: string;
  opening: Readonly<{ eventId: string; entryId: string; operationKey: string; recordedAt: string }> | null;
}>;
export type WalletCreateSnapshot = Readonly<{
  payloadVersion: 5; command: WalletCreateCommand;
  plan: AccountOpeningPlan & Readonly<{ amount: Money; effectiveDate: string; operationKey: string }>;
  json: string; canonicalPayload: string;
}>;

function capture(input: unknown, newAdmission: boolean): WalletCreateSnapshot {
  const raw = requireAccountFields(input, ['kind', 'payloadVersion', 'accountId', 'name', 'currency',
    'openingAmount', 'effectiveDate', 'operationKey', 'opening']);
  if (raw.kind !== 'wallet' || raw.payloadVersion !== WALLET_CREATE_PAYLOAD_VERSION) throw new TypeError('Expected Wallet v5 command');
  const currency = raw.currency;
  // Fixed v5 currency/precision envelope; future product caps do not rewrite facts.
  if (!isPostingCurrency(currency) || !['INR', 'USD', 'EUR', 'GBP'].includes(currency) ||
      postingPrecision(currency) !== 2) throw new TypeError('Unsupported Wallet currency');
  const amount = newAdmission ? parseNewOpeningAmount('wallet', currency, raw.openingAmount) : parseMoney(currency, raw.openingAmount);
  const effectiveDate = validateEffectiveDate(raw.effectiveDate), operationKey = validateOperationKey(raw.operationKey);
  let metadata: Record<string, unknown> | null = null;
  if (raw.opening !== null) {
    const event = requireAccountFields(raw.opening, ['eventId', 'entryId', 'operationKey', 'recordedAt']);
    if (validateOperationKey(event.operationKey) === operationKey) throw new Error('Create and opening operation keys must differ');
    metadata = { ...event, effectiveDate };
  }
  // Isolated canonical candidate only. Future storage must run the same
  // structural planner against the complete verified mixed history.
  const openingPlan = planAccountOpening({ id: raw.accountId, type: 'wallet', currency,
    name: newAdmission ? normalizeNewAccountName(raw.name) : raw.name }, amount, metadata, [], []);
  const { account, opening: event } = openingPlan;
  const opening = event && Object.freeze({ eventId: event.header.id, entryId: event.entries[0].id,
    operationKey: event.header.operationKey, recordedAt: event.header.recordedAt });
  const digits = String(amount.minorUnits).padStart(3, '0');
  const command: WalletCreateCommand = Object.freeze({ kind: 'wallet', payloadVersion: WALLET_CREATE_PAYLOAD_VERSION,
    accountId: account.id, name: account.name, currency, openingAmount: digits.slice(0, -2) + '.' + digits.slice(-2),
    effectiveDate, operationKey, opening });
  const plan = Object.freeze({ ...openingPlan, amount, effectiveDate, operationKey });
  const canonicalPayload = JSON.stringify({ version: WALLET_CREATE_PAYLOAD_VERSION, kind: command.kind,
    accountId: account.id, name: account.name, currency, openingMinorUnits: amount.minorUnits, effectiveDate, operationKey, opening });
  return Object.freeze({ payloadVersion: WALLET_CREATE_PAYLOAD_VERSION, command, plan, json: JSON.stringify(command), canonicalPayload });
}

export function captureNewWalletCreate(input: unknown): WalletCreateSnapshot { return capture(input, true); }
/** Exact retained structural candidate, independent of current amount/name caps. */
export function captureWalletCreateSnapshot(input: unknown): WalletCreateSnapshot { return capture(input, false); }
export function decodeWalletCreateSnapshot(version: unknown, json: unknown): WalletCreateSnapshot {
  if (version !== WALLET_CREATE_PAYLOAD_VERSION || typeof json !== 'string') throw new TypeError('Unsupported Wallet snapshot');
  const result = captureWalletCreateSnapshot(JSON.parse(json));
  if (result.json !== json) throw new Error('Noncanonical Wallet snapshot');
  return result;
}
export function verifyWalletCreateEvidence(version: unknown, canonicalPayload: unknown, json: unknown): WalletCreateSnapshot {
  const result = decodeWalletCreateSnapshot(version, json);
  if (result.canonicalPayload !== canonicalPayload) throw new Error('Wallet evidence payload mismatch');
  return result;
}
/** Exact replay requires authoritative persisted-row verification in storage. */
export function verifyWalletCreateReplay(version: unknown, canonicalPayload: unknown, json: unknown, input: unknown): WalletCreateSnapshot {
  const retained = verifyWalletCreateEvidence(version, canonicalPayload, json);
  if (captureWalletCreateSnapshot(input).json !== retained.json) throw new Error('Wallet replay conflict');
  return retained;
}
