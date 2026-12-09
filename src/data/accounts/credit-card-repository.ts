import { CREDIT_CARD_CREATE_PAYLOAD_VERSION, decodeCreditCardCreateSnapshot,
  verifyCreditCardCreateEvidence, type CreditCardCreateSnapshot } from '../../domain/accounts/credit-card/create-codec';
import type { CreditCardOutstandingCreateSnapshot } from '../../domain/accounts/credit-card/outstanding-create-codec';
import { projectCardOpeningHistory } from '../../domain/ledger/card-opening-history';
import { verifyCreditCardV6Schema } from '../sqlite/account-upgrade';
import type { ReadSession, SqliteValue, WriteSession } from '../sqlite/database';
import { loadVerifiedV6SharedHistory, allVerifiedCardSnapshots, requireSharedEvidence, type VerifiedV6SharedHistory, type MixedVerifiedHistory } from './shared-storage-evidence';

type CardSlotRow = Readonly<{
  slot_id: number; journal_version: number; account_kind: string; operation_key: string;
  command_json: string; payload_version: number; canonical_payload: string;
  phase: string; result_account_id: string | null;
}>;
export type CreditCardCommitResult = Readonly<{ status: 'committed'; accountId: string }>;

function assertCommitted(verified: VerifiedV6SharedHistory, snapshot: CreditCardCreateSnapshot): void {
  requireSharedEvidence(verified.cardSnapshots.get(snapshot.command.accountId)?.json === snapshot.json &&
    verified.receipts.some(row => row.operation_key === snapshot.command.operationKey &&
      row.result_account_id === snapshot.command.accountId && row.payload_version === CREDIT_CARD_CREATE_PAYLOAD_VERSION &&
      row.canonical_payload === snapshot.canonicalPayload));
}

export function verifyPreparedCreditCardAdmission(verified: MixedVerifiedHistory, snapshot: CreditCardCreateSnapshot | CreditCardOutstandingCreateSnapshot): void {
  const { plan } = snapshot;
  requireSharedEvidence(!verified.history.accounts.some(account => account.id === plan.account.id) &&
    !verified.reservedKeys.has(plan.operationKey) &&
    (plan.opening === null || !verified.reservedKeys.has(plan.opening.header.operationKey)));
  // Check global event/entry identities, complete mixed history and exact
  // representability before inserting anything. Never use a basic opening
  // planner to admit a Card or infer its debt from the limit.
  const evidence = [...allVerifiedCardSnapshots(verified), snapshot].map(({ plan: value }) =>
    ({ account: value.account, operationKey: value.operationKey, opening: value.opening }));
  projectCardOpeningHistory([...verified.history.accounts, plan.account],
    plan.opening ? [...verified.history.events, plan.opening] : verified.history.events, evidence);
}

type VerifiedCardSlot =
  { phase: 'empty'; verified: VerifiedV6SharedHistory } |
  { phase: 'prepared' | 'committed'; snapshot: CreditCardCreateSnapshot; verified: VerifiedV6SharedHistory };

/** Shared V6 slot, Card lane only. Other create kinds or any Bank lifecycle
 * slot block this lane, rather than being ignored or interpreted as empty.
 * Full schema and committed history are checked in the same transaction. */
export async function readVerifiedCardCreateSlot(session: ReadSession): Promise<VerifiedCardSlot> {
  await verifyCreditCardV6Schema(session);
  requireSharedEvidence(await session.first('SELECT 1 FROM pending_bank_lifecycle LIMIT 1', []) === null);
  const rows = await session.all<CardSlotRow>('SELECT * FROM pending_account_create', []);
  requireSharedEvidence(rows.length <= 1);
  const verified = await loadVerifiedV6SharedHistory(session);
  if (rows.length === 0) return { phase: 'empty', verified };
  const row = rows[0];
  requireSharedEvidence(row.slot_id === 1 && row.journal_version === 3 &&
    row.account_kind === 'credit-card' && row.payload_version === CREDIT_CARD_CREATE_PAYLOAD_VERSION &&
    (row.phase === 'prepared' || row.phase === 'committed'));
  const snapshot = verifyCreditCardCreateEvidence(row.payload_version, row.canonical_payload, row.command_json);
  requireSharedEvidence(row.operation_key === snapshot.command.operationKey &&
    row.result_account_id === (row.phase === 'committed' ? snapshot.command.accountId : null));
  if (row.phase === 'prepared') verifyPreparedCreditCardAdmission(verified, snapshot);
  else assertCommitted(verified, snapshot);
  return { phase: row.phase, snapshot, verified };
}

