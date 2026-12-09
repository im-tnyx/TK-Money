import { applyBankLifecycleV1, type BankLifecycleCommand, type BankLifecycleSnapshot } from '../../domain/accounts/bank/lifecycle-command';
import { BANK_LIFECYCLE_PAYLOAD_VERSION, captureBankLifecycleSnapshot, captureNewBankLifecycle, type BankLifecycleCommandSnapshot } from '../../domain/accounts/bank/lifecycle-codec';
import type { createSqliteDatabase, ReadSession, SqliteValue, WriteSession } from '../sqlite/database';
import { loadVerifiedBankLifecycleHistory, requireSharedEvidence } from './shared-storage-evidence';
import type { BankLifecycleReceipt } from './bank-lifecycle-replay';

type Database = ReturnType<typeof createSqliteDatabase>;
type Verified = Awaited<ReturnType<typeof loadVerifiedBankLifecycleHistory>>;
type Committed = Readonly<{ status: 'committed'; receipt: BankLifecycleReceipt; replayed: boolean }>;
type Blocked = Readonly<{ status: 'key-conflict' | 'not-found' | 'invalid-command' | 'stale' | 'archived' |
  'nonzero-balance' | 'mode-not-found' | 'duplicate-mode' | 'mode-limit' }>;
export type BankLifecycleWriteResult = Committed | Blocked;
export type BankLifecycleInspection = Committed | Readonly<{ status: 'not-recorded' | 'key-conflict' }>;

async function one(session: WriteSession, sql: string, params: readonly SqliteValue[]): Promise<void> {
  requireSharedEvidence((await session.run(sql, params)).changes === 1);
}

/** Only the verified before-state and a validated updated plan reach this
 * helper. Never replace original creation evidence or surviving mode rows. */
async function writeChange(session: WriteSession, before: BankLifecycleSnapshot, command: BankLifecycleCommand): Promise<void> {
  const account = before.account;
  const where = " WHERE id=? AND type='bank' AND status='active' AND name=? AND currency=?";
  const keys = [account.id, account.name, account.currency];
  if (command.kind === 'bank.rename') {
    await one(session, 'UPDATE accounts SET name=?' + where, [command.name, ...keys]);
    return;
  }
  if (command.kind === 'bank.archive') {
    await one(session, "UPDATE accounts SET status='archived'" + where, keys);
    return;
  }
  const modes = before.paymentModes;
  if (command.kind === 'bank.mode.add') {
    const mode = command.mode;
    await one(session, 'INSERT INTO bank_payment_modes(mode_id,account_id,owner_type,kind,nickname,position) VALUES (?,?,?,?,?,?)',
      [mode.id, account.id, 'bank', mode.kind, mode.name, modes.length]);
    return;
  }
  const targetId = command.kind === 'bank.mode.edit' ? command.mode.id :
    command.kind === 'bank.mode.delete' ? command.modeId : null;
  requireSharedEvidence(targetId !== null);
  const position = modes.findIndex(mode => mode.id === targetId);
  requireSharedEvidence(position >= 0);
  const target = modes[position];
  const predicate = " WHERE mode_id=? AND account_id=? AND owner_type='bank' AND position=? AND kind=? AND nickname=?";
  if (command.kind === 'bank.mode.edit') {
    await one(session, 'UPDATE bank_payment_modes SET kind=?,nickname=?' + predicate,
      [command.mode.kind, command.mode.name, target.id, account.id, position, target.kind, target.name]);
  } else {
    await one(session, 'DELETE FROM bank_payment_modes' + predicate, [target.id, account.id, position, target.kind, target.name]);
    for (let i = position + 1; i < modes.length; i++) {
      const mode = modes[i];
      await one(session, 'UPDATE bank_payment_modes SET position=?' + predicate, [i - 1, mode.id, account.id, i, mode.kind, mode.name]);
    }
  }
}

