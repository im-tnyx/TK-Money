import { requireAccountFields } from '../../../domain/accounts/account-validation';
import { captureInvestmentEnteredTerms, type InvestmentEnteredTerms } from '../../../domain/accounts/investment/entered-terms';
import type { AccountSetupSession } from '../account-setup-session';
import type { InvestmentDraft } from '../investment-draft';

export type InvestmentFormContext = Readonly<{
  group: string | null; draft: InvestmentDraft | null;
  formRevision: number; moneyRevision: number; editRevision: number;
  allowedCurrencies: readonly string[]; interactionReady: boolean;
}>;
export type InvestmentFormValue = Readonly<{ kind: 'investment'; origin: string; terms: InvestmentEnteredTerms }>;

/** Adapt the existing retained form. Callers supply live interaction
 * admission and rotate editRevision on every edit. No identity or writer. */
export function investmentFormContext(session: AccountSetupSession, allowedCurrencies: readonly string[],
    editRevision: number, interactionReady: boolean): InvestmentFormContext {
  const group = session.group, draft = group === 'investment' ? session.drafts.investment ?? null : null;
  return Object.freeze({ group, draft: draft && Object.freeze({ ...draft }),
    formRevision: session.formRevision, moneyRevision: session.moneyRevisions.investment, editRevision,
    allowedCurrencies: Object.freeze([...allowedCurrencies]),
    interactionReady: interactionReady && group === 'investment' && !session.pickerOpen && !session.bankModes.editor &&
      !session.modeMenu && !session.cardDayPicker && !session.calendarDatePicker && !session.currencyChange &&
      !session.moneyInputErrors.investment?.length });
}

/** Pure entered-term validation. Preserve exact raw form text/revisions for
 * future origin checks, even if normalized values are identical. This
 * value alone cannot admit financial Save. V10 must confirm exact live terms. */
export function validateInvestmentForm(context: InvestmentFormContext): InvestmentFormValue | null {
  try {
    const { group, formRevision, moneyRevision, editRevision, allowedCurrencies } = context;
    if (group !== 'investment' || context.interactionReady !== true ||
        ![formRevision, moneyRevision, editRevision].every(n => Number.isSafeInteger(n) && n >= 0) ||
        !Array.isArray(allowedCurrencies)) return null;
    const raw = requireAccountFields(context.draft, ['name', 'currency', 'amount', 'startDate', 'tenure']);
    const terms = captureInvestmentEnteredTerms(raw);
    if (!allowedCurrencies.includes(terms.currency)) return null;
    const origin = JSON.stringify({ group, formRevision, moneyRevision, editRevision, allowedCurrencies,
      name: raw.name, currency: raw.currency, amount: raw.amount, startDate: raw.startDate, tenure: raw.tenure });
    return Object.freeze({ kind: 'investment', origin, terms });
  } catch { return null; }
}
