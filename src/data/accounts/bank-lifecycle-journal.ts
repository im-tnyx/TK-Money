import { applyBankLifecycleV1, type BankLifecycleCommand } from '../../domain/accounts/bank/lifecycle-command';
import { BANK_LIFECYCLE_PAYLOAD_VERSION, captureBankLifecycleSnapshot, captureNewBankLifecycle, decodeBankLifecycleSnapshot,
  type BankLifecycleCommandSnapshot } from '../../domain/accounts/bank/lifecycle-codec';
import type { BankLifecycleBlockedReason, BankLifecycleJournal, BankLifecycleJournalState,
  BankLifecycleStageResult } from '../../features/accounts/application/bank-lifecycle-journal';
import type { createSqliteDatabase, ReadSession, WriteSession, SqliteValue } from '../sqlite/database';
import { executeBankLifecycleInSession } from './bank-lifecycle-repository';
import { verifyCreditCardV6Schema, verifyOutstandingCardV7Schema, verifyWalletV8Schema, verifyLoanV9Schema, verifyInvestmentV10Schema } from '../sqlite/account-upgrade';
import { loadVerifiedV5SharedHistory, loadVerifiedV6SharedHistory, loadVerifiedV7SharedHistory, loadVerifiedV8SharedHistory, loadVerifiedV9SharedHistory, loadVerifiedV10SharedHistory, requireSharedEvidence, type VerifiedSharedHistory } from './shared-storage-evidence';

type Database = ReturnType<typeof createSqliteDatabase>;
type Row = { slot_id: number; journal_version: number; payload_version: number; operation_key: string; account_id: string;
  owner_type: string; command_json: string; phase: string; result_operation_key: string | null };
type Slot = Readonly<{ state: BankLifecycleJournalState; captured?: BankLifecycleCommandSnapshot }>;

function admission(verified: VerifiedSharedHistory, command: BankLifecycleCommand): 'ready' | BankLifecycleBlockedReason {
  if (verified.reservedKeys.has(command.operationKey)) return 'key-conflict';
  const before = verified.lifecycleSnapshots.get(command.accountId);
  if (!before) return 'not-found';
  const plan = applyBankLifecycleV1(before, command);
  if (plan.status !== 'updated' && plan.status !== 'unchanged') return plan.status;
  if (command.kind === 'bank.mode.add' && verified.modeOwners.has(command.mode.id)) return 'duplicate-mode';
  return 'ready';
}

async function noCreate(session: ReadSession): Promise<void> {
  requireSharedEvidence(await session.first('SELECT 1 FROM pending_account_create LIMIT 1', []) === null);
}

async function readSlot(session: ReadSession, verified: VerifiedSharedHistory): Promise<Slot> {
  const rows = await session.all<Row>('SELECT * FROM pending_bank_lifecycle', []);
  if (rows.length === 0) return { state: Object.freeze({ status: 'empty' }) };
  requireSharedEvidence(rows.length === 1);
  await noCreate(session);
  const row = rows[0];
  const captured = decodeBankLifecycleSnapshot(row.payload_version, row.command_json);
  const command = captured.command;
  requireSharedEvidence(row.slot_id === 1 && row.journal_version === 1 && row.owner_type === 'bank' &&
    row.account_id === command.accountId && row.operation_key === command.operationKey);
  if (row.phase === 'prepared') {
    requireSharedEvidence(row.result_operation_key === null && admission(verified, command) === 'ready');
    return { captured, state: Object.freeze({ status: 'prepared', command }) };
  }
  requireSharedEvidence(row.phase === 'committed' && row.result_operation_key === command.operationKey);
  const receipt = verified.lifecycleReceipts.get(command.operationKey);
  const latest = verified.lifecycleSnapshots.get(command.accountId);
  const count = [...verified.lifecycleReceipts.values()].filter(item => item.captured.command.accountId === command.accountId).length;
  requireSharedEvidence(receipt && receipt.captured.json === captured.json && receipt.sequence === count &&
    latest === receipt.snapshot);
  return { captured, state: Object.freeze({ status: 'committed', command, snapshot: receipt.snapshot, outcome: receipt.outcome }) };
}

/** Trusted shared V5 dispatcher helper. An occupied lifecycle slot and a create
 * slot can never coexist; neither is automatically resolved on inspection. */
export async function inspectBankLifecycleInSession(session: ReadSession, verified?: VerifiedSharedHistory): Promise<BankLifecycleJournalState> {
  return (await readSlot(session, verified ?? await loadVerifiedV5SharedHistory(session))).state;
}

function expected(slot: Slot, captured: BankLifecycleCommandSnapshot): void {
  requireSharedEvidence(slot.captured?.json === captured.json);
}
async function one(session: WriteSession, sql: string, params: readonly SqliteValue[]): Promise<void> {
  requireSharedEvidence((await session.run(sql, params)).changes === 1);
}

