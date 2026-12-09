import { validateAccount, type Account } from '../account';
import { normalizeAccountName, normalizeNewAccountName, requireAccountFields, validateAccountId } from '../account-validation';
import { validateOperationKey } from '../../ledger/operation-key';
import { validateMoney, type Money } from '../../money/money';
import { prepareBankPaymentModes, type BankModeKind, type BankPaymentMode } from './payment-modes';

// Persisted lifecycle v1 rules. Future policy changes require a new receipt codec.
export const BANK_LIFECYCLE_V1_MODE_LIMITS = Object.freeze({ debitCard: 3, upi: 3, cheque: 1, internetBanking: 1 } as const);

type Intent = Readonly<{ accountId: string; operationKey: string; expectedRevision: number }>;
export type BankLifecycleCommand = Intent & (
  Readonly<{ kind: 'bank.rename'; name: string }> |
  Readonly<{ kind: 'bank.archive' }> |
  Readonly<{ kind: 'bank.mode.add' | 'bank.mode.edit'; mode: BankPaymentMode }> |
  Readonly<{ kind: 'bank.mode.delete'; modeId: string }>
);

export type BankLifecycleSnapshot = Readonly<{
  account: Account; balance: Money; revision: number; paymentModes: readonly BankPaymentMode[];
}>;

export type BankLifecyclePlan =
  Readonly<{ status: 'updated' | 'unchanged'; snapshot: BankLifecycleSnapshot }> |
  Readonly<{ status: 'stale' | 'archived' | 'nonzero-balance' | 'mode-not-found' | 'duplicate-mode' | 'mode-limit' }>;

function revision(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) throw new TypeError('Invalid Bank lifecycle revision');
  return value;
}

/** New-write candidate only. Durable identity allocation, replay and receipt verification belong to a later repository. */
export function prepareBankLifecycle(input: unknown): BankLifecycleCommand {
  if (input === null || typeof input !== 'object' || !Object.hasOwn(input, 'kind')) throw new TypeError('Invalid Bank lifecycle command');
  const kind = (input as Record<string, unknown>).kind;
  const common = ['kind', 'accountId', 'operationKey', 'expectedRevision'];
  const fields = kind === 'bank.rename' ? [...common, 'name']
    : kind === 'bank.archive' ? common
    : kind === 'bank.mode.add' || kind === 'bank.mode.edit' ? [...common, 'mode']
    : kind === 'bank.mode.delete' ? [...common, 'modeId'] : null;
  if (!fields) throw new TypeError('Unsupported Bank lifecycle command');
  const raw = requireAccountFields(input, fields);
  const intent = { accountId: validateAccountId(raw.accountId), operationKey: validateOperationKey(raw.operationKey),
    expectedRevision: revision(raw.expectedRevision) };
  if (kind === 'bank.rename') return Object.freeze({ ...intent, kind, name: normalizeNewAccountName(raw.name) });
  if (kind === 'bank.archive') return Object.freeze({ ...intent, kind });
  if (kind === 'bank.mode.add' || kind === 'bank.mode.edit') {
    const mode = prepareBankPaymentModes([raw.mode])[0];
    return Object.freeze({ ...intent, kind, mode });
  }
  if (kind === 'bank.mode.delete') return Object.freeze({ ...intent, kind, modeId: validateAccountId(raw.modeId) });
  throw new TypeError('Unsupported Bank lifecycle command');
}

function withinModeLimits(modes: readonly BankPaymentMode[]): boolean {
  return Object.entries(BANK_LIFECYCLE_V1_MODE_LIMITS).every(([kind, limit]) => modes.filter(mode => mode.kind === kind).length <= limit);
}

/** Retained metadata is not new-write input. Do not apply the current nickname length cap to existing records. */
function retainedModes(value: unknown): readonly BankPaymentMode[] {
  if (!Array.isArray(value) || value.length > 8) throw new TypeError('Invalid retained Bank modes');
  const ids = new Set<string>();
  const modes = Array.from(value, item => {
    const raw = requireAccountFields(item, ['id', 'name', 'kind']);
    if (typeof raw.kind !== 'string' || !Object.hasOwn(BANK_LIFECYCLE_V1_MODE_LIMITS, raw.kind)) throw new TypeError('Unsupported retained Bank mode');
    const id = validateAccountId(raw.id);
    const name = normalizeAccountName(raw.name);
    if (ids.has(id) || name !== raw.name) throw new Error('Invalid retained Bank mode');
    ids.add(id);
    return Object.freeze({ id, name, kind: raw.kind as BankModeKind });
  });
  if (!withinModeLimits(modes)) throw new Error('Invalid retained Bank mode capacity');
  return Object.freeze(modes);
}

