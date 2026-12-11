import type { AccountDetailModel } from './account-detail-model';

export type AccountMonthMovement = AccountDetailModel['days'][number]['rows'][number] & Readonly<{ date: string }>;
export type PostedMovementMonth = Readonly<{ month: string; label: string; posted: readonly AccountMonthMovement[] }>;
type MutableMonth = { month: string; label: string; posted: AccountMonthMovement[] };

/** Group verified read-projection movements by stored civil month. Preserve
 * identity, labels, signed amounts, times and source row order. No arithmetic,
 * inferred transactions, posting authority or clock-dependent behavior. */
export function buildPostedMovementMonths(days: AccountDetailModel['days']): readonly PostedMovementMonth[] {
  const groups = new Map<string, MutableMonth>();
  const label = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  for (const day of days) for (const row of day.rows) {
    const month = day.date.slice(0, 7);
    let group = groups.get(month);
    if (!group) {
      group = { month, label: label.format(new Date(month + '-01T00:00:00Z')), posted: [] };
      groups.set(month, group);
    }
    group.posted.push({ ...row, date: day.date });
  }
  return Object.freeze([...groups.values()].sort((a, b) => a.month.localeCompare(b.month)).map(month => Object.freeze({
    ...month, posted: Object.freeze(month.posted),
  })));
}
