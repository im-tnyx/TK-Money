import { projectCreditCardDebt } from '../../domain/accounts/credit-card/create-command';
import { captureCreditCardCreateSnapshot, captureNewCreditCardCreate, CREDIT_CARD_CREATE_PAYLOAD_VERSION,
  type CreditCardCreateSnapshot } from '../../domain/accounts/credit-card/create-codec';
import { BANK_CREATE_PAYLOAD_VERSION } from '../../domain/accounts/bank/create-codec';
import { prepareCashLifecycle, type CashLifecycleCommand } from '../../domain/accounts/cash/lifecycle-command';
import type { SharedV6AccountRepository, SharedV6CreateCommand, SharedV6JournalState, SharedV6StageResult } from '../../features/accounts/application/shared-v6-account-repository';
export type { SharedV6CreateCommand, SharedV6JournalState, SharedV6StageResult } from '../../features/accounts/application/shared-v6-account-repository';
import type { BankLifecycleJournalState } from '../../features/accounts/application/bank-lifecycle-journal';
import { createSqliteDatabase, SqliteFoundationError, type ReadSession, type SqliteDriver } from '../sqlite/database';
import { CREDIT_CARD_MIGRATIONS } from '../sqlite/credit-card-migrations';
import { verifyCreditCardV6Schema } from '../sqlite/account-upgrade';
import { captureBasicSharedCreateSnapshot, isNewBasicSharedCreateAdmission, verifyBasicSharedPending } from './shared-account-journal';
import { readVerifiedCardCreateSlot, verifyPreparedCreditCardAdmission, commitPreparedCreditCardInSession } from './credit-card-repository';
import { createV6BankLifecycleJournal, inspectBankLifecycleInSession } from './bank-lifecycle-journal';
import { writeCashCreateInSession } from './cash-repository';
import { writeBankCreateInSession } from './bank-repository';
import { writeCashLifecycleInSession } from './cash-lifecycle';
import { loadVerifiedV6SharedHistory, requireSharedEvidence, type VerifiedV6SharedHistory } from './shared-storage-evidence';

type Snapshot = ReturnType<typeof captureBasicSharedCreateSnapshot> |
  (CreditCardCreateSnapshot & Readonly<{ kind: 'credit-card'; payloadVersion: 3 }>);
type Row = { slot_id: number; journal_version: number; account_kind: string; operation_key: string;
  command_json: string; payload_version: number; canonical_payload: string; phase: string; result_account_id: string | null };
type Slot = Readonly<{ state: SharedV6JournalState; snapshot?: Snapshot; verified: VerifiedV6SharedHistory;
  bankLifecycle: BankLifecycleJournalState }>;
type Database = ReturnType<typeof createSqliteDatabase>;

