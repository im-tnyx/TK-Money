import { captureInvestmentReadTerms } from '../../domain/accounts/investment/read-terms';
import { captureNewBasicInvestmentCreate, captureBasicInvestmentCreateSnapshot, type BasicInvestmentCreateSnapshot } from '../../domain/accounts/investment/create-codec';
import { captureNewBasicLoanCreate, captureBasicLoanCreateSnapshot, type BasicLoanCreateSnapshot } from '../../domain/accounts/loan/create-codec';
import { captureLoanReadTerms } from '../../domain/accounts/loan/read-terms';
import { captureNewWalletCreate, captureWalletCreateSnapshot, type WalletCreateSnapshot } from '../../domain/accounts/wallet/create-codec';
import { validateAccountId } from '../../domain/accounts/account-validation';
import { projectCreditCardDebt } from '../../domain/accounts/credit-card/create-command';
import { captureCreditCardCreateSnapshot, captureNewCreditCardCreate, CREDIT_CARD_CREATE_PAYLOAD_VERSION,
  type CreditCardCreateSnapshot } from '../../domain/accounts/credit-card/create-codec';
import { captureNewOutstandingCreditCardCreate, captureOutstandingCreditCardCreateSnapshot,
  type CreditCardOutstandingCreateSnapshot } from '../../domain/accounts/credit-card/outstanding-create-codec';
import { projectCreditCardLimitUsage } from '../../domain/accounts/credit-card/limit-usage';
import { BANK_CREATE_PAYLOAD_VERSION } from '../../domain/accounts/bank/create-codec';
import { prepareCashLifecycle, type CashLifecycleCommand } from '../../domain/accounts/cash/lifecycle-command';
import type { SharedV6AccountRepository, SharedV6CreateCommand, SharedV7AccountRepository, SharedV7CreateCommand, SharedV8AccountRepository, SharedV8CreateCommand, SharedV9AccountRepository, SharedV9CreateCommand, SharedV10AccountRepository, SharedV10AccountRow, SharedV10CreateCommand,
  CreateJournalState, CreateStageResult, VersionedAccountJournal } from '../../features/accounts/application/shared-v6-account-repository';
export type { SharedV6CreateCommand, SharedV6JournalState, SharedV6StageResult, SharedV7CreateCommand, SharedV7JournalState, SharedV7StageResult, SharedV8CreateCommand, SharedV8JournalState, SharedV8StageResult, SharedV9CreateCommand, SharedV9JournalState, SharedV9StageResult, SharedV10CreateCommand, SharedV10JournalState, SharedV10StageResult } from '../../features/accounts/application/shared-v6-account-repository';
import type { BankLifecycleJournalState } from '../../features/accounts/application/bank-lifecycle-journal';
import { createSqliteDatabase, SqliteFoundationError, type ReadSession, type SqliteDriver } from '../sqlite/database';
import { CREDIT_CARD_MIGRATIONS } from '../sqlite/credit-card-migrations';
import { OUTSTANDING_CARD_MIGRATIONS } from '../sqlite/outstanding-card-migrations';
import { WALLET_MIGRATIONS } from '../sqlite/wallet-migrations';
import { LOAN_MIGRATIONS } from '../sqlite/loan-migrations';
import { INVESTMENT_MIGRATIONS } from '../sqlite/investment-migrations';
import { verifyCreditCardV6Schema, verifyOutstandingCardV7Schema, verifyWalletV8Schema, verifyLoanV9Schema, verifyInvestmentV10Schema } from '../sqlite/account-upgrade';
import { captureBasicSharedCreateSnapshot, isNewBasicSharedCreateAdmission, verifyBasicSharedPending } from './shared-account-journal';
import { verifyPreparedCreditCardAdmission, commitPreparedCreditCardInSession } from './credit-card-repository';
import { commitPreparedOutstandingCardInSession } from './outstanding-card-repository';
import { commitPreparedWalletInSession, verifyWalletPendingEvidence } from './wallet-repository';
import { commitPreparedLoanInSession, verifyLoanPendingEvidence } from './loan-repository';
import { commitPreparedInvestmentInSession, verifyInvestmentPendingEvidence } from './investment-repository';
import { createV6BankLifecycleJournal, createV7BankLifecycleJournal, createV8BankLifecycleJournal, createV9BankLifecycleJournal, createV10BankLifecycleJournal, inspectBankLifecycleInSession } from './bank-lifecycle-journal';
import { writeCashCreateInSession } from './cash-repository';
import { writeBankCreateInSession } from './bank-repository';
import { writeCashLifecycleInSession } from './cash-lifecycle';
import { loadVerifiedV6SharedHistory, loadVerifiedV7SharedHistory, loadVerifiedV8SharedHistory, loadVerifiedV9SharedHistory, loadVerifiedV10SharedHistory, requireSharedEvidence, type MixedVerifiedHistory } from './shared-storage-evidence';

