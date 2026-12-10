import { normalizeNewAccountName } from '../../domain/accounts/account-validation';
import type { BankMetadataIntent } from './application/bank-lifecycle-journal';
import type { SharedAccountRow } from './application/shared-account-repository';
import type { SharedRuntimeSnapshot } from './application/shared-account-runtime';

// Admission inspects recovery presence, never decodes a version-specific create command.
export type BankManagementView = Pick<SharedRuntimeSnapshot,
  'status' | 'busy' | 'editor' | 'rows' | 'revision' | 'bankManagement'> &
  Readonly<{ recovery: unknown; bankRecovery?: unknown }>;

export type BankManagementTarget = Readonly<{ row: SharedAccountRow; revision: number }>;

export function hasBankManagementRevision(row: SharedAccountRow): boolean {
  return row.account.type === 'bank' && typeof row.bankRevision === 'number' &&
    Number.isSafeInteger(row.bankRevision) && row.bankRevision >= 0;
}

/** Exact displayed row capability. V3 has neither lifecycle capability nor
 * Bank metadata revisions. Runtime and journal independently verify admission. */
export function isCurrentBankManagementTarget(target: BankManagementTarget, current: BankManagementView): boolean {
  return current.status === 'ready' && !current.busy && !current.recovery && !current.bankRecovery && !current.editor &&
    current.bankManagement !== undefined && current.revision === target.revision &&
    hasBankManagementRevision(target.row) && target.row.account.status === 'active' &&
    current.rows?.includes(target.row) === true;
}

/** Pure UI admission; no identity allocation or write during render. */
export function prepareBankManagementIntent(target: BankManagementTarget, current: BankManagementView,
    kind: 'rename' | 'archive', name: string): BankMetadataIntent | null {
  if (!isCurrentBankManagementTarget(target, current)) return null;
  const { account, balance, bankRevision } = target.row;
  if (bankRevision === undefined || (kind === 'archive' && balance.minorUnits !== 0)) return null;
  const base = { accountId: account.id, expectedRevision: bankRevision };
  try {
    return Object.freeze(kind === 'rename'
      ? { ...base, kind: 'bank.rename' as const, name: normalizeNewAccountName(name) }
      : { ...base, kind: 'bank.archive' as const });
  } catch { return null; }
}
