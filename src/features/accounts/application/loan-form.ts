import { requireAccountFields } from '../../../domain/accounts/account-validation';
import { captureLoanEnteredTerms, type LoanEnteredTerms } from '../../../domain/accounts/loan/entered-terms';
import type { AccountSetupSession } from '../account-setup-session';
import type { LoanDraft } from '../loan-draft';

export type LoanFormContext = Readonly<{
  group: string | null; draft: LoanDraft | null;
  formRevision: number; moneyRevision: number; editRevision: number;
  allowedCurrencies: readonly string[]; interactionReady: boolean;
}>;
export type LoanFormValue = Readonly<{ kind: 'loan'; origin: string; terms: LoanEnteredTerms }>;

/** Capture the actual retained Loan draft without changing any UI fields.
 * Callers must supply current focus and queued-edit admission, rotating
 * editRevision on each edit. Collapsing More Details never drops values. */
export function loanFormContext(session: AccountSetupSession, allowedCurrencies: readonly string[],
    editRevision: number, interactionReady: boolean): LoanFormContext {
  const group = session.group, draft = group === 'loan' ? session.drafts.loan ?? null : null;
  return Object.freeze({ group, draft: draft && Object.freeze({ ...draft }),
    formRevision: session.formRevision, moneyRevision: session.moneyRevisions.loan, editRevision,
    allowedCurrencies: Object.freeze([...allowedCurrencies]),
    interactionReady: interactionReady && group === 'loan' && !session.pickerOpen && !session.bankModes.editor &&
      !session.modeMenu && !session.cardDayPicker && !session.calendarDatePicker && !session.currencyChange &&
      !session.moneyInputErrors.loan?.length });
}

/** Non-posting form admission. Returning a value does NOT enable Save.
 * Never allocate identities or interpret entered terms as current debt. */
export function validateLoanForm(context: LoanFormContext): LoanFormValue | null {
  try {
    const { group, formRevision, moneyRevision, editRevision, allowedCurrencies } = context;
    if (group !== 'loan' || context.interactionReady !== true ||
        ![formRevision, moneyRevision, editRevision].every(n => Number.isSafeInteger(n) && n >= 0) ||
        !Array.isArray(allowedCurrencies)) return null;
    const raw = requireAccountFields(context.draft, ['name', 'currency', 'principal', 'emiAmount', 'fees', 'otherCharges',
      'interestRate', 'startDate', 'firstEmiDate', 'moreDetailsOpen']);
    const { moreDetailsOpen, ...fields } = raw;
    if (typeof moreDetailsOpen !== 'boolean') return null;
    const terms = captureLoanEnteredTerms(fields);
    if (!allowedCurrencies.includes(terms.currency)) return null;
    const origin = JSON.stringify({ group, formRevision, moneyRevision, editRevision, allowedCurrencies,
      name: raw.name, currency: raw.currency, principal: raw.principal, emiAmount: raw.emiAmount,
      fees: raw.fees, otherCharges: raw.otherCharges, interestRate: raw.interestRate,
      startDate: raw.startDate, firstEmiDate: raw.firstEmiDate, moreDetailsOpen });
    return Object.freeze({ kind: 'loan', origin, terms });
  } catch { return null; }
}
