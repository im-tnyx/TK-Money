import type { AccountDetailModel, LoanDetailModel } from './account-detail-model';
import { buildPostedMovementMonths, type AccountMonthMovement } from './account-monthly-history';

type Scheduled = LoanDetailModel['schedule'][number];
export type LoanMonthMovement = AccountMonthMovement;
export type LoanMonthCard = Readonly<{ month: string; label: string;
  scheduled: readonly Scheduled[]; posted: readonly LoanMonthMovement[] }>;
type MonthGroup = { month: string; label: string; scheduled: Scheduled[]; posted: LoanMonthMovement[] };

/** Group already verified read projections by civil month. No payment matching,
 * inferred fees, money arithmetic, clock or ledger writes. */
export function buildLoanMonthlyCards(schedule: LoanDetailModel['schedule'], days: AccountDetailModel['days']): readonly LoanMonthCard[] {
  const groups = new Map<string, MonthGroup>();
  const label = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  function group(date: string): MonthGroup {
    const month = date.slice(0, 7);
    const existing = groups.get(month);
    if (existing) return existing;
    const created: MonthGroup = { month, label: label.format(new Date(month + '-01T00:00:00Z')), scheduled: [], posted: [] };
    groups.set(month, created);
    return created;
  }
  for (const item of schedule) group(item.date).scheduled.push(item);
  for (const month of buildPostedMovementMonths(days)) for (const row of month.posted) group(row.date).posted.push(row);
  return Object.freeze([...groups.values()].sort((a, b) => a.month.localeCompare(b.month)).map(month => Object.freeze({
    ...month, scheduled: Object.freeze(month.scheduled), posted: Object.freeze(month.posted),
  })));
}

/** Recorded transaction months are newest first. Schedule-only months keep
 * their due-date order. Never reorder rows or change the chronological model
 * used to choose the nearest upcoming installments. */
export function orderLoanMonthlyCardsForDisplay(months: readonly LoanMonthCard[]): readonly LoanMonthCard[] {
  const recorded = months.filter(month => month.posted.length > 0).sort((a, b) => b.month.localeCompare(a.month));
  const scheduled = months.filter(month => month.posted.length === 0).sort((a, b) => a.month.localeCompare(b.month));
  return Object.freeze([...recorded, ...scheduled]);
}

/** Keep the most recent recorded month plus up to three upcoming schedule months.
 * View All exposes the full set, including months with only recorded movements. */
export function previewLoanMonthlyCards(months: readonly LoanMonthCard[]): readonly LoanMonthCard[] {
  const latestPosted = months.filter(month => month.posted.length > 0).at(-1);
  const upcoming = months.filter(month => month.scheduled.some(item => !item.throughConfirmation)).slice(0, 3);
  const selected = new Set(upcoming.map(month => month.month));
  if (latestPosted) selected.add(latestPosted.month);
  return months.filter(month => selected.has(month.month));
}
