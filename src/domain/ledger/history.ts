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
    if (header.kind === 'reversal') throw new Error('Reversal history policy is pending');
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
      if (entry.money.minorUnits < 0) throw new Error('Negative opening policy is pending');
      if (openedAccounts.has(entry.accountId)) throw new Error('Duplicate account opening');
      openedAccounts.add(entry.accountId);
    }
    events.push(event);
  }
  return Object.freeze({ accounts: Object.freeze(accounts), events: Object.freeze(events) });
}