async function insert(session: WriteSession, sql: string, values: readonly SqliteValue[]): Promise<void> {
  requireSharedEvidence((await session.run(sql, values)).changes === 1);
}

/** Trusted V6 repository step ONLY inside the existing manager's write
 * transaction. The dispatcher must have durably staged a new-admitted
 * canonical command and capture its exact JSON before entering the queue.
 * Resume validates retained v3 structure, not today's new-write caps.
 * This function cannot stage, clear, acknowledge, migrate or open a DB.
 * Never catch its rejection inside the transaction or expose it to UI.
 * The committed marker and all persisted evidence are one atomic operation. */
export async function commitPreparedCreditCardInSession(session: WriteSession,
    expectedJson: string): Promise<CreditCardCommitResult> {
  const expected = decodeCreditCardCreateSnapshot(CREDIT_CARD_CREATE_PAYLOAD_VERSION, expectedJson);
  const slot = await readVerifiedCardCreateSlot(session);
  requireSharedEvidence(slot.phase !== 'empty' && slot.snapshot.json === expected.json &&
    slot.snapshot.canonicalPayload === expected.canonicalPayload);
  const { snapshot } = slot;
  const { plan, command, canonicalPayload, json } = snapshot;
  const { account, metadata, opening } = plan;
  const result = Object.freeze({ status: 'committed' as const, accountId: account.id });
  if (slot.phase === 'committed') return result;
  await insert(session, 'INSERT INTO accounts(id,name,type,currency,status) VALUES (?,?,?,?,?)',
    [account.id, account.name, account.type, account.currency, account.status]);
  await insert(session, 'INSERT INTO credit_card_metadata(account_id,owner_type,currency,credit_limit_minor,available_limit_minor,observed_at,observation_source,billing_day,due_day) VALUES (?,?,?,?,?,?,?,?,?)',
    [account.id, account.type, account.currency, metadata.creditLimit.minorUnits, metadata.availableLimit.amount.minorUnits,
      metadata.availableLimit.observedAt, metadata.availableLimit.source, metadata.billingDay, metadata.dueDay]);
  if (opening) {
    const h = opening.header;
    await insert(session, 'INSERT INTO ledger_events(id,kind,effective_date,recorded_at,operation_key) VALUES (?,?,?,?,?)',
      [h.id, h.kind, h.effectiveDate, h.recordedAt, h.operationKey]);
    for (const entry of opening.entries) {
      await insert(session, 'INSERT INTO ledger_entries(id,event_id,account_id,currency,minor_units) VALUES (?,?,?,?,?)',
        [entry.id, entry.eventId, entry.accountId, entry.money.currency, entry.money.minorUnits]);
    }
  }
  await insert(session, 'INSERT INTO account_create_operations(operation_key,payload_version,canonical_payload,result_account_id) VALUES (?,?,?,?)',
    [command.operationKey, CREDIT_CARD_CREATE_PAYLOAD_VERSION, canonicalPayload, account.id]);
  await insert(session, 'INSERT INTO credit_card_create_evidence(operation_key,command_json) VALUES (?,?)',
    [command.operationKey, json]);
  await insert(session, "UPDATE pending_account_create SET phase='committed',result_account_id=? WHERE slot_id=1 AND journal_version=3 AND account_kind='credit-card' AND phase='prepared' AND result_account_id IS NULL AND operation_key=? AND payload_version=? AND command_json=? AND canonical_payload=?",
    [account.id, command.operationKey, CREDIT_CARD_CREATE_PAYLOAD_VERSION, json, canonicalPayload]);
  // Verify the actual resulting DB, not only our intended insert values.
  // Any discrepancy, including a failed marker transition, must roll back.
  const committed = await readVerifiedCardCreateSlot(session);
  requireSharedEvidence(committed.phase === 'committed' && committed.snapshot.json === snapshot.json);
  return result;
}
