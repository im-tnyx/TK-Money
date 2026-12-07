import { validateAccount, type Account } from '../accounts/account';
import { validateEventHeader, type EventHeader } from './event';
import { validateLedgerEntry, type LedgerEntry } from './entry';

export type LedgerEvent = Readonly<{ header: EventHeader; entries: readonly LedgerEntry[] }>;

/** Structural validation against supplied references, not permission to post or persist. */
export function validateLedgerEvent(headerInput: unknown, entriesInput: unknown, accountsInput: unknown): LedgerEvent {
  const header = validateEventHeader(headerInput);
  if (!Array.isArray(entriesInput) || entriesInput.length === 0 || !Array.isArray(accountsInput)) {
    throw new TypeError('Missing ledger entries or account references');
  }
  const accounts = new Map<string, Account>();
  for (const input of accountsInput) {
    const account = validateAccount(input);
    if (accounts.has(account.id)) throw new Error('Duplicate account reference');
    accounts.set(account.id, account);
  }
  const ids = new Set<string>();
  const entries: LedgerEntry[] = [];
  for (const input of entriesInput) {
    const entry = validateLedgerEntry(input);
    if (ids.has(entry.id)) throw new Error('Duplicate entry identity');
    ids.add(entry.id);
    if (entry.eventId !== header.id) throw new Error('Event identity mismatch');
    const account = accounts.get(entry.accountId);
    if (!account) throw new Error('Unknown account reference');
    if (account.currency !== entry.money.currency) throw new Error('Account currency mismatch');
    entries.push(entry);
  }
  if (header.kind === 'opening' || header.kind === 'income' || header.kind === 'expense') {
    if (entries.length !== 1) throw new Error('Expected one ledger entry');
    if (header.kind === 'income' && entries[0].money.minorUnits < 0 ||
        header.kind === 'expense' && entries[0].money.minorUnits > 0) throw new Error('Invalid event direction');
  } else if (header.kind === 'transfer') {
    if (entries.length !== 2) throw new Error('Expected two transfer entries');
    const [a, b] = entries;
    if (a.accountId === b.accountId || a.money.currency !== b.money.currency ||
        a.money.minorUnits !== -b.money.minorUnits) throw new Error('Invalid transfer structure');
  }
  // Reversal target existence, negation, eligibility and replay are A7/storage gates.
  return Object.freeze({ header, entries: Object.freeze(entries) });
}
