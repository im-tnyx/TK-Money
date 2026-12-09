import { parseNewOpeningAmount } from '../../domain/money/amount-policy';
import { normalizeNewAccountName } from '../../domain/accounts/account-validation';
import { CASH_CREATE_PAYLOAD_VERSION, prepareCashCreate, type CashCreateCommand, type CashCreatePlanInput } from '../../domain/accounts/cash/create-command';
import { projectLedgerBalances } from '../../domain/ledger/balance';
import { planNewAccountOpening } from '../../domain/ledger/opening';
import { postingPrecision } from '../../domain/money/currency';
import type { createSqliteDatabase, ReadSession } from '../sqlite/database';
import { loadBasicHistory } from './basic-history';
import { verifyCashHistory } from './cash-storage-evidence';
import { loadVerifiedV6SharedHistory, loadVerifiedV7SharedHistory, loadVerifiedV8SharedHistory, loadVerifiedV9SharedHistory, loadVerifiedV10SharedHistory } from './shared-storage-evidence';
import { writeCashCreateInSession } from './cash-repository';
import { prepareCashLifecycle, type CashLifecycleCommand } from '../../domain/accounts/cash/lifecycle-command';
import type { CashLifecycleResult } from '../../features/accounts/application/cash-repository';
import { writeCashLifecycleInSession } from './cash-lifecycle';

type Database = ReturnType<typeof createSqliteDatabase>;
export type CashJournalState = Readonly<{ status: 'empty' }> |
  Readonly<{ status: 'prepared'; command: CashCreateCommand }> |
  Readonly<{ status: 'committed'; command: CashCreateCommand; accountId: string }>;
type Snapshot = Readonly<{ command: CashCreateCommand; plan: CashCreatePlanInput; json: string }>;
type JournalRow = { slot_id: number; journal_version: number; account_kind?: string; operation_key: string; command_json: string;
  payload_version: number; canonical_payload: string; phase: string; result_account_id: string | null };