/** Isolated V5 journal; every admitted change and its committed marker share
 * the same transaction. Prepare persists confirmed intent, not metadata. */
export function createBankLifecycleJournal(database: Database): BankLifecycleJournal {
  return createVersionedBankLifecycleJournal(database, loadVerifiedV5SharedHistory);
}

/** Same immutable V1 lifecycle receipts on the actual exact V6 schema.
 * The unified dispatcher injects the same exclusive manager as create. */
export function createV6BankLifecycleJournal(database: Database): BankLifecycleJournal {
  return createVersionedBankLifecycleJournal(database, async session => {
    await verifyCreditCardV6Schema(session);
    return loadVerifiedV6SharedHistory(session);
  });
}

/** Same Bank lifecycle machine, exact V7 schema and complete mixed history. */
export function createV7BankLifecycleJournal(database: Database): BankLifecycleJournal {
  return createVersionedBankLifecycleJournal(database, async session => {
    await verifyOutstandingCardV7Schema(session);
    return loadVerifiedV7SharedHistory(session);
  });
}

export function createV8BankLifecycleJournal(database: Database): BankLifecycleJournal {
  return createVersionedBankLifecycleJournal(database, async session => {
    await verifyWalletV8Schema(session);
    return loadVerifiedV8SharedHistory(session);
  });
}

export function createV9BankLifecycleJournal(database: Database): BankLifecycleJournal {
  return createVersionedBankLifecycleJournal(database, async session => {
    await verifyLoanV9Schema(session);
    return loadVerifiedV9SharedHistory(session);
  });
}

/** V10 uses the same Bank receipt model and the full six-group history. */
export function createV10BankLifecycleJournal(database: Database): BankLifecycleJournal {
  return createVersionedBankLifecycleJournal(database, async session => {
    await verifyInvestmentV10Schema(session);
    return loadVerifiedV10SharedHistory(session);
  });
}

function createVersionedBankLifecycleJournal(database: Database,
    load: (session: ReadSession) => Promise<VerifiedSharedHistory>): BankLifecycleJournal {
  async function clear(input: BankLifecycleCommand, phase: 'prepared' | 'committed'): Promise<void> {
    const captured = captureBankLifecycleSnapshot(input);
    await database.write(async session => {
      await noCreate(session);
      const slot = await readSlot(session, await load(session));
      expected(slot, captured);
      requireSharedEvidence(slot.state.status === phase);
      await one(session, 'DELETE FROM pending_bank_lifecycle WHERE slot_id=1 AND phase=? AND operation_key=? AND command_json=?',
        [phase, captured.command.operationKey, captured.json]);
    });
  }
  return Object.freeze({
    inspect: () => database.write(async session => inspectBankLifecycleInSession(session, await load(session))),
    async stage(input: BankLifecycleCommand): Promise<BankLifecycleStageResult> {
      const captured = captureBankLifecycleSnapshot(input);
      let admitted = false;
      try { admitted = captureNewBankLifecycle(input).json === captured.json; } catch { /* retained replay only */ }
      const command = captured.command;
      return database.write(async session => {
        await noCreate(session);
        const verified = await load(session);
        const slot = await readSlot(session, verified);
        if (slot.state.status !== 'empty') { expected(slot, captured); return slot.state; }
        const receipt = verified.lifecycleReceipts.get(command.operationKey);
        if (receipt?.captured.json === captured.json) return Object.freeze({ status: 'replayed' });
        const reason = admitted ? admission(verified, command) : 'invalid-command';
        if (reason !== 'ready') return Object.freeze({ status: 'blocked', reason });
        await one(session, "INSERT INTO pending_bank_lifecycle VALUES (1,1,?,?,?,'bank',?,'prepared',NULL)",
          [BANK_LIFECYCLE_PAYLOAD_VERSION, command.operationKey, command.accountId, captured.json]);
        return (await readSlot(session, verified)).state;
      });
    },
    async commit(input: BankLifecycleCommand): Promise<BankLifecycleJournalState> {
      const captured = captureBankLifecycleSnapshot(input);
      return database.write(async session => {
        await noCreate(session);
        const verified = await load(session);
        const slot = await readSlot(session, verified);
        expected(slot, captured);
        if (slot.state.status === 'committed') return slot.state;
        requireSharedEvidence(slot.state.status === 'prepared');
        const result = await executeBankLifecycleInSession(session, verified, captured, true, load);
        requireSharedEvidence(result.status === 'committed' && !result.replayed);
        await one(session, "UPDATE pending_bank_lifecycle SET phase='committed',result_operation_key=? WHERE slot_id=1 AND phase='prepared' AND operation_key=? AND command_json=?",
          [captured.command.operationKey, captured.command.operationKey, captured.json]);
        const checked = await readSlot(session, await load(session));
        requireSharedEvidence(checked.state.status === 'committed');
        return checked.state;
      });
    },
    cancel: input => clear(input, 'prepared'),
    acknowledge: input => clear(input, 'committed'),
  });
}
