import { normalizeAccountName, requireAccountFields, validateAccountId } from '../../domain/accounts/account-validation';
import type { Account } from '../../domain/accounts/account';
import type { BasicLedgerHistory } from '../../domain/ledger/history';
import { CASH_CREATE_PAYLOAD_VERSION } from '../../domain/accounts/cash/create-command';
import { projectLedgerBalances } from '../../domain/ledger/balance';
import { validateEffectiveDate } from '../../domain/ledger/financial-date';
import { validateOperationKey } from '../../domain/ledger/operation-key';
import { createMoney } from '../../domain/money/money';
import { loadBasicHistory } from './basic-history';
import { SqliteFoundationError, type ReadSession } from '../sqlite/database';

export type AccountCreateReceipt = { operation_key: string; payload_version: number; canonical_payload: string; result_account_id: string };

function requireConsistent(value: unknown): asserts value {
  if (!value) throw new SqliteFoundationError('unsupported-schema');
}

/** Verify immutable Cash receipt semantics independently of current renamed metadata.
 * No new-write name/amount caps and no fabrication of original opening identities. */
export async function verifyCashHistory(session: ReadSession): Promise<void> {
  const history = await loadBasicHistory(session);
  const projection = projectLedgerBalances(history.accounts, history.events);
  const accounts = new Map(history.accounts.map(account => [account.id, account]));
  requireConsistent(history.accounts.every(account => account.type === 'cash'));
  for (const account of history.accounts) {
    if (account.status === 'archived') requireConsistent(projection.accounts.find(row => row.accountId === account.id)?.balance.minorUnits === 0);
  }
  const receipts = await session.all<AccountCreateReceipt>('SELECT operation_key,payload_version,canonical_payload,result_account_id FROM account_create_operations', []);
  requireConsistent(receipts.length === accounts.size);
  const seen = new Set<string>();
  const eventKeys = new Set(history.events.map(event => event.header.operationKey));
  for (const row of receipts) {
    const id = validateAccountId(row.result_account_id);
    const account = accounts.get(id);
    requireConsistent(account && !seen.has(id) && row.payload_version === CASH_CREATE_PAYLOAD_VERSION && typeof row.canonical_payload === 'string');
    requireConsistent(!eventKeys.has(validateOperationKey(row.operation_key)));
    verifyCashReceipt(history, account, row);
    seen.add(id);
  }
}

/** Check one legacy Cash receipt against the already validated shared history. */
export function verifyCashReceipt(history: BasicLedgerHistory, account: Account, row: AccountCreateReceipt): void {
  const id = account.id;
  requireConsistent(account.type === 'cash' && row.result_account_id === id && row.payload_version === CASH_CREATE_PAYLOAD_VERSION && typeof row.canonical_payload === 'string');
  const raw = requireAccountFields(JSON.parse(row.canonical_payload), ['kind', 'name', 'currency', 'openingMinorUnits', 'effectiveDate']);
  const name = normalizeAccountName(raw.name);
  const amount = createMoney(raw.currency, raw.openingMinorUnits);
  const effectiveDate = validateEffectiveDate(raw.effectiveDate);
  requireConsistent(raw.kind === 'cash' && amount.currency === account.currency && amount.minorUnits >= 0);
  requireConsistent(row.canonical_payload === JSON.stringify({ kind: 'cash', name, currency: amount.currency, openingMinorUnits: amount.minorUnits, effectiveDate }));
  const openings = history.events.filter(event => event.header.kind === 'opening' && event.entries[0].accountId === id);
  if (amount.minorUnits === 0) requireConsistent(openings.length === 0);
  else {
    requireConsistent(openings.length === 1);
    const event = openings[0];
    requireConsistent(event.header.effectiveDate === effectiveDate && event.entries[0].money.minorUnits === amount.minorUnits &&
      event.entries[0].money.currency === amount.currency);
  }
}
