import { normalizeNewAccountName } from '../../domain/accounts/account-validation';
import { BANK_CREATE_PAYLOAD_VERSION, captureBankCreateSnapshot, captureNewBankCreate, type BankCreateSnapshot } from '../../domain/accounts/bank/create-codec';
import { CASH_CREATE_PAYLOAD_VERSION } from '../../domain/accounts/cash/create-command';
import type { SharedAccountRepository, SharedCreateCommand, SharedJournalState, SharedStageResult } from '../../features/accounts/application/shared-account-repository';
import { prepareCashLifecycle, type CashLifecycleCommand } from '../../domain/accounts/cash/lifecycle-command';
import { planAccountOpening } from '../../domain/ledger/opening';
import { parseNewOpeningAmount } from '../../domain/money/amount-policy';
import type { createSqliteDatabase, ReadSession } from '../sqlite/database';
import { writeBankCreateInSession } from './bank-repository';
import { captureCashCreateSnapshot, verifyCashJournalEvidence } from './cash-journal';
import { writeCashLifecycleInSession } from './cash-lifecycle';
import { writeCashCreateInSession } from './cash-repository';
import { loadVerifiedSharedHistory, loadVerifiedV4SharedHistory, loadVerifiedV5SharedHistory, planVerifiedV6BasicOpening, requireSharedEvidence, type VerifiedSharedHistory, type MixedVerifiedHistory } from './shared-storage-evidence';

import { inspectBankLifecycleInSession } from './bank-lifecycle-journal';
import type { BankLifecycleJournalState } from '../../features/accounts/application/bank-lifecycle-journal';

export type { SharedCreateCommand, SharedJournalState, SharedStageResult } from '../../features/accounts/application/shared-account-repository';
type Snapshot = (ReturnType<typeof captureCashCreateSnapshot> & Readonly<{ kind: 'cash'; payloadVersion: 1; canonicalPayload: string }>) |
  (BankCreateSnapshot & Readonly<{ kind: 'bank'; payloadVersion: 2 }>);
type SlotRow = { slot_id: number; journal_version: number; account_kind: string; operation_key: string; command_json: string;
  payload_version: number; canonical_payload: string; phase: string; result_account_id: string | null };
type Slot = Readonly<{ state: SharedJournalState; snapshot?: Snapshot; verified: VerifiedSharedHistory; bankPending?: BankLifecycleJournalState }>;
type Database = ReturnType<typeof createSqliteDatabase>;

function capture(input: SharedCreateCommand): Snapshot {
  if (input?.kind === 'cash') {
    const value = captureCashCreateSnapshot(input);
    return Object.freeze({ ...value, kind: 'cash', payloadVersion: CASH_CREATE_PAYLOAD_VERSION, canonicalPayload: value.plan.canonicalPayload });
  }
  requireSharedEvidence(input?.kind === 'bank');
  return Object.freeze({ ...captureBankCreateSnapshot(input), kind: 'bank', payloadVersion: BANK_CREATE_PAYLOAD_VERSION });
}

/** Synchronous new-write admission is separate from structural replay. Capture
 * all values before awaiting; a pending/replayed command never gets new IDs. */
function newAdmission(input: SharedCreateCommand, expected: Snapshot): boolean {
  try {
    if (expected.kind === 'bank') return captureNewBankCreate(input).json === expected.json;
    normalizeNewAccountName(input.name);
    return parseNewOpeningAmount('cash', expected.plan.amount.currency, input.openingAmount).minorUnits === expected.plan.amount.minorUnits;
  } catch { return false; }
}

async function verifyPending(session: ReadSession, snapshot: Snapshot, phase: 'prepared' | 'committed', verified: MixedVerifiedHistory, version: 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10): Promise<void> {
  const { command, plan } = snapshot;
  if (snapshot.kind === 'cash') await verifyCashJournalEvidence(session, snapshot, phase, version === 6 || version === 7 || version === 8 || version === 9 || version === 10 ? version : undefined);
  if (phase === 'prepared') {
    requireSharedEvidence(!verified.receipts.some(row => row.operation_key === command.operationKey ||
      row.operation_key === command.opening?.operationKey || row.result_account_id === command.accountId));
    requireSharedEvidence(!verified.history.events.some(event => event.header.operationKey === command.operationKey));
    if (version >= 4) {
      requireSharedEvidence(!verified.reservedKeys.has(command.operationKey) &&
        (command.opening === null || !verified.reservedKeys.has(command.opening.operationKey)));
      if (snapshot.kind === 'bank') requireSharedEvidence(snapshot.command.paymentModes.every(mode => !verified.modeOwners.has(mode.id)));
    } else if (snapshot.kind === 'bank') requireSharedEvidence(snapshot.command.paymentModes.every(mode => !verified.modeIds.has(mode.id)));
    const { id, name, type, currency } = plan.account;
    if (version >= 6) planVerifiedV6BasicOpening(verified, plan);
    else planAccountOpening({ id, name, type, currency }, plan.amount, plan.opening, verified.history.accounts, verified.history.events);
  } else if (snapshot.kind === 'bank') {
    requireSharedEvidence(verified.bankSnapshots.get(command.accountId)?.json === snapshot.json);
    if (version >= 4) {
      // Even an unchanged metadata receipt must not precede create acknowledgment.
      requireSharedEvidence(![...verified.lifecycleReceipts.values()].some(receipt => receipt.captured.command.accountId === command.accountId));
    }
    // A pending committed account has not admitted later transactions or metadata changes.
    const related = verified.history.events.filter(event => event.entries.some(entry => entry.accountId === command.accountId));
    requireSharedEvidence(related.length === (command.opening === null ? 0 : 1));
  }
}

