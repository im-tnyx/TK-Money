import type { Account } from '../../domain/accounts/account';
import { validateAccountId } from '../../domain/accounts/account-validation';
import { CREDIT_CARD_CREATE_PAYLOAD_VERSION, verifyCreditCardCreateEvidence,
  type CreditCardCreateSnapshot } from '../../domain/accounts/credit-card/create-codec';
import { validateOperationKey } from '../../domain/ledger/operation-key';
import type { ReadSession } from '../sqlite/database';
import type { AccountCreateReceipt } from './cash-storage-evidence';

type CardMetadataRow = Readonly<{
  account_id: string; owner_type: string; currency: string; credit_limit_minor: number;
  available_limit_minor: number; observed_at: string; observation_source: string;
  billing_day: number; due_day: number;
}>;
type CardEvidenceRow = Readonly<{ operation_key: string; command_json: string }>;

function requireCardEvidence(value: unknown): asserts value {
  if (!value) throw new Error('Credit Card storage evidence inconsistent');
}

/** Verify the entire Card metadata/evidence lane against already decoded
 * accounts and ALL create receipts. This is not a standalone history reader:
 * the enclosing V6 verifier checks every ledger row and the global key space. */
export async function loadVerifiedCardCreationEvidence(session: ReadSession,
    accounts: readonly Account[], receipts: readonly AccountCreateReceipt[]) {
  const cards = new Map(accounts.filter(account => account.type === 'credit-card').map(account => [account.id, account]));
  const rows = await session.all<CardMetadataRow>(
    'SELECT account_id,owner_type,currency,credit_limit_minor,available_limit_minor,observed_at,observation_source,billing_day,due_day FROM credit_card_metadata', []);
  const evidence = await session.all<CardEvidenceRow>('SELECT operation_key,command_json FROM credit_card_create_evidence', []);
  const metadata = new Map(rows.map(row => [validateAccountId(row.account_id), row]));
  const originals = new Map(evidence.map(row => [validateOperationKey(row.operation_key), row.command_json]));
  requireCardEvidence(rows.length === cards.size && metadata.size === rows.length &&
    evidence.length === cards.size && originals.size === evidence.length);
  const snapshots = new Map<string, CreditCardCreateSnapshot>();
  const seenKeys = new Set<string>();
  for (const receipt of receipts) {
    const account = cards.get(receipt.result_account_id);
    if (!account) {
      requireCardEvidence(receipt.payload_version !== CREDIT_CARD_CREATE_PAYLOAD_VERSION && !originals.has(receipt.operation_key));
      continue;
    }
    const key = validateOperationKey(receipt.operation_key);
    requireCardEvidence(!snapshots.has(account.id) && !seenKeys.has(key) && originals.has(key));
    const snapshot = verifyCreditCardCreateEvidence(receipt.payload_version, receipt.canonical_payload, originals.get(key));
    const { plan } = snapshot;
    requireCardEvidence(plan.operationKey === key && JSON.stringify(plan.account) === JSON.stringify(account));
    const row = metadata.get(account.id);
    const expected = plan.metadata;
    requireCardEvidence(row && row.owner_type === 'credit-card' && row.currency === account.currency &&
      row.credit_limit_minor === expected.creditLimit.minorUnits &&
      row.available_limit_minor === expected.availableLimit.amount.minorUnits &&
      row.observed_at === expected.availableLimit.observedAt && row.observation_source === expected.availableLimit.source &&
      row.billing_day === expected.billingDay && row.due_day === expected.dueDay);
    snapshots.set(account.id, snapshot);
    seenKeys.add(key);
  }
  requireCardEvidence(snapshots.size === cards.size && seenKeys.size === originals.size);
  return snapshots;
}
