import { applyBankLifecycleV1, type BankLifecycleSnapshot } from '../../domain/accounts/bank/lifecycle-command';
import { decodeBankLifecycleSnapshot, type BankLifecycleCommandSnapshot } from '../../domain/accounts/bank/lifecycle-codec';
import type { BankCreateSnapshot } from '../../domain/accounts/bank/create-codec';
import type { Money } from '../../domain/money/money';

export type BankLifecycleOperationRow = Readonly<{
  operation_key: string; account_id: string; owner_type: string; sequence: number; payload_version: number;
  command_kind: string; command_json: string; expected_revision: number; result_revision: number; outcome: string;
}>;

export type BankLifecycleReceipt = Readonly<{
  captured: BankLifecycleCommandSnapshot; sequence: number; outcome: 'updated' | 'unchanged'; snapshot: BankLifecycleSnapshot;
}>;

function requireReplay(value: unknown): asserts value {
  if (!value) throw new Error('Bank lifecycle evidence inconsistent');
}

/** Reconstruct one account from immutable creation and ordered receipts. The
 * enclosing verifier supplies a ledger-derived balance and checks all materialized
 * rows and the global historical identity registry against this reconstruction.
 * C3f3 admits opening-only Bank histories; later posting requires a separately
 * approved historical balance proof for archive replay. */
export function replayBankLifecycle(
  original: BankCreateSnapshot, balance: Money, rows: readonly BankLifecycleOperationRow[],
  reservedKeys: Set<string>, modeOwners: Map<string, string>, receipts: Map<string, BankLifecycleReceipt>,
): BankLifecycleSnapshot {
  const accountId = original.command.accountId;
  for (const mode of original.command.paymentModes) {
    requireReplay(!modeOwners.has(mode.id));
    modeOwners.set(mode.id, accountId);
  }
  let snapshot: BankLifecycleSnapshot = Object.freeze({ account: original.plan.account, balance,
    revision: 0, paymentModes: original.command.paymentModes });
  for (const [index, row] of rows.entries()) {
    const captured = decodeBankLifecycleSnapshot(row.payload_version, row.command_json);
    const command = captured.command;
    requireReplay(row.owner_type === 'bank' && row.account_id === accountId && command.accountId === accountId &&
      row.sequence === index + 1 && row.operation_key === command.operationKey && row.command_kind === command.kind &&
      row.expected_revision === command.expectedRevision && row.expected_revision === snapshot.revision &&
      !reservedKeys.has(command.operationKey));
    if (command.kind === 'bank.mode.add') requireReplay(!modeOwners.has(command.mode.id));
    const result = applyBankLifecycleV1(snapshot, command);
    requireReplay((result.status === 'updated' || result.status === 'unchanged') && result.status === row.outcome);
    requireReplay(result.snapshot.revision === row.result_revision);
    if (command.kind === 'bank.mode.add') {
      requireReplay(result.status === 'updated');
      modeOwners.set(command.mode.id, accountId);
    }
    snapshot = result.snapshot;
    reservedKeys.add(command.operationKey);
    receipts.set(command.operationKey, Object.freeze({ captured, sequence: row.sequence, outcome: result.status, snapshot }));
  }
  return snapshot;
}