async function readSlot(session: ReadSession, version: 3 | 4 | 5 = 3): Promise<Slot> {
  const verified = version === 5 ? await loadVerifiedV5SharedHistory(session) :
    version === 4 ? await loadVerifiedV4SharedHistory(session) : await loadVerifiedSharedHistory(session);
  const bankPending = version === 5 ? await inspectBankLifecycleInSession(session, verified) : undefined;
  const rows = await session.all<SlotRow>('SELECT * FROM pending_account_create', []);
  if (rows.length === 0) return { state: Object.freeze({ status: 'empty' }), verified, bankPending };
  requireSharedEvidence(rows.length === 1);
  const row = rows[0];
  requireSharedEvidence(row.slot_id === 1 && row.journal_version === 2 &&
    (row.account_kind === 'cash' || row.account_kind === 'bank') &&
    (row.phase === 'prepared' || row.phase === 'committed') && typeof row.command_json === 'string');
  const snapshot = capture(JSON.parse(row.command_json));
  requireSharedEvidence(snapshot.kind === row.account_kind && snapshot.payloadVersion === row.payload_version &&
    snapshot.json === row.command_json && snapshot.canonicalPayload === row.canonical_payload &&
    snapshot.command.operationKey === row.operation_key &&
    row.result_account_id === (row.phase === 'committed' ? snapshot.command.accountId : null));
  await verifyPending(session, snapshot, row.phase, verified, version);
  const state: SharedJournalState = row.phase === 'prepared' ? Object.freeze({ status: 'prepared', command: snapshot.command }) :
    Object.freeze({ status: 'committed', command: snapshot.command, accountId: snapshot.command.accountId });
  return { state, snapshot, verified, bankPending };
}
export async function inspectSharedAccountJournalInSession(session: ReadSession): Promise<SharedJournalState> {
  return (await readSlot(session)).state;
}
export async function inspectSharedV4AccountJournalInSession(session: ReadSession): Promise<SharedJournalState> {
  return (await readSlot(session, 4)).state;
}
export async function inspectSharedV5AccountJournalInSession(session: ReadSession): Promise<SharedJournalState> {
  return (await readSlot(session, 5)).state;
}
function requireNoBank(slot: Slot): void {
  requireSharedEvidence(!slot.bankPending || slot.bankPending.status === 'empty');
}
function requireExpected(slot: Slot, expected: Snapshot): void {
  requireNoBank(slot);
  requireSharedEvidence(slot.snapshot?.kind === expected.kind && slot.snapshot.json === expected.json);
}

/** The isolated mixed V3 owner. All operations share one manager and durable
 * slot. Do not combine with another active owner or the live V2 native opener. */
export function createSharedAccountJournal(database: Database): SharedAccountRepository {
  return createVersionedSharedJournal(database, 3);
}

/** Isolated V4 integration only. Retains the same durable singleton create slot.
 * Native binding and lifecycle runtime admission are separate activation gates. */
export function createSharedV4AccountJournal(database: Database): SharedAccountRepository {
  return createVersionedSharedJournal(database, 4);
}

/** Isolated V5 journal shares the manager with the durable lifecycle journal. */
export function createSharedV5AccountJournal(database: Database): SharedAccountRepository {
  return createVersionedSharedJournal(database, 5);
}

