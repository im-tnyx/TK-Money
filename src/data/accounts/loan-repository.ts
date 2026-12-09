import { BASIC_LOAN_CREATE_PAYLOAD_VERSION, decodeBasicLoanCreateSnapshot, verifyBasicLoanCreateEvidence,
  type BasicLoanCreateSnapshot } from '../../domain/accounts/loan/create-codec';
import { verifyLoanV9Schema, verifyInvestmentV10Schema } from '../sqlite/account-upgrade';
import type { ReadSession, SqliteValue, WriteSession } from '../sqlite/database';
import { loadVerifiedV9SharedHistory, loadVerifiedV10SharedHistory, projectVerifiedMixedOpeningHistory, requireSharedEvidence, type MixedVerifiedHistory } from './shared-storage-evidence';

type Row = { slot_id: number; journal_version: number; account_kind: string; operation_key: string;
  command_json: string; payload_version: number; canonical_payload: string; phase: string; result_account_id: string | null };

/** The exact same committed and proposed mixed evidence checks are used by
 * the dispatcher and writer. No caller-supplied debt or historical posting. */
export function verifyLoanPendingEvidence(verified: MixedVerifiedHistory, snapshot: BasicLoanCreateSnapshot,
    phase: 'prepared' | 'committed'): void {
  requireSharedEvidence(verified.loanSnapshots !== undefined);
  const { command, plan } = snapshot;
  if (phase === 'prepared') {
    requireSharedEvidence(!verified.history.accounts.some(account => account.id === plan.account.id) &&
      !verified.reservedKeys.has(plan.operationKey) &&
      (plan.opening === null || !verified.reservedKeys.has(plan.opening.header.operationKey)));
    projectVerifiedMixedOpeningHistory(verified, [...verified.history.accounts, plan.account],
      plan.opening ? [...verified.history.events, plan.opening] : verified.history.events,
      [{ account: plan.account, operationKey: plan.operationKey, opening: plan.opening }]);
  } else {
    requireSharedEvidence(verified.loanSnapshots.get(command.accountId)?.json === snapshot.json &&
      verified.receipts.some(row => row.payload_version === BASIC_LOAN_CREATE_PAYLOAD_VERSION &&
        row.operation_key === command.operationKey && row.result_account_id === command.accountId &&
        row.canonical_payload === snapshot.canonicalPayload));
  }
}
async function readSlot(session: ReadSession, version: 9 | 10) {
  if (version === 10) await verifyInvestmentV10Schema(session);
  else await verifyLoanV9Schema(session);
  requireSharedEvidence(await session.first('SELECT 1 FROM pending_bank_lifecycle LIMIT 1', []) === null);
  const verified = version === 10 ? await loadVerifiedV10SharedHistory(session) : await loadVerifiedV9SharedHistory(session);
  const rows = await session.all<Row>('SELECT * FROM pending_account_create', []);
  requireSharedEvidence(rows.length === 1);
  const row = rows[0];
  requireSharedEvidence(row.slot_id === 1 && row.journal_version === 6 && row.account_kind === 'loan' &&
    row.payload_version === BASIC_LOAN_CREATE_PAYLOAD_VERSION && (row.phase === 'prepared' || row.phase === 'committed'));
  const snapshot = verifyBasicLoanCreateEvidence(row.payload_version, row.canonical_payload, row.command_json);
  requireSharedEvidence(row.operation_key === snapshot.command.operationKey &&
    row.result_account_id === (row.phase === 'committed' ? snapshot.command.accountId : null));
  verifyLoanPendingEvidence(verified, snapshot, row.phase);
  return { phase: row.phase, snapshot };
}
async function one(session: WriteSession, sql: string, params: readonly SqliteValue[]): Promise<void> {
  requireSharedEvidence((await session.run(sql, params)).changes === 1);
}

/** Only a transaction-scoped helper; the shared owner must admit the exact
 * new operation at stage, then supply its retained command on commit/retry.
 * A failure rolls back the account, optional opening, both receipts and
 * committed marker together. No standalone connection or auto-recovery. */
export async function commitPreparedLoanInSession(session: WriteSession, expectedJson: string, version: 9 | 10 = 9) {
  const expected = decodeBasicLoanCreateSnapshot(BASIC_LOAN_CREATE_PAYLOAD_VERSION, expectedJson);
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
    [command.operationKey, BASIC_LOAN_CREATE_PAYLOAD_VERSION, canonicalPayload, account.id]);
  await one(session, 'INSERT INTO loan_create_evidence(operation_key,command_json) VALUES (?,?)', [command.operationKey, json]);
  await one(session, "UPDATE pending_account_create SET phase='committed',result_account_id=? WHERE slot_id=1 AND journal_version=6 AND account_kind='loan' AND phase='prepared' AND result_account_id IS NULL AND operation_key=? AND payload_version=6 AND command_json=? AND canonical_payload=?",
    [account.id, command.operationKey, json, canonicalPayload]);
  const checked = await readSlot(session, version);
  requireSharedEvidence(checked.phase === 'committed' && checked.snapshot.json === json && checked.snapshot.canonicalPayload === canonicalPayload);
  return result;
}