type V6Snapshot = ReturnType<typeof captureBasicSharedCreateSnapshot> |
  (CreditCardCreateSnapshot & Readonly<{ kind: 'credit-card'; payloadVersion: 3 }>);
type V7Snapshot = V6Snapshot | (CreditCardOutstandingCreateSnapshot & Readonly<{ kind: 'credit-card' }>);
type V8Snapshot = V7Snapshot | (WalletCreateSnapshot & Readonly<{ kind: 'wallet' }>);
type V9Snapshot = V8Snapshot | (BasicLoanCreateSnapshot & Readonly<{ kind: 'loan' }>);
type Snapshot = V9Snapshot | (BasicInvestmentCreateSnapshot & Readonly<{ kind: 'investment' }>);
type Row = { slot_id: number; journal_version: number; account_kind: string; operation_key: string;
  command_json: string; payload_version: number; canonical_payload: string; phase: string; result_account_id: string | null };
type Slot<S extends Snapshot> = Readonly<{ state: CreateJournalState<S['command']>; snapshot?: S; verified: MixedVerifiedHistory;
  bankLifecycle: BankLifecycleJournalState }>;
type Database = ReturnType<typeof createSqliteDatabase>;

function capture(input: SharedV6CreateCommand): V6Snapshot {
  if (input?.kind === 'credit-card') return Object.freeze({ ...captureCreditCardCreateSnapshot(input),
    kind: 'credit-card' as const, payloadVersion: CREDIT_CARD_CREATE_PAYLOAD_VERSION });
  return captureBasicSharedCreateSnapshot(input);
}
function captureV7(input: SharedV7CreateCommand): V7Snapshot {
  if (input?.kind === 'credit-card' && 'payloadVersion' in input) {
    return Object.freeze({ ...captureOutstandingCreditCardCreateSnapshot(input), kind: 'credit-card' as const });
  }
  return capture(input);
}
function captureV8(input: SharedV8CreateCommand): V8Snapshot {
  if (input?.kind === 'wallet') return Object.freeze({ ...captureWalletCreateSnapshot(input), kind: 'wallet' as const });
  return captureV7(input);
}
function captureV9(input: SharedV9CreateCommand): V9Snapshot {
  if (input?.kind === 'loan') return Object.freeze({ ...captureBasicLoanCreateSnapshot(input), kind: 'loan' as const });
  return captureV8(input);
}
function captureV10(input: SharedV10CreateCommand): Snapshot {
  if (input?.kind === 'investment') return Object.freeze({ ...captureBasicInvestmentCreateSnapshot(input), kind: 'investment' as const });
  return captureV9(input);
}
function admitted(input: SharedV10CreateCommand, expected: Snapshot, version: 6 | 7 | 8 | 9 | 10): boolean {
  try {
    if (expected.kind === 'investment') return version === 10 && captureNewBasicInvestmentCreate(input).json === expected.json;
    if (expected.kind === 'loan') return version >= 9 && captureNewBasicLoanCreate(input).json === expected.json;
    if (expected.kind === 'wallet') return version >= 8 && captureNewWalletCreate(input).json === expected.json;
    if (expected.kind === 'credit-card') {
      return expected.payloadVersion === 4
        ? version >= 7 && captureNewOutstandingCreditCardCreate(input).json === expected.json
        : version === 6 && captureNewCreditCardCreate(input).json === expected.json;
    }
    return (input.kind === 'cash' || input.kind === 'bank') && isNewBasicSharedCreateAdmission(input, expected);
  } catch { return false; }
}
function journalVersion(snapshot: Snapshot): number { return snapshot.kind === 'credit-card' || snapshot.kind === 'wallet' || snapshot.kind === 'loan' || snapshot.kind === 'investment' ? snapshot.payloadVersion : 2; }
function state<S extends Snapshot>(snapshot: S, phase: 'prepared' | 'committed'): CreateJournalState<S['command']> {
  return phase === 'prepared' ? Object.freeze({ status: 'prepared', command: snapshot.command }) :
    Object.freeze({ status: 'committed', command: snapshot.command, accountId: snapshot.command.accountId });
}
function cardOriginal(verified: MixedVerifiedHistory, accountId: string, version: 3 | 4) {
  return version === 4 ? verified.outstandingCardSnapshots?.get(accountId) : verified.cardSnapshots.get(accountId);
}
async function readSlot<S extends Snapshot>(session: ReadSession, version: 6 | 7 | 8 | 9 | 10,
    captureInput: (input: S['command']) => S): Promise<Slot<S>> {
  if (version === 10) await verifyInvestmentV10Schema(session);
  else if (version === 9) await verifyLoanV9Schema(session);
  else if (version === 8) await verifyWalletV8Schema(session);
  else if (version === 7) await verifyOutstandingCardV7Schema(session);
  else await verifyCreditCardV6Schema(session);
  const verified: MixedVerifiedHistory = version === 10 ? await loadVerifiedV10SharedHistory(session) : version === 9 ? await loadVerifiedV9SharedHistory(session) : version === 8 ? await loadVerifiedV8SharedHistory(session) : version === 7 ? await loadVerifiedV7SharedHistory(session) : await loadVerifiedV6SharedHistory(session);
  const bankLifecycle = await inspectBankLifecycleInSession(session, verified);
  const rows = await session.all<Row>('SELECT * FROM pending_account_create', []);
  if (rows.length === 0) return { state: Object.freeze({ status: 'empty' }), verified, bankLifecycle };
  requireSharedEvidence(rows.length === 1 && bankLifecycle.status === 'empty');
  const row = rows[0];
  requireSharedEvidence(row.slot_id === 1 && (row.phase === 'prepared' || row.phase === 'committed'));
  const snapshot = captureInput(JSON.parse(row.command_json));
  requireSharedEvidence(row.journal_version === journalVersion(snapshot) && row.account_kind === snapshot.kind &&
    row.payload_version === snapshot.payloadVersion && row.command_json === snapshot.json &&
    row.canonical_payload === snapshot.canonicalPayload && row.operation_key === snapshot.command.operationKey &&
    row.result_account_id === (row.phase === 'committed' ? snapshot.command.accountId : null));
  if (snapshot.kind === 'credit-card') {
    // V7 migration requires empty V6 slots. No new manual v3 intent is legal
    // in V7; old acknowledged v3 receipts remain available for exact replay.
    requireSharedEvidence(snapshot.payloadVersion === (version >= 7 ? 4 : 3));
    if (row.phase === 'prepared') verifyPreparedCreditCardAdmission(verified, snapshot);
    else requireSharedEvidence(cardOriginal(verified, snapshot.command.accountId, snapshot.payloadVersion)?.json === snapshot.json &&
      verified.receipts.some(receipt => receipt.operation_key === snapshot.command.operationKey &&
        receipt.result_account_id === snapshot.command.accountId && receipt.payload_version === snapshot.payloadVersion &&
        receipt.canonical_payload === snapshot.canonicalPayload));
  } else if (snapshot.kind === 'wallet') {
    requireSharedEvidence(version >= 8);
    verifyWalletPendingEvidence(verified, snapshot, row.phase);
  } else if (snapshot.kind === 'loan') {
    requireSharedEvidence(version >= 9);
    verifyLoanPendingEvidence(verified, snapshot, row.phase);
  } else if (snapshot.kind === 'investment') {
    requireSharedEvidence(version === 10);
    verifyInvestmentPendingEvidence(verified, snapshot, row.phase);
  } else await verifyBasicSharedPending(session, snapshot, row.phase, verified, version);
  return { state: state(snapshot, row.phase), snapshot, verified, bankLifecycle };
}
/** Read-only preflight for migration; verifies both actual V6 lanes. */
export async function inspectSharedV6AccountJournalInSession(session: ReadSession) {
  const slot = await readSlot(session, 6, capture);
  return Object.freeze({ create: slot.state, bankLifecycle: slot.bankLifecycle });
}
export async function inspectSharedV7AccountJournalInSession(session: ReadSession) {
  const slot = await readSlot(session, 7, captureV7);
  return Object.freeze({ create: slot.state, bankLifecycle: slot.bankLifecycle });
}
function noLifecycle(slot: Slot<Snapshot>): void { requireSharedEvidence(slot.bankLifecycle.status === 'empty'); }
function exact(slot: Slot<Snapshot>, expected: Snapshot): void {
  noLifecycle(slot);
  requireSharedEvidence(slot.snapshot?.kind === expected.kind && slot.snapshot.json === expected.json &&
    slot.snapshot.canonicalPayload === expected.canonicalPayload);
}

