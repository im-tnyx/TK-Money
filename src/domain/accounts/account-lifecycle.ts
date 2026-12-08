import { validateMoney } from '../money/money';
import { validateAccount, type Account } from './account';
import { normalizeNewAccountName, requireAccountFields, validateAccountId } from './account-validation';

/** Lifecycle guard only. Active state is not sufficient for financial posting eligibility. */
export function requireActiveAccount(value: unknown): Account {
  const account = validateAccount(value);
  if (account.status !== 'active') throw new Error('Account is archived');
  return account;
}

export function renameAccount(value: unknown, name: unknown): Account {
  const account = requireActiveAccount(value);
  return Object.freeze({ ...account, name: normalizeNewAccountName(name) });
}

/**
 * Pure archive candidate with a conservative zero-balance gate. A future repository
 * must derive and check the authoritative balance inside the serialized write.
 * Nonzero archive, restore, correction exceptions and retry policy remain deferred.
 */
export function proposeAccountArchive(value: unknown, evidence: unknown): Account {
  const account = requireActiveAccount(value);
  const snapshot = requireAccountFields(evidence, ['accountId', 'balance']);
  if (validateAccountId(snapshot.accountId) !== account.id) throw new Error('Balance account mismatch');
  const balance = validateMoney(snapshot.balance);
  if (balance.currency !== account.currency) throw new Error('Balance currency mismatch');
  if (balance.minorUnits !== 0) throw new Error('Nonzero balance archive policy is pending');
  return Object.freeze({ ...account, status: 'archived' });
}
