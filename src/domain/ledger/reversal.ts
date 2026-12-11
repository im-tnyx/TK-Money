import { createMoney, validateMoney } from '../money/money';
import { projectLedgerBalances, type BalanceProjection } from './balance';
import { validateBasicLedgerHistory, type BasicLedgerHistory } from './history';
import { validateLedgerEvent, type LedgerEvent } from './ledger-validation';
import { requireFields, validateLedgerId } from './record-validation';

export type ReversalPlan = Readonly<{ reversal: LedgerEvent; before: BalanceProjection; after: BalanceProjection }>;
export type CorrectionPlan = ReversalPlan & Readonly<{ replacement: LedgerEvent }>;

const metadataFields = ['eventId', 'entryIds', 'operationKey', 'effectiveDate', 'recordedAt'] as const;

function originalFor(history: BasicLedgerHistory, id: unknown): LedgerEvent {
  const originalId = validateLedgerId(id);
  const original = history.events.find(({ header }) => header.id === originalId);
  if (!original || original.header.kind === 'opening' || original.header.kind === 'reversal' ||
      'replacesEventId' in original.header) throw new Error('Unsupported or missing reversal original');
  if (history.events.some(({ header }) => header.kind === 'reversal' && header.originalEventId === original.header.id)) {
    throw new Error('Duplicate reversal');
  }
  for (const entry of original.entries) {
    if (history.accounts.find(({ id }) => id === entry.accountId)?.status !== 'active') throw new Error('Reversal accounts must be active');
  }
  return original;
}

function idsFor(value: unknown, count: number): string[] {
  if (!Array.isArray(value) || value.length !== count) throw new TypeError('Entry IDs must match original entry count');
  return Array.from(value, validateLedgerId);
}

function buildReversal(original: LedgerEvent, history: BasicLedgerHistory, metadata: Record<string, unknown>, replacementEventId?: string): LedgerEvent {
  const ids = idsFor(metadata.entryIds, original.entries.length);
  const reversal = validateLedgerEvent({ id: metadata.eventId, kind: 'reversal', originalEventId: original.header.id,
    ...(replacementEventId === undefined ? {} : { replacementEventId }), operationKey: metadata.operationKey,
    effectiveDate: metadata.effectiveDate, recordedAt: metadata.recordedAt }, original.entries.map((entry, index) => ({
    id: ids[index], eventId: metadata.eventId, accountId: entry.accountId,
    money: createMoney(entry.money.currency, -entry.money.minorUnits),
  })), history.accounts);
  if (history.events.some(({ header }) => header.effectiveDate > reversal.header.effectiveDate)) throw new Error('Reversal date precedes supplied history');
  return reversal;
}

function projections(history: BasicLedgerHistory, original: LedgerEvent, additions: readonly LedgerEvent[]) {
  const before = projectLedgerBalances(history.accounts, history.events);
  const after = projectLedgerBalances(history.accounts, [...history.events, ...additions]);
  const affected = new Set(original.entries.map(({ accountId }) => accountId));
  if (after.accounts.some(({ accountId, balance }) => affected.has(accountId) && balance.minorUnits < 0)) {
    throw new RangeError('Insufficient resulting balance in supplied history');
  }
  return { before, after };
}

/** Pure full reversal simulation; original is retained and never mutated. */
export function planReversal(input: unknown, accountsInput: unknown, eventsInput: unknown): ReversalPlan {
  const record = requireFields(input, ['originalEventId', ...metadataFields]);
  const history = validateBasicLedgerHistory(accountsInput, eventsInput);
  const original = originalFor(history, record.originalEventId);
  const reversal = buildReversal(original, history, record);
  return Object.freeze({ reversal, ...projections(history, original, [reversal]) });
}

/** Amount-only correction; the linked pair must be persisted atomically in a future repository. */
export function planCorrection(input: unknown, accountsInput: unknown, eventsInput: unknown): CorrectionPlan {
  const record = requireFields(input, ['originalEventId', 'reversal', 'replacement']);
  const metadata = requireFields(record.reversal, metadataFields);
  const next = requireFields(record.replacement, ['eventId', 'entryIds', 'operationKey', 'amount']);
  const history = validateBasicLedgerHistory(accountsInput, eventsInput);
  const original = originalFor(history, record.originalEventId);
  const amount = validateMoney(requireFields(next.amount, ['currency', 'minorUnits']));
  if (amount.minorUnits <= 0 || original.entries.some(({ money }) => money.currency !== amount.currency)) {
    throw new RangeError('Replacement amount must be positive in original currency');
  }
  const replacementId = validateLedgerId(next.eventId);
  const reversal = buildReversal(original, history, metadata, replacementId);
  const ids = idsFor(next.entryIds, original.entries.length);
  const replacement = validateLedgerEvent({ id: replacementId, kind: original.header.kind, replacesEventId: original.header.id,
    operationKey: next.operationKey, effectiveDate: reversal.header.effectiveDate, recordedAt: reversal.header.recordedAt },
    original.entries.map((entry, index) => ({ id: ids[index], eventId: replacementId, accountId: entry.accountId,
      money: createMoney(amount.currency, Math.sign(entry.money.minorUnits) * amount.minorUnits) })), history.accounts);
  // Validate only the entire pair as a candidate; no standalone intermediate balance is published.
  return Object.freeze({ reversal, replacement, ...projections(history, original, [reversal, replacement]) });
}
