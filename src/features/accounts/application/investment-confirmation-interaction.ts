import { BASIC_INVESTMENT_OPENING_MODEL } from '../../../domain/accounts/investment/basic-opening';
import { validateInvestmentForm } from './investment-form';
import type { createSharedV10AccountRuntime, SharedV10FormContext } from './shared-v10-account-runtime';

// Screen consumers need the existing runtime's narrow public surface, not
// its owner-only initialize/close or raw Bank command entrypoint.
export type V10Runtime = Pick<ReturnType<typeof createSharedV10AccountRuntime>,
  'version' | 'getSnapshot' | 'subscribe' | 'getOverview' | 'readHistory' | 'refresh' | 'attachEditor'>;
export type V10EditorLease = NonNullable<ReturnType<V10Runtime['attachEditor']>>;
type Review = Extract<ReturnType<V10EditorLease['reviewInvestment']>, { status: 'confirmation-required' }>;
type Unavailable = Extract<ReturnType<V10EditorLease['reviewInvestment']>, { status: 'unavailable' }>;
export type InvestmentReviewState = Readonly<{ phase: 'investment-review'; review: Review }> |
  Readonly<{ phase: 'investment-unavailable'; reason: Unavailable['reason'] | 'stale-review' }>;

export function investmentReviewOrigin(form: SharedV10FormContext): string | null {
  return form.kind === 'investment' ? validateInvestmentForm(form.context)?.origin ?? null : null;
}

/** A single sheet review per attached editor. The toolbar asks for a preview
 * only. The final affirmative action consumes the same review before Save;
 * stale, declined, changed-date and detached actions cannot post. */
export function createInvestmentConfirmationInteraction(lease: V10EditorLease, rendered: SharedV10FormContext,
    readContext: () => SharedV10FormContext, canAct: () => boolean) {
  const origin = investmentReviewOrigin(rendered);
  if (origin === null || !lease.isCurrent() || !canAct() || origin !== investmentReviewOrigin(readContext())) return null;
  const result = lease.reviewInvestment(rendered, BASIC_INVESTMENT_OPENING_MODEL);
  if (!lease.isCurrent() || !canAct() || investmentReviewOrigin(readContext()) !== origin) return null;
  let state: InvestmentReviewState | null = result?.status === 'confirmation-required' ?
    Object.freeze({ phase: 'investment-review', review: result }) :
    Object.freeze({ phase: 'investment-unavailable', reason: result?.reason ?? 'stale-review' });
  function current(expected: InvestmentReviewState): boolean {
    return state === expected && lease.isCurrent() && canAct() && investmentReviewOrigin(readContext()) === origin;
  }
  return Object.freeze({
    getSnapshot: () => state,
    dismiss(expected: InvestmentReviewState): boolean {
      if (state !== expected) return false;
      state = null;
      if (expected.phase === 'investment-review') void lease.confirmInvestment(expected.review, false);
      return true;
    },
    async confirm(expected: InvestmentReviewState): Promise<boolean> {
      if (expected.phase !== 'investment-review' || !current(expected)) return false;
      state = null; // Consume before the asynchronous Save; never reuse the review.
      return lease.confirmInvestment(expected.review, true);
    },
  });
}
