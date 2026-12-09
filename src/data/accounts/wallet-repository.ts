import { WALLET_CREATE_PAYLOAD_VERSION, decodeWalletCreateSnapshot, verifyWalletCreateEvidence,
  type WalletCreateSnapshot } from '../../domain/accounts/wallet/create-codec';
import { verifyWalletV8Schema, verifyLoanV9Schema, verifyInvestmentV10Schema } from '../sqlite/account-upgrade';
import type { ReadSession, SqliteValue, WriteSession } from '../sqlite/database';
import { loadVerifiedV8SharedHistory, loadVerifiedV9SharedHistory, loadVerifiedV10SharedHistory, planVerifiedV6BasicOpening, requireSharedEvidence, type MixedVerifiedHistory } from './shared-storage-evidence';

type Row = { slot_id: number; journal_version: number; account_kind: string; operation_key: string;
  command_json: string; payload_version: number; canonical_payload: string; phase: string; result_account_id: string | null };

/** Same mixed planner and exact v5 evidence for both dispatcher and writer. */
export function verifyWalletPendingEvidence(verified: MixedVerifiedHistory, snapshot: WalletCreateSnapshot,
    phase: 'prepared' | 'committed'): void {
  requireSharedEvidence(verified.walletSnapshots !== undefined);
  const { command, plan } = snapshot;
  if (phase === 'prepared') {
    const projected = planVerifiedV6BasicOpening(verified, { account: plan.account, amount: plan.amount,
      operationKey: plan.operationKey, opening: command.opening && { ...command.opening, effectiveDate: plan.effectiveDate } });
    requireSharedEvidence(JSON.stringify(projected.account) === JSON.stringify(plan.account) &&
      JSON.stringify(projected.opening) === JSON.stringify(plan.opening));
  } else {
    requireSharedEvidence(verified.walletSnapshots.get(command.accountId)?.json === snapshot.json &&
      verified.receipts.some(row => row.payload_version === WALLET_CREATE_PAYLOAD_VERSION &&
        row.operation_key === command.operationKey && row.result_account_id === command.accountId &&
        row.canonical_payload === snapshot.canonicalPayload));
  }
}
async function readSlot(session: ReadSession, version: 8 | 9 | 10) {
  if (version === 10) await verifyInvestmentV10Schema(session);
  else if (version === 9) await verifyLoanV9Schema(session);
  else await verifyWalletV8Schema(session);
  requireSharedEvidence(await session.first('SELECT 1 FROM pending_bank_lifecycle LIMIT 1', []) === null);
  const verified = version === 10 ? await loadVerifiedV10SharedHistory(session) : version === 9 ? await loadVerifiedV9SharedHistory(session) : await loadVerifiedV8SharedHistory(session);
  const rows = await session.all<Row>('SELECT * FROM pending_account_create', []);
  requireSharedEvidence(rows.length === 1);
  const row = rows[0];
  requireSharedEvidence(row.slot_id === 1 && row.journal_version === 5 && row.account_kind === 'wallet' &&
    row.payload_version === WALLET_CREATE_PAYLOAD_VERSION && (row.phase === 'prepared' || row.phase === 'committed'));
  const snapshot = verifyWalletCreateEvidence(row.payload_version, row.canonical_payload, row.command_json);
  requireSharedEvidence(row.operation_key === snapshot.command.operationKey &&
    row.result_account_id === (row.phase === 'committed' ? snapshot.command.accountId : null));
  verifyWalletPendingEvidence(verified, snapshot, row.phase);
  return { phase: row.phase, snapshot };
}
async function one(session: WriteSession, sql: string, params: readonly SqliteValue[]): Promise<void> {
  requireSharedEvidence((await session.run(sql, params)).changes === 1);
}

/** Transaction-only Wallet creation. Caller owns the shared manager and
 * exact stage/recovery flow. No alternate connection, mutable balance or
 * fabricated metadata. All records and committed marker are atomic. */
export async function commitPreparedWalletInSession(session: WriteSession, expectedJson: string, version: 8 | 9 | 10 = 8) {
  const expected = decodeWalletCreateSnapshot(WALLET_CREATE_PAYLOAD_VERSION, expectedJson);
  const slot = await readSlot(session, version);
  requireSharedEvidence(slot.snapshot.json === expected.json && slot.snapshot.canonicalPayload === expected.canonicalPayload);
  const { command, plan, json, canonicalPayload } = slot.snapshot;
  const { account, opening } = plan;
  const result = Object.freeze({ status: 'committed' as const, accountId: account.id });
  if (slot.phase === 'committed') return result;
  await one(session, 'INSERT INTO accounts(id,name,type,currency,status) VALUES (?,?,?,?,?)',
    [account.id, account.name, account.type, account.currency, account.status]);
  if (opening) {
    const h = opening.header;
    await one(session, 'INSERT INTO ledger_events(id,kind,effective_date,recorded_at,operation_key) VALUES (?,?,?,?,?)',
      [h.id, h.kind, h.effectiveDate, h.recordedAt, h.operationKey]);
    for (const e of opening.entries) await one(session, 'INSERT INTO ledger_entries(id,event_id,account_id,currency,minor_units) VALUES (?,?,?,?,?)',
      [e.id, e.eventId, e.accountId, e.money.currency, e.money.minorUnits]);
  }
  await one(session, 'INSERT INTO account_create_operations(operation_key,payload_version,canonical_payload,result_account_id) VALUES (?,?,?,?)',
    [command.operationKey, WALLET_CREATE_PAYLOAD_VERSION, canonicalPayload, account.id]);
  await one(session, 'INSERT INTO wallet_create_evidence(operation_key,command_json) VALUES (?,?)', [command.operationKey, json]);
  await one(session, "UPDATE pending_account_create SET phase='committed',result_account_id=? WHERE slot_id=1 AND journal_version=5 AND account_kind='wallet' AND phase='prepared' AND result_account_id IS NULL AND operation_key=? AND payload_version=5 AND command_json=? AND canonical_payload=?",
    [account.id, command.operationKey, json, canonicalPayload]);
  const checked = await readSlot(session, version);
  requireSharedEvidence(checked.phase === 'committed' && checked.snapshot.json === json && checked.snapshot.canonicalPayload === canonicalPayload);
  return result;
}
