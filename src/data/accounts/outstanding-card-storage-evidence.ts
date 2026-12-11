import type { Account } from '../../domain/accounts/account';
import { validateAccountId } from '../../domain/accounts/account-validation';
import { CREDIT_CARD_OUTSTANDING_PAYLOAD_VERSION, verifyOutstandingCreditCardCreateEvidence,
  type CreditCardOutstandingCreateSnapshot } from '../../domain/accounts/credit-card/outstanding-create-codec';
import { validateOperationKey } from '../../domain/ledger/operation-key';
import type { ReadSession } from '../sqlite/database';
import type { AccountCreateReceipt } from './cash-storage-evidence';

type MetadataRow = Readonly<{ account_id: string; owner_type: string; currency: string;
  credit_limit_minor: number; billing_day: number; due_day: number }>;
type EvidenceRow = Readonly<{ operation_key: string; command_json: string }>;
function requireEvidence(value: unknown): asserts value {
  if (!value) throw new Error('Outstanding Credit Card evidence inconsistent');
}

/** Verify ALL new metadata and command rows against ALL accounts/receipts.
 * Only exact v4 receipts select this lane; wrong owner, orphan, duplicate,
 * legacy overlap and unknown receipts must not be silently filtered away.
 * The enclosing V7 history verifier checks the other lane and full ledger. */
export async function loadVerifiedOutstandingCardCreationEvidence(session: ReadSession,
    accounts: readonly Account[], receipts: readonly AccountCreateReceipt[]) {
  const byId = new Map(accounts.map(account => [account.id, account]));
  const rows = await session.all<MetadataRow>(
    'SELECT account_id,owner_type,currency,credit_limit_minor,billing_day,due_day FROM credit_card_outstanding_metadata', []);
  const evidence = await session.all<EvidenceRow>('SELECT operation_key,command_json FROM credit_card_outstanding_create_evidence', []);
  const metadata = new Map(rows.map(row => [validateAccountId(row.account_id), row]));
  const originals = new Map(evidence.map(row => [validateOperationKey(row.operation_key), row.command_json]));
  requireEvidence(metadata.size === rows.length && originals.size === evidence.length);
  const snapshots = new Map<string, CreditCardOutstandingCreateSnapshot>();
  const seen = new Set<string>();
  for (const receipt of receipts) {
    if (receipt.payload_version !== CREDIT_CARD_OUTSTANDING_PAYLOAD_VERSION) {
      requireEvidence(!metadata.has(receipt.result_account_id) && !originals.has(receipt.operation_key));
      continue;
    }
    const account = byId.get(validateAccountId(receipt.result_account_id));
    const key = validateOperationKey(receipt.operation_key);
    requireEvidence(account?.type === 'credit-card' && !snapshots.has(account.id) && !seen.has(key));
    const snapshot = verifyOutstandingCreditCardCreateEvidence(receipt.payload_version, receipt.canonical_payload, originals.get(key));
    const { plan } = snapshot, row = metadata.get(account.id);
    requireEvidence(plan.operationKey === key && JSON.stringify(plan.account) === JSON.stringify(account));
    requireEvidence(row && row.owner_type === 'credit-card' && row.currency === account.currency &&
      row.credit_limit_minor === plan.metadata.creditLimit.minorUnits &&
      row.billing_day === plan.metadata.billingDay && row.due_day === plan.metadata.dueDay);
    snapshots.set(account.id, snapshot); seen.add(key);
  }
  requireEvidence(snapshots.size === metadata.size && seen.size === originals.size);
  return snapshots;
}
