import type { Account } from '../../domain/accounts/account';
import { validateAccountId } from '../../domain/accounts/account-validation';
import { BASIC_INVESTMENT_CREATE_PAYLOAD_VERSION, verifyBasicInvestmentCreateEvidence,
  type BasicInvestmentCreateSnapshot } from '../../domain/accounts/investment/create-codec';
import type { LedgerEvent } from '../../domain/ledger/ledger-validation';
import { validateOperationKey } from '../../domain/ledger/operation-key';
import type { ReadSession } from '../sqlite/database';
import type { AccountCreateReceipt } from './cash-storage-evidence';

function requireInvestmentEvidence(value: unknown): asserts value {
  if (!value) throw new Error('Investment storage evidence inconsistent');
}

/** Check every Investment account, v7 receipt and original-command row against
 * actual account and full ledger facts. No Investment movement or lifecycle yet.
 * Caller must additionally check complete mixed history, global identities,
 * schema and both recovery lanes. Not a standalone authoritative reader. */
export async function loadVerifiedInvestmentCreationEvidence(session: ReadSession, accounts: readonly Account[],
    events: readonly LedgerEvent[], receipts: readonly AccountCreateReceipt[]) {
  const investments = new Map(accounts.filter(account => account.type === 'investment').map(account => [account.id, account]));
  const evidence = await session.all<{ operation_key: string; command_json: string }>(
    'SELECT operation_key,command_json FROM investment_create_evidence', []);
  const originals = new Map(evidence.map(row => [validateOperationKey(row.operation_key), row.command_json]));
  requireInvestmentEvidence(investments.size === evidence.length && originals.size === evidence.length);
  const snapshots = new Map<string, BasicInvestmentCreateSnapshot>();
  const seenKeys = new Set<string>();
  for (const receipt of receipts) {
    const account = investments.get(validateAccountId(receipt.result_account_id));
    const key = validateOperationKey(receipt.operation_key);
    if (!account) {
      requireInvestmentEvidence(receipt.payload_version !== BASIC_INVESTMENT_CREATE_PAYLOAD_VERSION && !originals.has(key));
      continue;
    }
    requireInvestmentEvidence(!snapshots.has(account.id) && !seenKeys.has(key) && originals.has(key));
    const snapshot = verifyBasicInvestmentCreateEvidence(receipt.payload_version, receipt.canonical_payload, originals.get(key));
    const { plan } = snapshot;
    requireInvestmentEvidence(plan.operationKey === key && JSON.stringify(plan.account) === JSON.stringify(account));
    const related = events.filter(event => event.entries.some(entry => entry.accountId === account.id));
    requireInvestmentEvidence(plan.opening === null ? related.length === 0 :
      related.length === 1 && JSON.stringify(related[0]) === JSON.stringify(plan.opening));
    snapshots.set(account.id, snapshot); seenKeys.add(key);
  }
  requireInvestmentEvidence(snapshots.size === investments.size && seenKeys.size === originals.size);
  return snapshots;
}
