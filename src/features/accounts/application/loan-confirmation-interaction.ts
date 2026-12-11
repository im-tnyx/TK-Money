import { BASIC_LOAN_CALCULATION_MODEL } from '../../../domain/accounts/loan/basic-amortization';
import { validateLoanForm } from './loan-form';
import type { createSharedV9AccountRuntime } from './shared-v9-account-runtime';
import type { SharedV10FormContext } from './shared-v10-account-runtime';

export type V9Runtime = ReturnType<typeof createSharedV9AccountRuntime>;
export type V9EditorLease = NonNullable<ReturnType<V9Runtime['attachEditor']>>;
type Review = Extract<ReturnType<V9EditorLease['reviewLoan']>, { status: 'confirmation-required' }>;
type Unavailable = Extract<ReturnType<V9EditorLease['reviewLoan']>, { status: 'unavailable' }>;

export type LoanReviewState = Readonly<{ phase: 'model' }> |
  Readonly<{ phase: 'unavailable'; reason: Unavailable['reason'] | 'stale-review' }> |
  Readonly<{ phase: 'review'; review: Review }>;

export function loanReviewOrigin(form: SharedV10FormContext): string | null {
  return form.kind === 'loan' ? validateLoanForm(form.context)?.origin ?? null : null;
}

/** One sheet interaction per runtime lease. Only the explicit model action
 * asks for a preview; only the final affirmative action invokes Save.
 * Stale native callbacks cannot advance or confirm a replacement body.
 * The runtime independently checks original review identity, origin, date,
 * editor ownership and all financial admission rules. */
export function createLoanConfirmationInteraction(lease: V9EditorLease, rendered: SharedV10FormContext,
    readContext: () => SharedV10FormContext, canAct: () => boolean) {
  const origin = loanReviewOrigin(rendered);
  if (origin === null || !canAct() || origin !== loanReviewOrigin(readContext())) return null;
  let state: LoanReviewState | null = Object.freeze({ phase: 'model' });
  function current(expected: LoanReviewState): boolean {
    return state === expected && lease.isCurrent() && canAct() && loanReviewOrigin(readContext()) === origin;
  }
  return Object.freeze({
    getSnapshot: () => state,
    chooseModel(expected: LoanReviewState): boolean {
      if (expected.phase !== 'model' || !current(expected)) return false;
      const form = readContext();
      if (form.kind !== 'loan') return false;
      const result = lease.reviewLoan(form, BASIC_LOAN_CALCULATION_MODEL);
      if (!current(expected)) return false;
      state = result?.status === 'confirmation-required' ? Object.freeze({ phase: 'review', review: result }) :
        Object.freeze({ phase: 'unavailable', reason: result?.reason ?? 'stale-review' });
      return true;
    },
    dismiss(expected: LoanReviewState): boolean {
      if (state !== expected) return false;
      state = null;
      return true;
    },
    async confirm(expected: LoanReviewState): Promise<boolean> {
      if (expected.phase !== 'review' || !current(expected)) return false;
      state = null; // Consume before the asynchronous Save; never reuse the review.
      return lease.confirmLoan(expected.review, true);
    },
  });
}
