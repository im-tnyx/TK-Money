import { isPostingCurrency, type PostingCurrency } from '../money/currency';
import { isAccountType, type AccountType } from './account-type';
import { normalizeAccountName, requireAccountFields, validateAccountId } from './account-validation';

export type AccountStatus = 'active' | 'archived';
export type Account = Readonly<{
  id: string;
  name: string;
  type: AccountType;
  currency: PostingCurrency;
  status: AccountStatus;
}>;

const commonFields = ['id', 'name', 'type', 'currency'] as const;

function makeAccount(record: Record<string, unknown>, status: AccountStatus): Account {
  const id = validateAccountId(record.id);
  const name = normalizeAccountName(record.name);
  const { type, currency } = record;
  if (!isAccountType(type)) throw new TypeError('Unsupported account type');
  if (!isPostingCurrency(currency)) throw new TypeError('Unsupported posting currency');
  return Object.freeze({ id, name, type, currency, status });
}

/** Construct an active model candidate, not an account creation or posting operation. */
export function createAccount(value: unknown): Account {
  return makeAccount(requireAccountFields(value, commonFields), 'active');
}

/** Decode a canonical common record, including archived history, without silent repair. */
export function validateAccount(value: unknown): Account {
  const record = requireAccountFields(value, [...commonFields, 'status']);
  const { status } = record;
  if (status !== 'active' && status !== 'archived') throw new TypeError('Invalid account status');
  const account = makeAccount(record, status);
  if (account.name !== record.name) throw new TypeError('Noncanonical account name');
  return account;
}
