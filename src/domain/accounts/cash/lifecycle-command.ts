import { normalizeAccountName, normalizeNewAccountName, requireAccountFields, validateAccountId } from '../account-validation';

export type CashLifecycleCommand = Readonly<{ kind: 'cash.rename'; accountId: string; expectedName: string; name: string }> |
  Readonly<{ kind: 'cash.archive'; accountId: string; expectedName: string }>;

/** Explicit Cash-only metadata commands. The expected name is a stale-form guard, not a revision token. */
export function prepareCashLifecycle(input: unknown): CashLifecycleCommand {
  if (input === null || typeof input !== 'object' || !Object.hasOwn(input, 'kind')) throw new TypeError('Invalid Cash lifecycle command');
  const kind = (input as Record<string, unknown>).kind;
  if (kind !== 'cash.rename' && kind !== 'cash.archive') throw new TypeError('Unsupported Cash lifecycle command');
  const raw = requireAccountFields(input, kind === 'cash.rename' ? ['kind', 'accountId', 'expectedName', 'name'] : ['kind', 'accountId', 'expectedName']);
  const accountId = validateAccountId(raw.accountId);
  const expectedName = normalizeAccountName(raw.expectedName);
  if (expectedName !== raw.expectedName) throw new TypeError('Noncanonical expected account name');
  return kind === 'cash.rename'
    ? Object.freeze({ kind, accountId, expectedName, name: normalizeNewAccountName(raw.name) })
    : Object.freeze({ kind, accountId, expectedName });
}