function inspectCaptured(verified: Verified, key: string, json: string): BankLifecycleInspection {
  const prior = verified.lifecycleReceipts.get(key);
  if (prior) return prior.captured.json === json
    ? Object.freeze({ status: 'committed', receipt: prior, replayed: true })
    : Object.freeze({ status: 'key-conflict' });
  return Object.freeze({ status: verified.reservedKeys.has(key) ? 'key-conflict' : 'not-recorded' });
}

/** C3f3 isolated synthetic candidate. One manager, one serialized transaction.
 * No auto retry after uncertain commit. Caller retains the exact command and
 * explicitly inspects it after re-establishing an exclusive verified owner.
 * No UI/native binding or financial posting is admitted by this repository. */
export function createIsolatedBankLifecycleRepository(database: Database) {
  return Object.freeze({
    list: (): Promise<readonly BankLifecycleSnapshot[]> => database.write(async session => {
      const verified = await loadVerifiedBankLifecycleHistory(session);
      return Object.freeze([...verified.lifecycleSnapshots.values()]);
    }),
    inspect(input: unknown): Promise<BankLifecycleInspection> {
      const captured = captureBankLifecycleSnapshot(input);
      return database.write(async session => inspectCaptured(await loadVerifiedBankLifecycleHistory(session),
        captured.command.operationKey, captured.json));
    },
    manage(input: unknown): Promise<BankLifecycleWriteResult> {
      // Freeze before the first await. Retained receipt matching is independent
      // of new raw input limits, but unrecorded operations must pass admission.
      const captured = captureBankLifecycleSnapshot(input);
      let admitted = false;
      try { admitted = captureNewBankLifecycle(input).json === captured.json; } catch { /* not a new-write candidate */ }
      return database.write(async session => {
        const verified = await loadVerifiedBankLifecycleHistory(session);
        return executeBankLifecycleInSession(session, verified, captured, admitted, loadVerifiedBankLifecycleHistory);
      });
    },
  });
}

/** Trusted transaction helper: caller has verified the exact journal admission.
 * V4 and V5 reuse identical metadata and immutable receipt writes. */
export async function executeBankLifecycleInSession(session: WriteSession, verified: Verified,
    captured: BankLifecycleCommandSnapshot, admitted: boolean, reload: (session: ReadSession) => Promise<Verified>): Promise<BankLifecycleWriteResult> {
  const command = captured.command;
  const prior = inspectCaptured(verified, command.operationKey, captured.json);
  if (prior.status === 'committed') return prior;
  if (prior.status === 'key-conflict') return Object.freeze({ status: 'key-conflict' });
  if (!admitted) return Object.freeze({ status: 'invalid-command' });
  const before = verified.lifecycleSnapshots.get(command.accountId);
  if (!before) return Object.freeze({ status: 'not-found' });
  const result = applyBankLifecycleV1(before, command);
  if (result.status !== 'updated' && result.status !== 'unchanged') return Object.freeze({ status: result.status });
  if (command.kind === 'bank.mode.add' && verified.modeOwners.has(command.mode.id)) return Object.freeze({ status: 'duplicate-mode' });
  const sequence = [...verified.lifecycleReceipts.values()].filter(receipt =>
    receipt.captured.command.accountId === command.accountId).length + 1;
  if (result.status === 'updated') await writeChange(session, before, command);
  await one(session, 'INSERT INTO bank_lifecycle_operations(operation_key,account_id,owner_type,sequence,payload_version,command_kind,command_json,expected_revision,result_revision,outcome) VALUES (?,?,?,?,?,?,?,?,?,?)',
    [command.operationKey, command.accountId, 'bank', sequence, BANK_LIFECYCLE_PAYLOAD_VERSION, command.kind, captured.json,
      command.expectedRevision, result.snapshot.revision, result.status]);
  const checked = await reload(session);
  const receipt = checked.lifecycleReceipts.get(command.operationKey);
  requireSharedEvidence(receipt && receipt.captured.json === captured.json && receipt.sequence === sequence &&
    receipt.outcome === result.status && receipt.snapshot.revision === result.snapshot.revision);
  return Object.freeze({ status: 'committed', receipt, replayed: false });
}