function readSnapshot(value: unknown): BankLifecycleSnapshot {
  const raw = requireAccountFields(value, ['account', 'balance', 'revision', 'paymentModes']);
  const account = validateAccount(raw.account);
  if (account.type !== 'bank') throw new TypeError('Expected Bank account');
  const balance = validateMoney(requireAccountFields(raw.balance, ['currency', 'minorUnits']));
  if (balance.currency !== account.currency || (account.status === 'archived' && balance.minorUnits !== 0)) throw new Error('Invalid Bank balance evidence');
  return Object.freeze({ account, balance, revision: revision(raw.revision), paymentModes: retainedModes(raw.paymentModes) });
}

/** Pure candidate; caller must obtain verified current state and ledger balance in the same serialized write.
 * No persistence, ledger change, identity generation, durable replay or UI activation. */
export function planBankLifecycle(current: unknown, input: unknown): BankLifecyclePlan {
  return applyBankLifecycleV1(current, prepareBankLifecycle(input));
}

/** Internal deterministic transition for a command already validated by new admission or the v1 codec.
 * It is not a public write or recovery boundary. */
export function applyBankLifecycleV1(current: unknown, command: BankLifecycleCommand): BankLifecyclePlan {
  const snapshot = readSnapshot(current);
  if (snapshot.account.id !== command.accountId || snapshot.revision !== command.expectedRevision) return Object.freeze({ status: 'stale' });
  if (snapshot.account.status !== 'active') return Object.freeze({ status: 'archived' });
  const unchanged = (): BankLifecyclePlan => Object.freeze({ status: 'unchanged', snapshot });
  function updated(account: Account, paymentModes: readonly BankPaymentMode[]): BankLifecyclePlan {
    if (snapshot.revision === Number.MAX_SAFE_INTEGER) throw new RangeError('Bank revision exhausted');
    return Object.freeze({ status: 'updated', snapshot: Object.freeze({
      account, balance: snapshot.balance, revision: snapshot.revision + 1, paymentModes: Object.freeze([...paymentModes]),
    }) });
  }
  if (command.kind === 'bank.rename') {
    if (snapshot.account.name === command.name) return unchanged();
    return updated(validateAccount({ ...snapshot.account, name: command.name }), snapshot.paymentModes);
  }
  if (command.kind === 'bank.archive') {
    if (snapshot.balance.minorUnits !== 0) return Object.freeze({ status: 'nonzero-balance' });
    return updated(validateAccount({ ...snapshot.account, status: 'archived' }), snapshot.paymentModes);
  }
  const modes = snapshot.paymentModes;
  if (command.kind === 'bank.mode.add') {
    if (modes.some(mode => mode.id === command.mode.id)) return Object.freeze({ status: 'duplicate-mode' });
    const next = [...modes, command.mode];
    if (!withinModeLimits(next)) return Object.freeze({ status: 'mode-limit' });
    return updated(snapshot.account, next);
  }
  if (command.kind === 'bank.mode.edit') {
    const prior = modes.find(mode => mode.id === command.mode.id);
    if (!prior) return Object.freeze({ status: 'mode-not-found' });
    if (prior.name === command.mode.name && prior.kind === command.mode.kind) return unchanged();
    const next = modes.map(mode => mode.id === prior.id ? command.mode : mode);
    if (!withinModeLimits(next)) return Object.freeze({ status: 'mode-limit' });
    return updated(snapshot.account, next);
  }
  if (command.kind === 'bank.mode.delete') {
    const next = modes.filter(mode => mode.id !== command.modeId);
    if (next.length === modes.length) return Object.freeze({ status: 'mode-not-found' });
    return updated(snapshot.account, next);
  }
  throw new TypeError('Unsupported Bank lifecycle command');
}
