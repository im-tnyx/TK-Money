import { normalizeNewAccountName } from '../../domain/accounts/account-validation';
import { BANK_MODE_TYPES, type BankModeKind } from '../../domain/accounts/bank/payment-modes';
import type { BankPaymentModeIntent } from './application/bank-lifecycle-journal';
import type { SharedAccountHistory } from './application/account-history';
import type { SharedRuntimeSnapshot } from './application/shared-account-runtime';
import { isCurrentBankManagementTarget, type BankManagementTarget } from './bank-management-intent';

export type SavedModeAction = Readonly<{ kind: 'add'; name: string; modeKind: BankModeKind }> |
  Readonly<{ kind: 'edit'; modeId: string; name: string; modeKind: BankModeKind }> |
  Readonly<{ kind: 'delete'; modeId: string }>;

/** History comes from a separate verified read. Match its exact metadata and
 * both revisions to the displayed runtime row before capturing that row. */
export function getSavedBankModeTarget(history: SharedAccountHistory, current: SharedRuntimeSnapshot,
    displayedRevision: number): BankManagementTarget | null {
  const row = current.rows?.find(item => item.account.id === history.account.id);
  if (!row || row.bankRevision !== history.bankRevision ||
      JSON.stringify(row.account) !== JSON.stringify(history.account) ||
      JSON.stringify(row.balance) !== JSON.stringify(history.balance) ||
      JSON.stringify(row.paymentModes) !== JSON.stringify(history.paymentModes)) return null;
  const target = { row, revision: displayedRevision };
  return isCurrentBankManagementTarget(target, current) ? Object.freeze(target) : null;
}

/** Never use draft numeric indexes as durable IDs. Capacity is evaluated
 * against the verified current modes, excluding the exact edited mode only. */
export function prepareSavedBankModeIntent(target: BankManagementTarget, current: SharedRuntimeSnapshot,
    action: SavedModeAction): BankPaymentModeIntent | null {
  if (!isCurrentBankManagementTarget(target, current)) return null;
  const { account, bankRevision, paymentModes } = target.row;
  if (bankRevision === undefined) return null;
  if (action.kind !== 'add' && !paymentModes.some(mode => mode.id === action.modeId)) return null;
  const base = { accountId: account.id, expectedRevision: bankRevision };
  if (action.kind === 'delete') return Object.freeze({ ...base, kind: 'bank.mode.delete', modeId: action.modeId });
  const choice = BANK_MODE_TYPES.find(item => item.kind === action.modeKind);
  if (!choice || paymentModes.filter(mode => mode.kind === action.modeKind &&
      (action.kind !== 'edit' || mode.id !== action.modeId)).length >= choice.limit) return null;
  try {
    const name = normalizeNewAccountName(action.name);
    const mode = { name, kind: choice.kind };
    return action.kind === 'add'
      ? Object.freeze({ ...base, kind: 'bank.mode.add' as const, mode: Object.freeze(mode) })
      : Object.freeze({ ...base, kind: 'bank.mode.edit' as const, mode: Object.freeze({ ...mode, id: action.modeId }) });
  } catch { return null; }
}
