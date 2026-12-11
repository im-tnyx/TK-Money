import { normalizeAccountName, requireAccountFields, validateAccountId } from '../account-validation';
import { validateOperationKey } from '../../ledger/operation-key';
import { BANK_LIFECYCLE_V1_MODE_LIMITS, prepareBankLifecycle, type BankLifecycleCommand } from './lifecycle-command';
import type { BankModeKind } from './payment-modes';

export const BANK_LIFECYCLE_PAYLOAD_VERSION = 1;
export type BankLifecycleCommandSnapshot = Readonly<{ command: BankLifecycleCommand; json: string }>;

function v1Name(value: unknown): string {
  const name = normalizeAccountName(value);
  if (name.length > 30) throw new TypeError('Invalid Bank lifecycle v1 name');
  return name;
}

/** Frozen structural encoding. New raw-input admission is separate. A decoded
 * command never proves that the operation was authorized, executed or persisted. */
export function captureBankLifecycleSnapshot(input: unknown): BankLifecycleCommandSnapshot {
  if (input === null || typeof input !== 'object' || !Object.hasOwn(input, 'kind')) throw new TypeError('Invalid Bank lifecycle v1 command');
  const kind = (input as Record<string, unknown>).kind;
  const common = ['kind', 'accountId', 'operationKey', 'expectedRevision'];
  const fields = kind === 'bank.rename' ? [...common, 'name']
    : kind === 'bank.archive' ? common
    : kind === 'bank.mode.add' || kind === 'bank.mode.edit' ? [...common, 'mode']
    : kind === 'bank.mode.delete' ? [...common, 'modeId'] : null;
  if (!fields) throw new TypeError('Unsupported Bank lifecycle v1 kind');
  const raw = requireAccountFields(input, fields);
  const revision = raw.expectedRevision;
  if (typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0) throw new TypeError('Invalid Bank lifecycle v1 revision');
  const base = { accountId: validateAccountId(raw.accountId), operationKey: validateOperationKey(raw.operationKey), expectedRevision: revision === 0 ? 0 : revision };
  let command: BankLifecycleCommand;
  if (kind === 'bank.rename') command = Object.freeze({ ...base, kind, name: v1Name(raw.name) });
  else if (kind === 'bank.archive') command = Object.freeze({ ...base, kind });
  else if (kind === 'bank.mode.delete') command = Object.freeze({ ...base, kind, modeId: validateAccountId(raw.modeId) });
  else if (kind === 'bank.mode.add' || kind === 'bank.mode.edit') {
    const mode = requireAccountFields(raw.mode, ['id', 'kind', 'name']);
    if (typeof mode.kind !== 'string' || !Object.hasOwn(BANK_LIFECYCLE_V1_MODE_LIMITS, mode.kind)) throw new TypeError('Invalid Bank lifecycle v1 mode kind');
    command = Object.freeze({ ...base, kind, mode: Object.freeze({ id: validateAccountId(mode.id), name: v1Name(mode.name), kind: mode.kind as BankModeKind }) });
  } else throw new TypeError('Unsupported Bank lifecycle v1 kind');
  return Object.freeze({ command, json: JSON.stringify(command) });
}

export function captureNewBankLifecycle(input: unknown): BankLifecycleCommandSnapshot {
  return captureBankLifecycleSnapshot(prepareBankLifecycle(input));
}

export function decodeBankLifecycleSnapshot(version: unknown, json: unknown): BankLifecycleCommandSnapshot {
  if (version !== BANK_LIFECYCLE_PAYLOAD_VERSION || typeof json !== 'string') throw new TypeError('Unsupported Bank lifecycle receipt');
  const snapshot = captureBankLifecycleSnapshot(JSON.parse(json));
  if (snapshot.json !== json) throw new Error('Noncanonical Bank lifecycle command');
  return snapshot;
}