function capture(input: SharedV6CreateCommand): Snapshot {
  if (input?.kind === 'credit-card') return Object.freeze({ ...captureCreditCardCreateSnapshot(input),
    kind: 'credit-card' as const, payloadVersion: CREDIT_CARD_CREATE_PAYLOAD_VERSION });
  return captureBasicSharedCreateSnapshot(input);
}
function admitted(input: SharedV6CreateCommand, expected: Snapshot): boolean {
  try {
    if (expected.kind === 'credit-card') return captureNewCreditCardCreate(input).json === expected.json;
    return input.kind !== 'credit-card' && isNewBasicSharedCreateAdmission(input, expected);
  } catch { return false; }
}
function journalVersion(snapshot: Snapshot): number { return snapshot.kind === 'credit-card' ? 3 : 2; }
function state(snapshot: Snapshot, phase: 'prepared' | 'committed'): SharedV6JournalState {
  return phase === 'prepared' ? Object.freeze({ status: 'prepared', command: snapshot.command }) :
    Object.freeze({ status: 'committed', command: snapshot.command, accountId: snapshot.command.accountId });
}
async function readSlot(session: ReadSession): Promise<Slot> {
  await verifyCreditCardV6Schema(session);
  const verified = await loadVerifiedV6SharedHistory(session);
  // This helper verifies the retained lifecycle command and receipt against
  // the ACTUAL V6 history; it rejects coexistence with any create slot.
  const bankLifecycle = await inspectBankLifecycleInSession(session, verified);
  const rows = await session.all<Row>('SELECT * FROM pending_account_create', []);
  if (rows.length === 0) return { state: Object.freeze({ status: 'empty' }), verified, bankLifecycle };
  requireSharedEvidence(rows.length === 1 && bankLifecycle.status === 'empty');
  const row = rows[0];
  requireSharedEvidence(row.slot_id === 1 && (row.phase === 'prepared' || row.phase === 'committed'));
  if (row.account_kind === 'credit-card') {
    const card = await readVerifiedCardCreateSlot(session);
    requireSharedEvidence(card.phase !== 'empty');
    const snapshot = capture(card.snapshot.command);
    requireSharedEvidence(snapshot.json === card.snapshot.json && snapshot.canonicalPayload === card.snapshot.canonicalPayload);
    return { state: state(snapshot, card.phase), snapshot, verified: card.verified, bankLifecycle };
  }
  requireSharedEvidence(row.account_kind === 'cash' || row.account_kind === 'bank');
  const snapshot = captureBasicSharedCreateSnapshot(JSON.parse(row.command_json));
  requireSharedEvidence(row.journal_version === 2 && row.account_kind === snapshot.kind &&
    row.payload_version === snapshot.payloadVersion && row.command_json === snapshot.json &&
    row.canonical_payload === snapshot.canonicalPayload && row.operation_key === snapshot.command.operationKey &&
    row.result_account_id === (row.phase === 'committed' ? snapshot.command.accountId : null));
  await verifyBasicSharedPending(session, snapshot, row.phase, verified, 6);
  return { state: state(snapshot, row.phase), snapshot, verified, bankLifecycle };
}
/** Read-only preflight for migration; verifies both actual V6 lanes. */
export async function inspectSharedV6AccountJournalInSession(session: ReadSession) {
  const slot = await readSlot(session);
  return Object.freeze({ create: slot.state, bankLifecycle: slot.bankLifecycle });
}
function noLifecycle(slot: Slot): void { requireSharedEvidence(slot.bankLifecycle.status === 'empty'); }
function exact(slot: Slot, expected: Snapshot): void {
  noLifecycle(slot);
  requireSharedEvidence(slot.snapshot?.kind === expected.kind && slot.snapshot.json === expected.json &&
    slot.snapshot.canonicalPayload === expected.canonicalPayload);
}

/** Unified isolated V6 create dispatcher. One manager and existing singleton
 * create/lifecycle slots. Old public V3–V5 repository contracts are untouched.
 * No automatic recovery, UI binding or migration from an older version. */
