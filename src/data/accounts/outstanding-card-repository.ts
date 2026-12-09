import { CREDIT_CARD_OUTSTANDING_PAYLOAD_VERSION, decodeOutstandingCreditCardCreateSnapshot,
  verifyOutstandingCreditCardCreateEvidence, type CreditCardOutstandingCreateSnapshot } from '../../domain/accounts/credit-card/outstanding-create-codec';
import { verifyOutstandingCardV7Schema, verifyWalletV8Schema, verifyLoanV9Schema, verifyInvestmentV10Schema } from '../sqlite/account-upgrade';
import type { ReadSession, SqliteValue, WriteSession } from '../sqlite/database';
import { verifyPreparedCreditCardAdmission } from './credit-card-repository';
import { loadVerifiedV7SharedHistory, loadVerifiedV8SharedHistory, loadVerifiedV9SharedHistory, loadVerifiedV10SharedHistory, requireSharedEvidence, type VerifiedV7SharedHistory } from './shared-storage-evidence';

type Row = { slot_id: number; journal_version: number; account_kind: string; operation_key: string;
  command_json: string; payload_version: number; canonical_payload: string; phase: string; result_account_id: string | null };
type Slot = Readonly<{ phase: 'prepared' | 'committed'; snapshot: CreditCardOutstandingCreateSnapshot; verified: VerifiedV7SharedHistory }>;

/** Transaction-local v4 slot/evidence reader. Never interpret another lane
 * as empty; the shared dispatcher owns staging, cancellation and ack. */
async function readSlot(session: ReadSession, version: 7 | 8 | 9 | 10): Promise<Slot> {
  if (version === 10) await verifyInvestmentV10Schema(session);
  else if (version === 9) await verifyLoanV9Schema(session);
  else if (version === 8) await verifyWalletV8Schema(session);
  else await verifyOutstandingCardV7Schema(session);
  requireSharedEvidence(await session.first('SELECT 1 FROM pending_bank_lifecycle LIMIT 1', []) === null);
  const verified = version === 10 ? await loadVerifiedV10SharedHistory(session) : version === 9 ? await loadVerifiedV9SharedHistory(session) : version === 8 ? await loadVerifiedV8SharedHistory(session) : await loadVerifiedV7SharedHistory(session);
  const rows = await session.all<Row>('SELECT * FROM pending_account_create', []);
  requireSharedEvidence(rows.length === 1);
  const row = rows[0];
  requireSharedEvidence(row.slot_id === 1 && row.journal_version === 4 && row.account_kind === 'credit-card' &&
    row.payload_version === CREDIT_CARD_OUTSTANDING_PAYLOAD_VERSION && (row.phase === 'prepared' || row.phase === 'committed'));
  const snapshot = verifyOutstandingCreditCardCreateEvidence(row.payload_version,row.canonical_payload,row.command_json);
  requireSharedEvidence(row.operation_key === snapshot.command.operationKey &&
    row.result_account_id === (row.phase === 'committed' ? snapshot.command.accountId : null));
  if (row.phase === 'prepared') verifyPreparedCreditCardAdmission(verified,snapshot);
  else requireSharedEvidence(verified.outstandingCardSnapshots.get(snapshot.command.accountId)?.json === snapshot.json);
  return {phase:row.phase,snapshot,verified};
}
async function one(session: WriteSession, sql: string, values: readonly SqliteValue[]): Promise<void> {
  requireSharedEvidence((await session.run(sql,values)).changes === 1);
}

/** Only inside the shared manager's atomic transaction after exact prepared
 * admission. Retained command is decoded, not re-admitted as a new draft.
 * All rows and the committed marker succeed together or roll back together.
 * No standalone write/connection, auto-recovery, or fabricated observation. */
export async function commitPreparedOutstandingCardInSession(session: WriteSession, expectedJson: string, version: 7 | 8 | 9 | 10 = 7) {
  const expected = decodeOutstandingCreditCardCreateSnapshot(CREDIT_CARD_OUTSTANDING_PAYLOAD_VERSION,expectedJson);
  const slot = await readSlot(session, version);
  requireSharedEvidence(slot.snapshot.json === expected.json && slot.snapshot.canonicalPayload === expected.canonicalPayload);
  const { command, plan, json, canonicalPayload } = slot.snapshot;
  const { account, metadata, opening } = plan;
  const result = Object.freeze({ status:'committed' as const, accountId:account.id });
  if (slot.phase === 'committed') return result;
  await one(session,'INSERT INTO accounts(id,name,type,currency,status) VALUES (?,?,?,?,?)',
    [account.id,account.name,account.type,account.currency,account.status]);
  await one(session,'INSERT INTO credit_card_outstanding_metadata(account_id,owner_type,currency,credit_limit_minor,billing_day,due_day) VALUES (?,?,?,?,?,?)',
    [account.id,account.type,account.currency,metadata.creditLimit.minorUnits,metadata.billingDay,metadata.dueDay]);
  if (opening) {
    const h = opening.header;
    await one(session,'INSERT INTO ledger_events(id,kind,effective_date,recorded_at,operation_key) VALUES (?,?,?,?,?)',
      [h.id,h.kind,h.effectiveDate,h.recordedAt,h.operationKey]);
    for (const entry of opening.entries) await one(session,'INSERT INTO ledger_entries(id,event_id,account_id,currency,minor_units) VALUES (?,?,?,?,?)',
      [entry.id,entry.eventId,entry.accountId,entry.money.currency,entry.money.minorUnits]);
  }
  await one(session,'INSERT INTO account_create_operations(operation_key,payload_version,canonical_payload,result_account_id) VALUES (?,?,?,?)',
    [command.operationKey,CREDIT_CARD_OUTSTANDING_PAYLOAD_VERSION,canonicalPayload,account.id]);
  await one(session,'INSERT INTO credit_card_outstanding_create_evidence(operation_key,command_json) VALUES (?,?)',
    [command.operationKey,json]);
  await one(session,"UPDATE pending_account_create SET phase='committed',result_account_id=? WHERE slot_id=1 AND journal_version=4 AND account_kind='credit-card' AND phase='prepared' AND result_account_id IS NULL AND operation_key=? AND payload_version=4 AND command_json=? AND canonical_payload=?",
    [account.id,command.operationKey,json,canonicalPayload]);
  const checked = await readSlot(session, version);
  requireSharedEvidence(checked.phase === 'committed' && checked.snapshot.json === json && checked.snapshot.canonicalPayload === canonicalPayload);
  return result;
}
