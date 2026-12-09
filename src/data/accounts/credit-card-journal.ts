import type { CreditCardCreateCommand } from '../../domain/accounts/credit-card/create-command';
import { captureCreditCardCreateSnapshot, captureNewCreditCardCreate, CREDIT_CARD_CREATE_PAYLOAD_VERSION,
  type CreditCardCreateSnapshot } from '../../domain/accounts/credit-card/create-codec';
import { projectCreditCardDebt } from '../../domain/accounts/credit-card/create-command';
import { createSqliteDatabase, SqliteFoundationError, type SqliteDriver, type ReadSession } from '../sqlite/database';
import { CREDIT_CARD_MIGRATIONS } from '../sqlite/credit-card-migrations';
import { commitPreparedCreditCardInSession, readVerifiedCardCreateSlot, verifyPreparedCreditCardAdmission } from './credit-card-repository';
import { requireSharedEvidence } from './shared-storage-evidence';

type Database = ReturnType<typeof createSqliteDatabase>;
type Slot = Awaited<ReturnType<typeof readVerifiedCardCreateSlot>>;
export type CreditCardJournalState = Readonly<{ status: 'empty' }> |
  Readonly<{ status: 'prepared'; command: CreditCardCreateCommand }> |
  Readonly<{ status: 'committed'; command: CreditCardCreateCommand; accountId: string }>;
export type CreditCardStageResult = CreditCardJournalState | Readonly<{ status: 'replayed'; accountId: string }>;

function state(slot: Slot): CreditCardJournalState {
  if (slot.phase === 'empty') return Object.freeze({ status: 'empty' });
  const { command } = slot.snapshot;
  return slot.phase === 'prepared' ? Object.freeze({ status: 'prepared', command }) :
    Object.freeze({ status: 'committed', command, accountId: command.accountId });
}

function requireExpected(slot: Slot, expected: CreditCardCreateSnapshot): asserts slot is Exclude<Slot, { phase: 'empty' }> {
  requireSharedEvidence(slot.phase !== 'empty' && slot.snapshot.json === expected.json &&
    slot.snapshot.canonicalPayload === expected.canonicalPayload);
}

/** Card lane of the existing shared V6 journal. No separate slot or database.
 * This adapter is not yet a unified Cash/Bank/Card dispatcher. Only the
 * exclusive fixture owner may inject this database; never compose parallel
 * owners of the same file. Old lanes fail closed until V6 integration. */
export function createV6CreditCardJournal(database: Database) {
  async function clear(input: CreditCardCreateCommand, phase: 'prepared' | 'committed'): Promise<void> {
    const expected = captureCreditCardCreateSnapshot(input);
    await database.write(async session => {
      const slot = await readVerifiedCardCreateSlot(session);
      requireExpected(slot, expected);
      requireSharedEvidence(slot.phase === phase);
      // The committed path has already reconstructed and matched the saved
      // account/receipt/ledger in this transaction; the future runtime must
      // also verify its displayed result before explicitly acknowledging.
      requireSharedEvidence((await session.run(
        "DELETE FROM pending_account_create WHERE slot_id=1 AND journal_version=3 AND account_kind='credit-card' AND phase=? AND operation_key=? AND payload_version=? AND command_json=? AND canonical_payload=? AND result_account_id IS ?",
        [phase, expected.command.operationKey, CREDIT_CARD_CREATE_PAYLOAD_VERSION, expected.json,
          expected.canonicalPayload, phase === 'committed' ? expected.command.accountId : null])).changes === 1);
      requireSharedEvidence((await readVerifiedCardCreateSlot(session)).phase === 'empty');
    });
  }
  async function commit(input: CreditCardCreateCommand): Promise<CreditCardJournalState> {
    const expected = captureCreditCardCreateSnapshot(input);
    return database.write(async session => {
      await commitPreparedCreditCardInSession(session, expected.json);
      const slot = await readVerifiedCardCreateSlot(session);
      requireExpected(slot, expected);
      requireSharedEvidence(slot.phase === 'committed');
      return state(slot);
    });
  }
  return Object.freeze({
    inspect: () => database.write(async session => state(await readVerifiedCardCreateSlot(session))),
    async stage(input: CreditCardCreateCommand): Promise<CreditCardStageResult> {
      // Capture BOTH structural and new-write results synchronously before
      // entering the queue. Caller mutation cannot change the durable intent.
      const expected = captureCreditCardCreateSnapshot(input);
      let admitted = false;
      try { admitted = captureNewCreditCardCreate(input).json === expected.json; } catch { /* retained replay only */ }
      return database.write(async session => {
        const slot = await readVerifiedCardCreateSlot(session);
        if (slot.phase !== 'empty') { requireExpected(slot, expected); return state(slot); }
        const prior = slot.verified.receipts.find(row => row.operation_key === expected.command.operationKey);
        if (prior) {
          const original = slot.verified.cardSnapshots.get(prior.result_account_id);
          requireSharedEvidence(prior.payload_version === CREDIT_CARD_CREATE_PAYLOAD_VERSION &&
            original && original.json === expected.json && original.canonicalPayload === prior.canonical_payload &&
            original.canonicalPayload === expected.canonicalPayload);
          return Object.freeze({ status: 'replayed' as const, accountId: prior.result_account_id });
        }
        requireSharedEvidence(admitted);
        verifyPreparedCreditCardAdmission(slot.verified, expected);
        requireSharedEvidence((await session.run(
          "INSERT INTO pending_account_create VALUES (1,3,'credit-card',?,?,3,?,'prepared',NULL)",
          [expected.command.operationKey, expected.json, expected.canonicalPayload])).changes === 1);
        const prepared = await readVerifiedCardCreateSlot(session);
        requireExpected(prepared, expected);
        requireSharedEvidence(prepared.phase === 'prepared');
        return state(prepared);
      });
    },
    commit,
    resume: commit,
    cancel: (input: CreditCardCreateCommand) => clear(input, 'prepared'),
    acknowledge: (input: CreditCardCreateCommand) => clear(input, 'committed'),
    /** A prepared command contributes no row; committed evidence is visible
     * only after full verification. This is an isolated repository list,
     * not a ready application runtime or permission to clear the slot. */
    list: () => database.write(async session => {
      const { verified } = await readVerifiedCardCreateSlot(session);
      const balances = new Map(verified.projection.accounts.map(item => [item.accountId, item.balance]));
      return Object.freeze(verified.history.accounts.map(account => {
        const balance = balances.get(account.id);
        requireSharedEvidence(balance);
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

/** Exclusive synthetic Card-lane fixture owner. Only opens an existing exact
 * V6 file; migration remains a separate guarded step. Initialization verifies
 * pending evidence without resuming, cancelling or acknowledging it. */
export function createIsolatedV6CreditCardJournalOwner(open: () => Promise<SqliteDriver>) {
  async function verify(session: ReadSession, version: number): Promise<void> {
    if (version !== 6) throw new SqliteFoundationError('unsupported-schema');
    await readVerifiedCardCreateSlot(session);
  }
  const database = createSqliteDatabase(open, CREDIT_CARD_MIGRATIONS, {
    beforeMigrations: async (_session, version) => {
      if (version !== 6) throw new SqliteFoundationError('unsupported-schema');
    },
    afterMigrations: verify,
  });
  return Object.freeze({ ...createV6CreditCardJournal(database), initialize: database.initialize, close: database.close });
}