export function createSharedV6AccountJournal(database: Database): SharedV6AccountRepository {
  const bankLifecycle = createV6BankLifecycleJournal(database);
  async function clear(input: SharedV6CreateCommand, phase: 'prepared' | 'committed'): Promise<void> {
    const expected = capture(input);
    await database.write(async session => {
      const slot = await readSlot(session); exact(slot, expected);
      requireSharedEvidence(slot.state.status === phase);
      requireSharedEvidence((await session.run(
        "DELETE FROM pending_account_create WHERE slot_id=1 AND journal_version=? AND account_kind=? AND phase=? AND operation_key=? AND payload_version=? AND command_json=? AND canonical_payload=? AND result_account_id IS ?",
        [journalVersion(expected), expected.kind, phase, expected.command.operationKey, expected.payloadVersion, expected.json,
          expected.canonicalPayload, phase === 'committed' ? expected.command.accountId : null])).changes === 1);
      requireSharedEvidence((await readSlot(session)).state.status === 'empty');
    });
  }
  async function commit(input: SharedV6CreateCommand): Promise<SharedV6JournalState> {
    const expected = capture(input);
    return database.write(async session => {
      const slot = await readSlot(session); exact(slot, expected);
      if (slot.state.status === 'committed') return slot.state;
      requireSharedEvidence(slot.state.status === 'prepared');
      let accountId: string;
      if (expected.kind === 'credit-card') {
        accountId = (await commitPreparedCreditCardInSession(session, expected.json)).accountId;
      } else {
        if (expected.kind === 'cash') {
          const result = await writeCashCreateInSession(session, expected.plan, { kind: 'verified-v6-journal' });
          requireSharedEvidence(result.status === 'created'); accountId = result.accountId;
        } else accountId = await writeBankCreateInSession(session, expected, 6);
        requireSharedEvidence((await session.run(
          "UPDATE pending_account_create SET phase='committed',result_account_id=? WHERE slot_id=1 AND journal_version=2 AND account_kind=? AND phase='prepared' AND result_account_id IS NULL AND operation_key=? AND payload_version=? AND command_json=? AND canonical_payload=?",
          [accountId, expected.kind, expected.command.operationKey, expected.payloadVersion, expected.json, expected.canonicalPayload])).changes === 1);
      }
      requireSharedEvidence(accountId === expected.command.accountId);
      const checked = await readSlot(session); exact(checked, expected);
      requireSharedEvidence(checked.state.status === 'committed');
      return checked.state;
    });
  }
  return Object.freeze({
    inspect: () => database.write(async session => {
      const slot = await readSlot(session);
      return Object.freeze({ create: slot.state, bankLifecycle: slot.bankLifecycle });
    }),
    async stage(input: SharedV6CreateCommand): Promise<SharedV6StageResult> {
      const expected = capture(input);
      const isAdmitted = admitted(input, expected);
      return database.write(async session => {
        const slot = await readSlot(session); noLifecycle(slot);
        if (slot.state.status !== 'empty') { exact(slot, expected); return slot.state; }
        const prior = slot.verified.receipts.find(row => row.operation_key === expected.command.operationKey);
        if (prior) {
          // Cash v1 acknowledged replay remains unsupported; Bank v2 matches
          // its historical semantic payload and returns the retained identity.
          // Card v3 requires the entire original canonical command.
          if (expected.kind === 'credit-card') {
            const original = slot.verified.cardSnapshots.get(prior.result_account_id);
            requireSharedEvidence(prior.payload_version === expected.payloadVersion && original &&
              original.json === expected.json && original.canonicalPayload === expected.canonicalPayload &&
              prior.canonical_payload === expected.canonicalPayload);
          } else requireSharedEvidence(expected.kind === 'bank' && prior.payload_version === BANK_CREATE_PAYLOAD_VERSION &&
            prior.canonical_payload === expected.canonicalPayload && slot.verified.bankSnapshots.has(prior.result_account_id));
          return Object.freeze({ status: 'replayed' as const, accountId: prior.result_account_id });
        }
        requireSharedEvidence(isAdmitted);
        if (expected.kind === 'credit-card') verifyPreparedCreditCardAdmission(slot.verified, expected);
        else await verifyBasicSharedPending(session, expected, 'prepared', slot.verified, 6);
        requireSharedEvidence((await session.run("INSERT INTO pending_account_create VALUES (1,?,?,?,?,?,?,'prepared',NULL)",
          [journalVersion(expected), expected.kind, expected.command.operationKey, expected.json,
            expected.payloadVersion, expected.canonicalPayload])).changes === 1);
        const prepared = await readSlot(session); exact(prepared, expected);
        requireSharedEvidence(prepared.state.status === 'prepared');
        return prepared.state;
      });
    },
    commit, resume: commit,
    cancel: (input: SharedV6CreateCommand) => clear(input, 'prepared'),
    acknowledge: (input: SharedV6CreateCommand) => clear(input, 'committed'),
    bankLifecycle,
    async manageCash(input: CashLifecycleCommand) {
      const command = prepareCashLifecycle(input);
      return database.write(async session => {
        const slot = await readSlot(session); noLifecycle(slot);
        requireSharedEvidence(slot.state.status === 'empty');
        const result = await writeCashLifecycleInSession(session, command, 6);
        await readSlot(session);
        return result;
      });
    },
    list: () => database.write(async session => {
      const { verified } = await readSlot(session);
      const balances = new Map(verified.projection.accounts.map(row => [row.accountId, row.balance]));
      return Object.freeze(verified.history.accounts.map(account => {
        const balance = balances.get(account.id); requireSharedEvidence(balance);
        const bank = verified.lifecycleSnapshots.get(account.id);
        const card = verified.cardSnapshots.get(account.id);
        return Object.freeze({ account, balance,
          paymentModes: bank?.paymentModes ?? verified.bankSnapshots.get(account.id)?.command.paymentModes ?? Object.freeze([]),
          ...(bank ? { bankRevision: bank.revision } : {}),
          ...(card ? { cardMetadata: card.plan.metadata, cardDebt: projectCreditCardDebt(balance) } : {}) });
      }));
    }),
  });
}

/** Exact V6 synthetic owner; only a separate guarded migration may prepare
 * the file. Initialization inspects both slots without writing any intent. */
export function createIsolatedSharedV6AccountOwner(open: () => Promise<SqliteDriver>) {
  const database = createSqliteDatabase(open, CREDIT_CARD_MIGRATIONS, {
    async beforeMigrations(_session, version) {
      if (version !== 6) throw new SqliteFoundationError('unsupported-schema');
    },
    async afterMigrations(session, version) {
      if (version !== 6) throw new SqliteFoundationError('unsupported-schema');
      await readSlot(session);
    },
  });
  return Object.freeze({ ...createSharedV6AccountJournal(database), initialize: database.initialize, close: database.close });
}