/** Unified isolated V6 create dispatcher. One manager and existing singleton
 * create/lifecycle slots. Old public V3–V5 repository contracts are untouched.
 * No automatic recovery, UI binding or migration from an older version. */
export function createSharedV6AccountJournal(database: Database): SharedV6AccountRepository {
  return createMixedAccountJournal<V6Snapshot>(database, 6, capture);
}

/** Same dispatcher and transaction ownership. V7 only creates new v4 cards. */
export function createSharedV7AccountJournal(database: Database): SharedV7AccountRepository {
  return createMixedHistoryJournal<V7Snapshot>(database, 7, captureV7);
}
export function createSharedV8AccountJournal(database: Database): SharedV8AccountRepository {
  return createMixedHistoryJournal<V8Snapshot>(database, 8, captureV8);
}
export function createSharedV9AccountJournal(database: Database): SharedV9AccountRepository {
  return createMixedHistoryJournal<V9Snapshot>(database, 9, captureV9);
}
export function createSharedV10AccountJournal(database: Database): SharedV10AccountRepository {
  return createMixedHistoryJournal<Snapshot>(database, 10, captureV10);
}
function createMixedHistoryJournal<S extends Snapshot>(database: Database, version: 7 | 8 | 9 | 10,
    captureInput: (input: S['command']) => S) {
  const shared = createMixedAccountJournal<S>(database, version, captureInput);
  return Object.freeze({ ...shared,
    readHistory(accountId: string) {
      const id = validateAccountId(accountId);
      return database.write(async session => {
        const slot = await readSlot(session, version, captureInput);
        noLifecycle(slot);
        requireSharedEvidence(slot.state.status === 'empty');
        const { history, projection, lifecycleSnapshots, bankSnapshots } = slot.verified;
        const account = history.accounts.find(row => row.id === id);
        if (!account || account.status !== 'active') return null;
        const balance = projection.accounts.find(row => row.accountId === id)?.balance;
        requireSharedEvidence(balance);
        const movements = history.events.flatMap(({ header, entries }) =>
          entries.filter(entry => entry.accountId === id).map(entry => Object.freeze({
            id: entry.id, accountId: id, kind: header.kind, effectiveDate: header.effectiveDate,
            recordedAt: header.recordedAt, money: entry.money,
          })));
        const bank = lifecycleSnapshots.get(id);
        const card = slot.verified.outstandingCardSnapshots?.get(id)?.plan.metadata ?? slot.verified.cardSnapshots.get(id)?.plan.metadata;
        if (account.type === 'credit-card') requireSharedEvidence(card);
        const loan = version >= 9 ? slot.verified.loanSnapshots?.get(id) : undefined;
        if (account.type === 'loan') requireSharedEvidence(loan);
        const investment = version === 10 ? slot.verified.investmentSnapshots?.get(id) : undefined;
        if (account.type === 'investment') requireSharedEvidence(investment);
        return Object.freeze({ account, balance, movements: Object.freeze(movements),
          ...(investment ? { investmentTerms: captureInvestmentReadTerms(investment.plan) } : {}),
          ...(loan ? { loanTerms: captureLoanReadTerms(loan.plan) } : {}),
          ...(card ? { cardTerms: Object.freeze({ creditLimit: card.creditLimit, dueDay: card.dueDay, billingDay: card.billingDay }) } : {}),
          paymentModes: bank?.paymentModes ?? bankSnapshots.get(id)?.command.paymentModes ?? Object.freeze([]),
          ...(bank ? { bankRevision: bank.revision } : {}) });
      });
    },
  });
}
function createMixedAccountJournal<S extends Snapshot>(database: Database, version: 6 | 7 | 8 | 9 | 10,
    captureInput: (input: S['command']) => S): VersionedAccountJournal<S['command'], SharedV10AccountRow> {
  const bankLifecycle = version === 10 ? createV10BankLifecycleJournal(database) : version === 9 ? createV9BankLifecycleJournal(database) : version === 8 ? createV8BankLifecycleJournal(database) : version === 7 ? createV7BankLifecycleJournal(database) : createV6BankLifecycleJournal(database);
  const read = (session: ReadSession) => readSlot(session, version, captureInput);
  async function clear(input: S['command'], phase: 'prepared' | 'committed'): Promise<void> {
    const expected = captureInput(input);
    await database.write(async session => {
      const slot = await read(session); exact(slot, expected);
      requireSharedEvidence(slot.state.status === phase);
      requireSharedEvidence((await session.run(
        "DELETE FROM pending_account_create WHERE slot_id=1 AND journal_version=? AND account_kind=? AND phase=? AND operation_key=? AND payload_version=? AND command_json=? AND canonical_payload=? AND result_account_id IS ?",
        [journalVersion(expected), expected.kind, phase, expected.command.operationKey, expected.payloadVersion, expected.json,
          expected.canonicalPayload, phase === 'committed' ? expected.command.accountId : null])).changes === 1);
      requireSharedEvidence((await read(session)).state.status === 'empty');
    });
  }
  async function commit(input: S['command']): Promise<CreateJournalState<S['command']>> {
    const expected = captureInput(input);
    return database.write(async session => {
      const slot = await read(session); exact(slot, expected);
      if (slot.state.status === 'committed') return slot.state;
      requireSharedEvidence(slot.state.status === 'prepared');
      let accountId: string;
      if (expected.kind === 'credit-card') {
        accountId = (expected.payloadVersion === 4
          ? await commitPreparedOutstandingCardInSession(session, expected.json, version === 10 ? 10 : version === 9 ? 9 : version === 8 ? 8 : 7)
          : await commitPreparedCreditCardInSession(session, expected.json)).accountId;
      } else if (expected.kind === 'wallet') {
        requireSharedEvidence(version === 8 || version === 9 || version === 10);
        accountId = (await commitPreparedWalletInSession(session, expected.json, version)).accountId;
      } else if (expected.kind === 'loan') {
        requireSharedEvidence(version === 9 || version === 10);
        accountId = (await commitPreparedLoanInSession(session, expected.json, version)).accountId;
      } else if (expected.kind === 'investment') {
        requireSharedEvidence(version === 10);
        accountId = (await commitPreparedInvestmentInSession(session, expected.json)).accountId;
      } else {
        if (expected.kind === 'cash') {
          const result = await writeCashCreateInSession(session, expected.plan, { kind: version === 10 ? 'verified-v10-journal' : version === 9 ? 'verified-v9-journal' : version === 8 ? 'verified-v8-journal' : version === 7 ? 'verified-v7-journal' : 'verified-v6-journal' });
          requireSharedEvidence(result.status === 'created'); accountId = result.accountId;
        } else accountId = await writeBankCreateInSession(session, expected, version);
        requireSharedEvidence((await session.run(
          "UPDATE pending_account_create SET phase='committed',result_account_id=? WHERE slot_id=1 AND journal_version=2 AND account_kind=? AND phase='prepared' AND result_account_id IS NULL AND operation_key=? AND payload_version=? AND command_json=? AND canonical_payload=?",
          [accountId, expected.kind, expected.command.operationKey, expected.payloadVersion, expected.json, expected.canonicalPayload])).changes === 1);
      }
      requireSharedEvidence(accountId === expected.command.accountId);
      const checked = await read(session); exact(checked, expected);
      requireSharedEvidence(checked.state.status === 'committed');
      return checked.state;
    });
  }
  return Object.freeze({
    inspect: () => database.write(async session => {
      const slot = await read(session);
      return Object.freeze({ create: slot.state, bankLifecycle: slot.bankLifecycle });
    }),
    async stage(input: S['command']): Promise<CreateStageResult<S['command']>> {
      const expected = captureInput(input);
      const isAdmitted = admitted(input, expected, version);
      return database.write(async session => {
        const slot = await read(session); noLifecycle(slot);
        if (slot.state.status !== 'empty') { exact(slot, expected); return slot.state; }
        const prior = slot.verified.receipts.find(row => row.operation_key === expected.command.operationKey);
        if (prior) {
          // Cash v1 acknowledged replay remains unsupported; Bank v2 matches
          // its historical semantic payload and returns the retained identity.
          // Both Card versions require the entire original canonical command.
          if (expected.kind === 'credit-card') {
            const original = cardOriginal(slot.verified, prior.result_account_id, expected.payloadVersion);
            requireSharedEvidence(prior.payload_version === expected.payloadVersion && original &&
              original.json === expected.json && original.canonicalPayload === expected.canonicalPayload &&
              prior.canonical_payload === expected.canonicalPayload);
          } else if (expected.kind === 'wallet') {
            requireSharedEvidence(version >= 8);
            verifyWalletPendingEvidence(slot.verified, expected, 'committed');
          } else if (expected.kind === 'loan') {
            requireSharedEvidence(version >= 9);
            verifyLoanPendingEvidence(slot.verified, expected, 'committed');
          } else if (expected.kind === 'investment') {
            requireSharedEvidence(version === 10);
            verifyInvestmentPendingEvidence(slot.verified, expected, 'committed');
          } else requireSharedEvidence(expected.kind === 'bank' && prior.payload_version === BANK_CREATE_PAYLOAD_VERSION &&
            prior.canonical_payload === expected.canonicalPayload && slot.verified.bankSnapshots.has(prior.result_account_id));
          return Object.freeze({ status: 'replayed' as const, accountId: prior.result_account_id });
        }
        requireSharedEvidence(isAdmitted);
        if (expected.kind === 'credit-card') verifyPreparedCreditCardAdmission(slot.verified, expected);
        else if (expected.kind === 'wallet') verifyWalletPendingEvidence(slot.verified, expected, 'prepared');
        else if (expected.kind === 'loan') verifyLoanPendingEvidence(slot.verified, expected, 'prepared');
        else if (expected.kind === 'investment') verifyInvestmentPendingEvidence(slot.verified, expected, 'prepared');
        else await verifyBasicSharedPending(session, expected, 'prepared', slot.verified, version);
        requireSharedEvidence((await session.run("INSERT INTO pending_account_create VALUES (1,?,?,?,?,?,?,'prepared',NULL)",
          [journalVersion(expected), expected.kind, expected.command.operationKey, expected.json,
            expected.payloadVersion, expected.canonicalPayload])).changes === 1);
        const prepared = await read(session); exact(prepared, expected);
        requireSharedEvidence(prepared.state.status === 'prepared');
        return prepared.state;
      });
    },
    commit, resume: commit,
    cancel: (input: S['command']) => clear(input, 'prepared'),
    acknowledge: (input: S['command']) => clear(input, 'committed'),
    bankLifecycle,
    async manageCash(input: CashLifecycleCommand) {
      const command = prepareCashLifecycle(input);
      return database.write(async session => {
        const slot = await read(session); noLifecycle(slot);
        requireSharedEvidence(slot.state.status === 'empty');
        const result = await writeCashLifecycleInSession(session, command, version);
        await read(session);
        return result;
      });
    },
    list: () => database.write(async session => {
      const { verified } = await read(session);
      const balances = new Map(verified.projection.accounts.map(row => [row.accountId, row.balance]));
      return Object.freeze(verified.history.accounts.map(account => {
        const balance = balances.get(account.id); requireSharedEvidence(balance);
        const bank = verified.lifecycleSnapshots.get(account.id);
        const card = verified.cardSnapshots.get(account.id);
        const outstanding = verified.outstandingCardSnapshots?.get(account.id);
        const loan = version >= 9 ? verified.loanSnapshots?.get(account.id) : undefined;
        if (account.type === 'loan') requireSharedEvidence(loan);
        const investment = version === 10 ? verified.investmentSnapshots?.get(account.id) : undefined;
        if (account.type === 'investment') requireSharedEvidence(investment);
        return Object.freeze({ account, balance,
          ...(investment ? { investmentTerms: captureInvestmentReadTerms(investment.plan) } : {}),
          ...(loan ? { loanTerms: captureLoanReadTerms(loan.plan) } : {}),
          paymentModes: bank?.paymentModes ?? verified.bankSnapshots.get(account.id)?.command.paymentModes ?? Object.freeze([]),
          ...(bank ? { bankRevision: bank.revision } : {}),
          ...(card ? { cardMetadata: card.plan.metadata, cardDebt: projectCreditCardDebt(balance) } : {}),
          ...(outstanding ? { outstandingCardMetadata: outstanding.plan.metadata, cardDebt: projectCreditCardDebt(balance),
            cardLimitUsage: projectCreditCardLimitUsage(outstanding.plan.metadata.creditLimit, projectCreditCardDebt(balance).outstanding) } : {}) });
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
      await readSlot(session, 6, capture);
    },
  });
  return Object.freeze({ ...createSharedV6AccountJournal(database), initialize: database.initialize, close: database.close });
}

/** Exact V7 synthetic owner; migration is a separate guarded fixture.
 * Reopen verifies prepared/committed evidence, never resumes automatically. */
export function createIsolatedSharedV7AccountOwner(open: () => Promise<SqliteDriver>) {
  const database = createSqliteDatabase(open, OUTSTANDING_CARD_MIGRATIONS, {
    async beforeMigrations(_session, version) {
      if (version !== 7) throw new SqliteFoundationError('unsupported-schema');
    },
    async afterMigrations(session, version) {
      if (version !== 7) throw new SqliteFoundationError('unsupported-schema');
      await readSlot(session, 7, captureV7);
    },
  });
  return Object.freeze({ ...createSharedV7AccountJournal(database), initialize: database.initialize, close: database.close });
}

/** Exact existing synthetic V8 owner. Explicit recovery only. Migration and
 * native activation remain separate; no new database or parallel owner. */
export function createIsolatedSharedV8AccountOwner(open: () => Promise<SqliteDriver>) {
  const database = createSqliteDatabase(open, WALLET_MIGRATIONS, {
    async beforeMigrations(_session, version) {
      if (version !== 8) throw new SqliteFoundationError('unsupported-schema');
    },
    async afterMigrations(session, version) {
      if (version !== 8) throw new SqliteFoundationError('unsupported-schema');
      await readSlot(session, 8, captureV8);
    },
  });
  return Object.freeze({ ...createSharedV8AccountJournal(database), initialize: database.initialize, close: database.close });
}

/** Exact isolated V9 owner. Migration is separate; reopen validates both
 * recovery slots without writing or automatically resuming an operation. */
export function createIsolatedSharedV9AccountOwner(open: () => Promise<SqliteDriver>) {
  const database = createSqliteDatabase(open, LOAN_MIGRATIONS, {
    async beforeMigrations(_session, version) {
      if (version !== 9) throw new SqliteFoundationError('unsupported-schema');
    },
    async afterMigrations(session, version) {
      if (version !== 9) throw new SqliteFoundationError('unsupported-schema');
      await readSlot(session, 9, captureV9);
    },
  });
  return Object.freeze({ ...createSharedV9AccountJournal(database), initialize: database.initialize, close: database.close });
}

/** Exact isolated V10 owner. A separate guarded migration prepares the file;
 * initialize verifies both recovery lanes and never resumes automatically. */
export function createIsolatedSharedV10AccountOwner(open: () => Promise<SqliteDriver>) {
  const database = createSqliteDatabase(open, INVESTMENT_MIGRATIONS, {
    async beforeMigrations(_session, version) {
      if (version !== 10) throw new SqliteFoundationError('unsupported-schema');
    },
    async afterMigrations(session, version) {
      if (version !== 10) throw new SqliteFoundationError('unsupported-schema');
      await readSlot(session, 10, captureV10);
    },
  });
  return Object.freeze({ ...createSharedV10AccountJournal(database), initialize: database.initialize, close: database.close });
}

/** Same-session full V10 financial evidence and both recovery lanes. V11
 * invokes this only under its exact transaction-scoped schema capability. */
export async function inspectSharedV10AccountJournalInSession(session: ReadSession) {
  const slot = await readSlot(session, 10, captureV10);
  return Object.freeze({ create: slot.state, bankLifecycle: slot.bankLifecycle });
}
