import { prepareCashLifecycle, type CashLifecycleCommand } from '../../domain/accounts/cash/lifecycle-command';
import type { CashAccountRow } from './application/cash-repository';
import type { CashListSnapshot } from './groups/cash/cash-list-controller';

export type CashManagementTarget = Readonly<{ row: CashAccountRow; revision: number }>;

/** A displayed row is a capability for one verified list revision, not a new read. */
export function isCurrentCashManagementTarget(target: CashManagementTarget, current: CashListSnapshot): boolean {
  return !current.busy && current.read.status === 'ready' && current.revision === target.revision &&
    current.read.model.active.includes(target.row);
}

/** UI admission only. The runtime and serialized journal writer recheck authority. */
export function prepareCashManagementIntent(target: CashManagementTarget, current: CashListSnapshot,
  kind: 'rename' | 'archive', name: string): CashLifecycleCommand | null {
  if (!isCurrentCashManagementTarget(target, current)) return null;
  const { account, balance } = target.row;
  if (kind === 'archive' && balance.minorUnits !== 0) return null;
  const base = { accountId: account.id, expectedName: account.name };
  try {
    return prepareCashLifecycle(kind === 'rename' ? { ...base, kind: 'cash.rename', name } : { ...base, kind: 'cash.archive' });
  } catch { return null; }
}
