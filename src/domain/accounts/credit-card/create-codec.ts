import { planCreditCardOpening, planRetainedCreditCardV3Opening,
  type CreditCardCreateCommand, type CreditCardOpeningPlan } from './create-command';

/** Shared create receipt payload version, not database schema version. */
export const CREDIT_CARD_CREATE_PAYLOAD_VERSION = 3;

export type CreditCardCreateSnapshot = Readonly<{
  command: CreditCardCreateCommand;
  plan: CreditCardOpeningPlan;
  json: string;
  canonicalPayload: string;
}>;

/** Frozen v3 two-decimal encoding. The validated plan contains exact safe
 * integer magnitudes; never use floating-point division or rounding here. */
function decimal(minorUnits: number): string {
  const digits = String(minorUnits).padStart(3, '0');
  return digits.slice(0, -2) + '.' + digits.slice(-2);
}

function capture(plan: CreditCardOpeningPlan): CreditCardCreateSnapshot {
  const { account, metadata, opening: event, effectiveDate, operationKey } = plan;
  const debtMinorUnits = event ? -event.entries[0].money.minorUnits : 0;
  const availableLimit = Object.freeze({ amount: decimal(metadata.availableLimit.amount.minorUnits),
    observedAt: metadata.availableLimit.observedAt, source: metadata.availableLimit.source });
  const opening = event && Object.freeze({ eventId: event.header.id, entryId: event.entries[0].id,
    operationKey: event.header.operationKey, recordedAt: event.header.recordedAt });
  const command: CreditCardCreateCommand = Object.freeze({
    kind: 'credit-card', accountId: account.id, name: account.name, currency: account.currency,
    creditLimit: decimal(metadata.creditLimit.minorUnits), availableLimit, billingDay: metadata.billingDay,
    dueDay: metadata.dueDay, confirmedOpeningDebt: decimal(debtMinorUnits), effectiveDate, operationKey, opening,
  });
  // Unlike earlier basic-account payloads, v3 includes ALL supplied identities
  // and observation facts. Same operation key with any changed fact conflicts.
  const canonicalPayload = JSON.stringify({
    version: CREDIT_CARD_CREATE_PAYLOAD_VERSION,
    kind: command.kind, accountId: command.accountId, name: command.name, currency: command.currency,
    creditLimitMinorUnits: metadata.creditLimit.minorUnits,
    availableLimit: { minorUnits: metadata.availableLimit.amount.minorUnits,
      observedAt: availableLimit.observedAt, source: availableLimit.source },
    billingDay: command.billingDay, dueDay: command.dueDay, confirmedOpeningDebtMinorUnits: debtMinorUnits,
    effectiveDate, operationKey, opening,
  });
  return Object.freeze({ command, plan, json: JSON.stringify(command), canonicalPayload });
}

/** Capture before any await. New admission checks the raw product envelope. */
export function captureNewCreditCardCreate(input: unknown): CreditCardCreateSnapshot {
  return capture(planCreditCardOpening(input));
}

/** Structural canonicalization for matching retained commands only. */
export function captureCreditCardCreateSnapshot(input: unknown): CreditCardCreateSnapshot {
  return capture(planRetainedCreditCardV3Opening(input));
}

/** Exact canonical v3 bytes; rejects extra fields, duplicate JSON keys,
 * reordered fields, noncanonical decimals and alternate whitespace. */
export function decodeCreditCardCreateSnapshot(version: unknown, json: unknown): CreditCardCreateSnapshot {
  if (version !== CREDIT_CARD_CREATE_PAYLOAD_VERSION || typeof json !== 'string') {
    throw new TypeError('Unsupported Credit Card snapshot');
  }
  const snapshot = captureCreditCardCreateSnapshot(JSON.parse(json));
  if (snapshot.json !== json) throw new Error('Noncanonical Credit Card snapshot');
  return snapshot;
}

/** Compare both immutable representations. The storage verifier must still
 * match the account, metadata, ledger, receipt owner and global keys. */
export function verifyCreditCardCreateEvidence(version: unknown, canonicalPayload: unknown,
    json: unknown): CreditCardCreateSnapshot {
  const snapshot = decodeCreditCardCreateSnapshot(version, json);
  if (snapshot.canonicalPayload !== canonicalPayload) throw new Error('Credit Card evidence payload mismatch');
  return snapshot;
}

/** Pure replay comparator, not a repository operation. Use only AFTER
 * loading verified retained evidence under the serialized owner. An exact
 * replay preserves original IDs; conflicting commands never replace them. */
export function verifyCreditCardCreateReplay(version: unknown, canonicalPayload: unknown,
    json: unknown, input: unknown): CreditCardCreateSnapshot {
  const retained = verifyCreditCardCreateEvidence(version, canonicalPayload, json);
  if (captureCreditCardCreateSnapshot(input).json !== retained.json) throw new Error('Credit Card create replay conflict');
  return retained;
}