function createVersionedSharedJournal(database: Database, version: 3 | 4 | 5): SharedAccountRepository {
  return Object.freeze({
    inspect: () => database.write(async session => (await readSlot(session, version)).state),
    async stage(input: SharedCreateCommand): Promise<SharedStageResult> {
      const expected = capture(input);
      const admitted = newAdmission(input, expected);
      return database.write(async session => {
        const slot = await readSlot(session, version);
        requireNoBank(slot);
        if (slot.state.status !== 'empty') { requireExpected(slot, expected); return slot.state; }
        const prior = slot.verified.receipts.find(row => row.operation_key === expected.command.operationKey);
        if (prior) {
          // Preserve Cash journal behavior. Bank acknowledged replay returns the
          // verified original result, never the replacement caller identities.
          requireSharedEvidence(expected.kind === 'bank' && prior.payload_version === BANK_CREATE_PAYLOAD_VERSION &&
            prior.canonical_payload === expected.canonicalPayload &&
            slot.verified.bankSnapshots.has(prior.result_account_id));
          return Object.freeze({ status: 'replayed' as const, accountId: prior.result_account_id });
        }
        requireSharedEvidence(admitted);
        await verifyPending(session, expected, 'prepared', slot.verified, version);
        requireSharedEvidence((await session.run("INSERT INTO pending_account_create VALUES (1,2,?,?,?,?,?,'prepared',NULL)",
          [expected.kind, expected.command.operationKey, expected.json, expected.payloadVersion, expected.canonicalPayload])).changes === 1);
        return (await readSlot(session, version)).state;
      });
    },
    async commit(input: SharedCreateCommand): Promise<SharedJournalState> {
      const expected = capture(input);
      return database.write(async session => {
        const slot = await readSlot(session, version); requireExpected(slot, expected);
        if (slot.state.status === 'committed') return slot.state;
        requireSharedEvidence(slot.state.status === 'prepared');
        let accountId: string;
        if (expected.kind === 'cash') {
          const result = await writeCashCreateInSession(session, expected.plan, { kind: 'verified-journal' });
          requireSharedEvidence(result.status === 'created');
          accountId = result.accountId;
        } else accountId = await writeBankCreateInSession(session, expected, version);
        requireSharedEvidence(accountId === expected.command.accountId);
        requireSharedEvidence((await session.run("UPDATE pending_account_create SET phase='committed',result_account_id=? WHERE slot_id=1 AND account_kind=? AND phase='prepared' AND operation_key=? AND command_json=?",
          [accountId, expected.kind, expected.command.operationKey, expected.json])).changes === 1);
        return (await readSlot(session, version)).state;
      });
    },
    async cancel(input: SharedCreateCommand): Promise<void> {
      const expected = capture(input);
      await database.write(async session => {
        const slot = await readSlot(session, version); requireExpected(slot, expected);
        requireSharedEvidence(slot.state.status === 'prepared');
        requireSharedEvidence((await session.run("DELETE FROM pending_account_create WHERE slot_id=1 AND account_kind=? AND phase='prepared' AND operation_key=? AND command_json=?",
          [expected.kind, expected.command.operationKey, expected.json])).changes === 1);
      });
    },
    /** Caller must first verify the committed result in the authoritative list. */
    async acknowledge(input: SharedCreateCommand): Promise<void> {
      const expected = capture(input);
      await database.write(async session => {
        const slot = await readSlot(session, version); requireExpected(slot, expected);
        requireSharedEvidence(slot.state.status === 'committed');
        requireSharedEvidence((await session.run("DELETE FROM pending_account_create WHERE slot_id=1 AND account_kind=? AND phase='committed' AND operation_key=? AND command_json=?",
          [expected.kind, expected.command.operationKey, expected.json])).changes === 1);
      });
    },
    async manageCash(input: CashLifecycleCommand) {
      const command = prepareCashLifecycle(input);
      return database.write(async session => {
        const slot = await readSlot(session, version);
        requireNoBank(slot);
        requireSharedEvidence(slot.state.status === 'empty');
        const result = await writeCashLifecycleInSession(session, command);
        await readSlot(session, version);
        return result;
      });
    },
    /** Read intent under the same transaction/queue; no partial rows, no mutable balance. */
    list: () => database.write(async session => {
      const { verified } = await readSlot(session, version);
      const balances = new Map(verified.projection.accounts.map(row => [row.accountId, row.balance]));
      return Object.freeze(verified.history.accounts.map(account => {
        const balance = balances.get(account.id);
        requireSharedEvidence(balance);
        const lifecycle = verified.lifecycleSnapshots.get(account.id);
        return Object.freeze({ account, balance,
          paymentModes: lifecycle?.paymentModes ?? verified.bankSnapshots.get(account.id)?.command.paymentModes ?? Object.freeze([]),
          ...(lifecycle ? { bankRevision: lifecycle.revision } : {}) });
      }));
    }),
  });
}

/** Reuse unchanged Cash/Bank command formats and retained evidence rules in
 * the isolated V6 dispatcher. V3–V5 public interfaces remain unchanged. */
export { capture as captureBasicSharedCreateSnapshot, newAdmission as isNewBasicSharedCreateAdmission,
  verifyPending as verifyBasicSharedPending };
