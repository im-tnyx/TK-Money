import type { Account } from '../../domain/accounts/account';
import { validateAccountId } from '../../domain/accounts/account-validation';
import { WALLET_CREATE_PAYLOAD_VERSION, verifyWalletCreateEvidence,
  type WalletCreateSnapshot } from '../../domain/accounts/wallet/create-codec';
import type { LedgerEvent } from '../../domain/ledger/ledger-validation';
import { validateOperationKey } from '../../domain/ledger/operation-key';
import type { ReadSession } from '../sqlite/database';
import type { AccountCreateReceipt } from './cash-storage-evidence';

function requireWalletEvidence(value: unknown): asserts value {
  if (!value) throw new Error('Wallet storage evidence inconsistent');
}

/** Check every Wallet account, v5 receipt and original-command row against
 * actual account and full ledger facts. No Wallet movement or lifecycle yet.
 * Caller additionally checks complete mixed history and global identities. */
export async function loadVerifiedWalletCreationEvidence(session: ReadSession, accounts: readonly Account[],
    events: readonly LedgerEvent[], receipts: readonly AccountCreateReceipt[]) {
  const wallets = new Map(accounts.filter(account => account.type === 'wallet').map(account => [account.id, account]));
  const evidence = await session.all<{ operation_key: string; command_json: string }>(
    'SELECT operation_key,command_json FROM wallet_create_evidence', []);
  const originals = new Map(evidence.map(row => [validateOperationKey(row.operation_key), row.command_json]));
  requireWalletEvidence(wallets.size === evidence.length && originals.size === evidence.length);
  const snapshots = new Map<string, WalletCreateSnapshot>();
  const seenKeys = new Set<string>();
  for (const receipt of receipts) {
    const account = wallets.get(validateAccountId(receipt.result_account_id));
    const key = validateOperationKey(receipt.operation_key);
    if (!account) {
      requireWalletEvidence(receipt.payload_version !== WALLET_CREATE_PAYLOAD_VERSION && !originals.has(key));
      continue;
    }
    requireWalletEvidence(!snapshots.has(account.id) && !seenKeys.has(key) && originals.has(key));
    const snapshot = verifyWalletCreateEvidence(receipt.payload_version, receipt.canonical_payload, originals.get(key));
    const { plan } = snapshot;
    requireWalletEvidence(plan.operationKey === key && JSON.stringify(plan.account) === JSON.stringify(account));
    const related = events.filter(event => event.entries.some(entry => entry.accountId === account.id));
    requireWalletEvidence(plan.opening === null ? related.length === 0 :
      related.length === 1 && JSON.stringify(related[0]) === JSON.stringify(plan.opening));
    snapshots.set(account.id, snapshot); seenKeys.add(key);
  }
  requireWalletEvidence(snapshots.size === wallets.size && seenKeys.size === originals.size);
  return snapshots;
}
