import { createAccount } from '../account';
import { normalizeAccountName, requireAccountFields, validateAccountId } from '../account-validation';
import { postingPrecision } from '../../money/currency';
import { parseMoney } from '../../money/parser';
import { validateEffectiveDate, validateRecordedAt } from '../../ledger/financial-date';
import { validateLedgerId } from '../../ledger/record-validation';
import { validateOperationKey } from '../../ledger/operation-key';
import { prepareBankCreate, type BankCreateCommand, type BankCreatePlanInput } from './create-command';
import type { BankPaymentMode, BankModeKind } from './payment-modes';

export const BANK_CREATE_PAYLOAD_VERSION = 2;
// Frozen encoding contract for v2, independent of future new-write admission changes.
const V2_MODE_LIMITS = Object.freeze({ debitCard: 3, upi: 3, cheque: 1, internetBanking: 1 } as const);
export type BankCreateSnapshot = Readonly<{
  command: BankCreateCommand; plan: BankCreatePlanInput; json: string; canonicalPayload: string;
}>;

function structuralModes(input: unknown): readonly BankPaymentMode[] {
  if (!Array.isArray(input) || input.length > 8) throw new TypeError('Invalid Bank v2 modes');
  const ids = new Set<string>();
  const counts = new Map<BankModeKind, number>();
  const modes: BankPaymentMode[] = [];
  for (const item of input) {
    const raw = requireAccountFields(item, ['id', 'name', 'kind']);
    if (typeof raw.kind !== 'string' || !Object.hasOwn(V2_MODE_LIMITS, raw.kind)) throw new TypeError('Unknown Bank v2 mode');
    const kind = raw.kind as keyof typeof V2_MODE_LIMITS;
    const id = validateAccountId(raw.id);
    if (ids.has(id)) throw new Error('Duplicate Bank mode identity');
    const count = (counts.get(kind) ?? 0) + 1;
    if (count > V2_MODE_LIMITS[kind]) throw new RangeError('Bank v2 mode limit exceeded');
    ids.add(id); counts.set(kind, count);
    modes.push(Object.freeze({ id, name: normalizeAccountName(raw.name), kind }));
  }
  return Object.freeze(modes);
}

/** Structural decoding only; a decoded snapshot is not proof of database admission. */
function structuralPlan(input: unknown): BankCreatePlanInput {
  const raw = requireAccountFields(input, ['kind', 'name', 'currency', 'openingAmount', 'effectiveDate', 'operationKey', 'accountId', 'opening', 'paymentModes']);
  if (raw.kind !== 'bank') throw new TypeError('Expected Bank v2 command');
  const account = createAccount({ id: raw.accountId, name: raw.name, type: 'bank', currency: raw.currency });
  const amount = parseMoney(account.currency, raw.openingAmount, true);
  const effectiveDate = validateEffectiveDate(raw.effectiveDate);
  const operationKey = validateOperationKey(raw.operationKey);
  let opening: BankCreatePlanInput['opening'] = null;
  if (amount.minorUnits === 0) {
    if (raw.opening !== null) throw new TypeError('Zero opening requires null metadata');
  } else {
    const metadata = requireAccountFields(raw.opening, ['eventId', 'entryId', 'operationKey', 'recordedAt']);
    const openingKey = validateOperationKey(metadata.operationKey);
    if (openingKey === operationKey) throw new Error('Create and opening operation keys must differ');
    opening = Object.freeze({ eventId: validateLedgerId(metadata.eventId), entryId: validateLedgerId(metadata.entryId),
      operationKey: openingKey, effectiveDate, recordedAt: validateRecordedAt(metadata.recordedAt) });
  }
  return Object.freeze({ account, amount, effectiveDate, operationKey, opening, paymentModes: structuralModes(raw.paymentModes) });
}

function capture(plan: BankCreatePlanInput): BankCreateSnapshot {
  const precision = postingPrecision(plan.amount.currency);
  const digits = String(Math.abs(plan.amount.minorUnits)).padStart(precision + 1, '0');
  const magnitude = precision === 0 ? digits : digits.slice(0, -precision) + '.' + digits.slice(-precision);
  const openingAmount = (plan.amount.minorUnits < 0 ? '-' : '') + magnitude;
  const opening = plan.opening && Object.freeze({ eventId: plan.opening.eventId, entryId: plan.opening.entryId,
    operationKey: plan.opening.operationKey, recordedAt: plan.opening.recordedAt });
  const command: BankCreateCommand = Object.freeze({ kind: 'bank', name: plan.account.name, currency: plan.account.currency,
    openingAmount, effectiveDate: plan.effectiveDate, operationKey: plan.operationKey, accountId: plan.account.id,
    opening, paymentModes: plan.paymentModes });
  const canonicalPayload = JSON.stringify({ kind: 'bank', name: command.name, currency: command.currency,
    openingMinorUnits: plan.amount.minorUnits, effectiveDate: command.effectiveDate,
    paymentModes: command.paymentModes.map(({ kind, name }) => ({ kind, name })) });
  return Object.freeze({ command, plan, json: JSON.stringify(command), canonicalPayload });
}

/** Canonical structural snapshot for retained commands and receipt replay; not new admission. */
export function captureBankCreateSnapshot(input: unknown): BankCreateSnapshot {
  return capture(structuralPlan(input));
}

/** Initial admission applies the current raw name/amount limits, never legacy defaults. */
export function captureNewBankCreate(input: unknown): BankCreateSnapshot {
  return capture(prepareBankCreate(input));
}

/** Exact canonical v2 bytes, including IDs, order, dates and signed native precision. */
export function decodeBankCreateSnapshot(version: unknown, json: unknown): BankCreateSnapshot {
  if (version !== BANK_CREATE_PAYLOAD_VERSION || typeof json !== 'string') throw new TypeError('Unsupported Bank snapshot');
  const snapshot = capture(structuralPlan(JSON.parse(json)));
  if (snapshot.json !== json) throw new Error('Noncanonical Bank snapshot');
  return snapshot;
}

/** Match immutable receipt semantics to original command; database evidence still requires verification. */
export function verifyBankCreateEvidence(version: unknown, canonicalPayload: unknown, json: unknown): BankCreateSnapshot {
  const snapshot = decodeBankCreateSnapshot(version, json);
  if (snapshot.canonicalPayload !== canonicalPayload) throw new Error('Bank evidence payload mismatch');
  return snapshot;
}