function requireJournal(condition: unknown): asserts condition {
  if (!condition) throw new Error('Cash journal inconsistent');
}
function capture(input: CashCreateCommand): Snapshot {
  const plan = prepareCashCreate(input);
  const opening = plan.opening && Object.freeze({ eventId: plan.opening.eventId, entryId: plan.opening.entryId,
    operationKey: plan.opening.operationKey, recordedAt: plan.opening.recordedAt });
  requireJournal(!opening || opening.operationKey !== plan.operationKey);
  const precision = postingPrecision(plan.amount.currency);
  const digits = String(plan.amount.minorUnits).padStart(precision + 1, '0');
  const openingAmount = precision === 0 ? digits : digits.slice(0, -precision) + '.' + digits.slice(-precision);
  const command = Object.freeze({ kind: 'cash' as const, name: plan.account.name, currency: plan.account.currency,
    openingAmount, effectiveDate: plan.effectiveDate, operationKey: plan.operationKey,
    accountId: plan.account.id, opening });
  return Object.freeze({ command, plan, json: JSON.stringify(command) });
}
async function requireSchema(session: ReadSession, version: 2 | 3): Promise<void> {
  requireJournal((await session.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version === version);
  requireJournal(await session.first('PRAGMA foreign_key_check', []) === null);
}

/** Check all supplied history and operation/identity evidence, never just the journal phase. */
async function verifyEvidence(session: ReadSession, snapshot: Snapshot, phase: 'prepared' | 'committed', version?: 6 | 7 | 8 | 9 | 10): Promise<void> {
  const { plan, command } = snapshot;
  const history = version === 10 ? (await loadVerifiedV10SharedHistory(session)).history : version === 9 ? (await loadVerifiedV9SharedHistory(session)).history : version === 8 ? (await loadVerifiedV8SharedHistory(session)).history : version === 7 ? (await loadVerifiedV7SharedHistory(session)).history :
    version === 6 ? (await loadVerifiedV6SharedHistory(session)).history : await loadBasicHistory(session);
  if (version === undefined) projectLedgerBalances(history.accounts, history.events);
  const receipts = await session.all<{ operation_key: string; payload_version: number; canonical_payload: string; result_account_id: string }>(
    'SELECT operation_key,payload_version,canonical_payload,result_account_id FROM account_create_operations WHERE operation_key=? OR result_account_id=? OR operation_key=?',
    [command.operationKey, command.accountId, command.opening?.operationKey ?? command.operationKey]);
  const account = history.accounts.find(a => a.id === command.accountId);
  const events = history.events.filter(e => e.header.operationKey === command.operationKey ||
    e.header.id === command.opening?.eventId || e.header.operationKey === command.opening?.operationKey ||
    e.entries.some(entry => entry.accountId === command.accountId || entry.id === command.opening?.entryId));
  if (phase === 'prepared') {
    requireJournal(receipts.length === 0 && !account && events.length === 0);
    return;
  }
  requireJournal(receipts.length === 1 && receipts[0].operation_key === command.operationKey &&
    receipts[0].payload_version === CASH_CREATE_PAYLOAD_VERSION && receipts[0].canonical_payload === plan.canonicalPayload &&
    receipts[0].result_account_id === command.accountId);
  // No lifecycle/transaction writes are admitted in this candidate before acknowledgment.
  requireJournal(account?.type === 'cash' && account.currency === command.currency && account.name === command.name && account.status === 'active');
  if (!command.opening) { requireJournal(events.length === 0); return; }
  requireJournal(events.length === 1);
  const event = events[0]; const opening = command.opening;
  requireJournal(event.header.kind === 'opening' && event.header.id === opening.eventId &&
    event.header.operationKey === opening.operationKey && event.header.effectiveDate === command.effectiveDate &&
    event.header.recordedAt === opening.recordedAt && event.entries.length === 1);
  const entry = event.entries[0];
  requireJournal(entry.id === opening.entryId && entry.accountId === command.accountId && entry.money.currency === command.currency &&
    entry.money.minorUnits === plan.amount.minorUnits);
}
async function readCashSlot(session: ReadSession, version: 2 | 3): Promise<Readonly<{ state: CashJournalState; snapshot?: Snapshot }>> {
  await requireSchema(session, version);
  if (version === 3) {
    // Cash-only compatibility until the Bank dispatcher and writer are implemented.
    await verifyCashHistory(session);
    for (const table of ['bank_payment_modes', 'bank_create_evidence']) {
      requireJournal(await session.first('SELECT 1 FROM ' + table + ' LIMIT 1', []) === null);
    }
  }
  const rows = await session.all<JournalRow>(version === 2 ? 'SELECT * FROM pending_cash_create' : 'SELECT * FROM pending_account_create', []);
  if (rows.length === 0) {
    const history = await loadBasicHistory(session);
    projectLedgerBalances(history.accounts, history.events);
    return { state: Object.freeze({ status: 'empty' }) };
  }
  requireJournal(rows.length === 1);
  const row = rows[0];
  requireJournal(row.slot_id === 1 && row.journal_version === (version === 2 ? 1 : 2) &&
    (version === 2 || row.account_kind === 'cash') && row.payload_version === CASH_CREATE_PAYLOAD_VERSION &&
    typeof row.command_json === 'string' && (row.phase === 'prepared' || row.phase === 'committed'));
  const snapshot = capture(JSON.parse(row.command_json));
  requireJournal(row.command_json === snapshot.json && row.operation_key === snapshot.command.operationKey &&
    row.canonical_payload === snapshot.plan.canonicalPayload && row.result_account_id === (row.phase === 'committed' ? snapshot.command.accountId : null));
  await verifyEvidence(session, snapshot, row.phase);
  return { snapshot, state: row.phase === 'prepared' ? Object.freeze({ status: 'prepared', command: snapshot.command }) :
    Object.freeze({ status: 'committed', command: snapshot.command, accountId: snapshot.command.accountId }) };
}
/** Trusted migration preflight reuses the exact V2 slot/evidence reader without posting. */
export async function inspectCashJournalInSession(session: ReadSession): Promise<CashJournalState> {
  return (await readCashSlot(session, 2)).state;
}
/** Isolated V3 preflight/inspection; refuses Bank and unsupported groups. */
export async function inspectSharedCashJournalInSession(session: ReadSession): Promise<CashJournalState> {
  return (await readCashSlot(session, 3)).state;
}
function requireExpected(slot: Awaited<ReturnType<typeof readCashSlot>>, expected: Snapshot): void {
  requireJournal(slot.snapshot?.json === expected.json);
}

/** Opt-in v2 candidate. All commands require an explicit caller action; inspect never posts.
 * Synthetic owner only. No production key/date generation or storage activation here.
 */
export function createCashJournal(database: Database) {
  return createCashJournalForVersion(database, 2);
}

/** Isolated V3 compatibility. Supply one guarded synthetic database manager;
 * never construct a competing writer or wire this to the live native owner yet. */
export function createSharedCashJournal(database: Database) {
  return createCashJournalForVersion(database, 3);
}

function createCashJournalForVersion(database: Database, version: 2 | 3) {
  const readSlot = (session: ReadSession) => readCashSlot(session, version);
  const statements = version === 2 ? {
    stage: "INSERT INTO pending_cash_create VALUES (1,1,?,?,?,?,'prepared',NULL)",
    commit: "UPDATE pending_cash_create SET phase='committed',result_account_id=? WHERE slot_id=1 AND phase='prepared' AND operation_key=? AND command_json=?",
    cancel: "DELETE FROM pending_cash_create WHERE slot_id=1 AND phase='prepared' AND operation_key=? AND command_json=?",
    acknowledge: "DELETE FROM pending_cash_create WHERE slot_id=1 AND phase='committed' AND operation_key=? AND command_json=?",
  } : {
    stage: "INSERT INTO pending_account_create VALUES (1,2,'cash',?,?,?,?,'prepared',NULL)",
    commit: "UPDATE pending_account_create SET phase='committed',result_account_id=? WHERE slot_id=1 AND account_kind='cash' AND phase='prepared' AND operation_key=? AND command_json=?",
    cancel: "DELETE FROM pending_account_create WHERE slot_id=1 AND account_kind='cash' AND phase='prepared' AND operation_key=? AND command_json=?",
    acknowledge: "DELETE FROM pending_account_create WHERE slot_id=1 AND account_kind='cash' AND phase='committed' AND operation_key=? AND command_json=?",
  };
  return Object.freeze({
    inspect: () => database.write(async session => (await readSlot(session)).state),
    /** No metadata writes while any create is unresolved. Check the actual
     * durable slot (including schema, foreign keys and history) in the SAME
     * BEGIN IMMEDIATE transaction as the lifecycle update. */
    async manage(input: CashLifecycleCommand): Promise<CashLifecycleResult> {
      const command = prepareCashLifecycle(input);
      return database.write(async session => {
        requireJournal((await readSlot(session)).state.status === 'empty');
        return writeCashLifecycleInSession(session, command);
      });
    },
    async stage(input: CashCreateCommand): Promise<CashJournalState> {
      const rawName = input.name;
      const rawOpeningAmount = input.openingAmount;
      const expected = capture(input);
      return database.write(async session => {
        const slot = await readSlot(session);
        if (slot.state.status !== 'empty') { requireExpected(slot, expected); return slot.state; }
        // New admission only; never re-admit exact existing slots as new work.
        normalizeNewAccountName(rawName);
        const amount = parseNewOpeningAmount('cash', expected.plan.amount.currency, rawOpeningAmount);
        requireJournal(amount.minorUnits === expected.plan.amount.minorUnits);
        await verifyEvidence(session, expected, 'prepared');
        const history = await loadBasicHistory(session);
        const { id, name, type, currency } = expected.plan.account;
        planNewAccountOpening({ id, name, type, currency }, expected.plan.amount, expected.plan.opening, history.accounts, history.events);
        requireJournal((await session.run(statements.stage,
          [expected.command.operationKey, expected.json, CASH_CREATE_PAYLOAD_VERSION, expected.plan.canonicalPayload])).changes === 1);
        return Object.freeze({ status: 'prepared', command: expected.command });
      });
    },
    async commit(input: CashCreateCommand): Promise<CashJournalState> {
      const expected = capture(input);
      return database.write(async session => {
        const slot = await readSlot(session); requireExpected(slot, expected);
        if (slot.state.status === 'committed') return slot.state;
        requireJournal(slot.state.status === 'prepared');
        const result = await writeCashCreateInSession(session, expected.plan, { kind: 'verified-journal' });
        requireJournal(result.status === 'created' && result.accountId === expected.command.accountId);
        requireJournal((await session.run(statements.commit,
          [result.accountId, expected.command.operationKey, expected.json])).changes === 1);
        return (await readSlot(session)).state;
      });
    },
    async cancel(input: CashCreateCommand): Promise<void> {
      const expected = capture(input);
      await database.write(async session => {
        const slot = await readSlot(session); requireExpected(slot, expected); requireJournal(slot.state.status === 'prepared');
        requireJournal((await session.run(statements.cancel,
          [expected.command.operationKey, expected.json])).changes === 1);
      });
    },
    /** Caller must explicitly acknowledge after committed list refresh; never delete the receipt. */
    async acknowledge(input: CashCreateCommand): Promise<void> {
      const expected = capture(input);
      await database.write(async session => {
        const slot = await readSlot(session); requireExpected(slot, expected); requireJournal(slot.state.status === 'committed');
        requireJournal((await session.run(statements.acknowledge,
          [expected.command.operationKey, expected.json])).changes === 1);
      });
    },
  });
}

/** Trusted shared dispatcher helpers; legacy and Cash-only public adapters stay fixed. */
export { capture as captureCashCreateSnapshot, verifyEvidence as verifyCashJournalEvidence };
