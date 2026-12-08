import { validateAccount, type Account } from '../accounts/account';
import { validateLedgerEvent, type LedgerEvent } from './ledger-validation';
import { requireFields } from './record-validation';

export type BasicLedgerHistory = Readonly<{
  accounts: readonly Account[];
  events: readonly LedgerEvent[];
}>;

/** Interim A5 scope; special-account monetary semantics remain unapproved. */
export function requireBasicAccount(value: unknown): Account {
  const account = validateAccount(value);
  if (account.type !== 'cash' && account.type !== 'bank' && account.type !== 'wallet') {
    throw new Error('Special account policy is pending');
  }
  return account;
}

/** Validate all supplied records, not their storage completeness or posting eligibility. */
export function validateBasicLedgerHistory(accountsInput: unknown, eventsInput: unknown): BasicLedgerHistory {
  if (!Array.isArray(accountsInput) || !Array.isArray(eventsInput)) {
    throw new TypeError('Invalid ledger history');
  }
  const accounts: Account[] = [];
  const accountIds = new Set<string>();
  for (const input of accountsInput) {
    const account = requireBasicAccount(input);
    if (accountIds.has(account.id)) throw new Error('Duplicate account identity');
    accountIds.add(account.id);
    accounts.push(account);
  }
  const events: LedgerEvent[] = [];
  const eventIds = new Set<string>();
  const entryIds = new Set<string>();
  const operationKeys = new Set<string>();
  const openedAccounts = new Set<string>();
  for (const input of eventsInput) {
    const record = requireFields(input, ['header', 'entries']);
    const event = validateLedgerEvent(record.header, record.entries, accounts);
    const { header, entries } = event;
    if (eventIds.has(header.id)) throw new Error('Duplicate event identity');
    eventIds.add(header.id);
    // This is an ambiguity guard for one supplied snapshot, not durable replay.
    if (operationKeys.has(header.operationKey)) throw new Error('Duplicate operation key');
    operationKeys.add(header.operationKey);
    for (const entry of entries) {
      if (entryIds.has(entry.id)) throw new Error('Duplicate entry identity in history');
      entryIds.add(entry.id);
    }
    if (header.kind === 'opening') {
      const entry = entries[0];
      if (entry.money.minorUnits < 0 && accounts.find(account => account.id === entry.accountId)?.type !== 'bank') {
        throw new Error('Negative opening is not allowed for this account');
      }
      if (openedAccounts.has(entry.accountId)) throw new Error('Duplicate account opening');
      openedAccounts.add(entry.accountId);
    }
    events.push(event);
  }
  validateReversalRelations(events);
  return Object.freeze({ accounts: Object.freeze(accounts), events: Object.freeze(events) });
}

/** A7 supports one full reversal of an original income, expense or transfer only. */
function validateReversalRelations(events: readonly LedgerEvent[]): void {
  const byId = new Map(events.map((event) => [event.header.id, event]));
  const reversals = new Map<string, LedgerEvent>();
  for (const event of events) {
    const { header, entries } = event;
    if (header.kind !== 'reversal') continue;
    const original = byId.get(header.originalEventId);
    if (!original || original.header.kind === 'opening' || original.header.kind === 'reversal' ||
        'replacesEventId' in original.header) throw new Error('Reversal history has unsupported or missing original');
    if (reversals.has(header.originalEventId)) throw new Error('Duplicate reversal');
    if (header.effectiveDate < original.header.effectiveDate) throw new Error('Reversal precedes original date');
    // Original supported kinds have distinct accounts; compare by account, not entry ordering.
    const originals = new Map(original.entries.map((entry) => [entry.accountId, entry.money]));
    const seen = new Set<string>();
    if (entries.length !== originals.size) throw new Error('Incomplete reversal');
    for (const entry of entries) {
      const money = originals.get(entry.accountId);
      if (seen.has(entry.accountId) || !money || money.currency !== entry.money.currency ||
          money.minorUnits !== -entry.money.minorUnits) throw new Error('Invalid reversal negation');
      seen.add(entry.accountId);
    }
    reversals.set(header.originalEventId, event);
    if (header.replacementEventId !== undefined) {
      const replacement = byId.get(header.replacementEventId);
      if (!replacement || !('replacesEventId' in replacement.header) ||
          replacement.header.replacesEventId !== original.header.id || replacement.header.kind !== original.header.kind ||
          replacement.header.effectiveDate !== header.effectiveDate || replacement.header.recordedAt !== header.recordedAt) {
        throw new Error('Incomplete or inconsistent correction pair');
      }
      if (replacement.entries.length !== originals.size) throw new Error('Invalid replacement account set');
      const replacementAccounts = new Set<string>();
      for (const entry of replacement.entries) {
        const money = originals.get(entry.accountId);
        if (replacementAccounts.has(entry.accountId) || !money || money.currency !== entry.money.currency ||
            Math.sign(money.minorUnits) !== Math.sign(entry.money.minorUnits)) throw new Error('Invalid replacement account or direction');
        replacementAccounts.add(entry.accountId);
      }
    }
  }
  for (const { header } of events) {
    if (!('replacesEventId' in header)) continue;
    const reversal = reversals.get(header.replacesEventId!);
    if (!reversal || reversal.header.kind !== 'reversal' || reversal.header.replacementEventId !== header.id) {
      throw new Error('Missing reciprocal correction link');
    }
  }
}
