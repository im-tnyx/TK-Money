import type { Account } from '../../domain/accounts/account';
import { validateAccountId } from '../../domain/accounts/account-validation';
import { BASIC_LOAN_CREATE_PAYLOAD_VERSION, verifyBasicLoanCreateEvidence,
  type BasicLoanCreateSnapshot } from '../../domain/accounts/loan/create-codec';
import type { LedgerEvent } from '../../domain/ledger/ledger-validation';
import { validateOperationKey } from '../../domain/ledger/operation-key';
import type { ReadSession } from '../sqlite/database';
import type { AccountCreateReceipt } from './cash-storage-evidence';

function requireLoanEvidence(value: unknown): asserts value {
  if (!value) throw new Error('Loan storage evidence inconsistent');
}

/** Check every Loan account, v6 receipt and original-command row against
 * actual account and full ledger facts. No Loan movement or lifecycle yet.
 * Caller additionally checks complete mixed history and global identities. */
export async function loadVerifiedLoanCreationEvidence(session: ReadSession, accounts: readonly Account[],
    events: readonly LedgerEvent[], receipts: readonly AccountCreateReceipt[]) {
  const loans = new Map(accounts.filter(account => account.type === 'loan').map(account => [account.id, account]));
  const evidence = await session.all<{ operation_key: string; command_json: string }>(
    'SELECT operation_key,command_json FROM loan_create_evidence', []);
  const originals = new Map(evidence.map(row => [validateOperationKey(row.operation_key), row.command_json]));
  requireLoanEvidence(loans.size === evidence.length && originals.size === evidence.length);
  const snapshots = new Map<string, BasicLoanCreateSnapshot>();
  const seenKeys = new Set<string>();
  for (const receipt of receipts) {
    const account = loans.get(validateAccountId(receipt.result_account_id));
    const key = validateOperationKey(receipt.operation_key);
    if (!account) {
      requireLoanEvidence(receipt.payload_version !== BASIC_LOAN_CREATE_PAYLOAD_VERSION && !originals.has(key));
      continue;
    }
    requireLoanEvidence(!snapshots.has(account.id) && !seenKeys.has(key) && originals.has(key));
    const snapshot = verifyBasicLoanCreateEvidence(receipt.payload_version, receipt.canonical_payload, originals.get(key));
    const { plan } = snapshot;
    requireLoanEvidence(plan.operationKey === key && JSON.stringify(plan.account) === JSON.stringify(account));
    const related = events.filter(event => event.entries.some(entry => entry.accountId === account.id));
    requireLoanEvidence(plan.opening === null ? related.length === 0 :
      related.length === 1 && JSON.stringify(related[0]) === JSON.stringify(plan.opening));
    snapshots.set(account.id, snapshot); seenKeys.add(key);
  }
  requireLoanEvidence(snapshots.size === loans.size && seenKeys.size === originals.size);
  return snapshots;
}
