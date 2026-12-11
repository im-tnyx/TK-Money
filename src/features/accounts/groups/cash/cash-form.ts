import { normalizeNewAccountName } from '../../../../domain/accounts/account-validation';
import { isPostingCurrency, type PostingCurrency } from '../../../../domain/money/currency';
import { parseNewOpeningAmount } from '../../../../domain/money/amount-policy';

/** Snapshot of the active editor, supplied by its eventual composition owner. */
export type CashFormContext = Readonly<{
  group: string | null;
  draft: Readonly<{ name: string; currency: string; openingAmount: string }> | null;
  formRevision: number;
  moneyRevision: number;
  allowedCurrencies: readonly string[];
  /** External editor readiness; excludes this controller's own saving state. */
  interactionReady: boolean;
}>;
export type CashFormOrigin = Readonly<{ formRevision: number; moneyRevision: number; name: string; currency: PostingCurrency; openingAmount: string }>;
export type CashFormValue = Readonly<{ origin: CashFormOrigin; name: string; commandOpeningAmount: string; minorUnits: number }>;
export type CashFormError = 'inactive' | 'unavailable' | 'origin' | 'name' | 'currency' | 'opening-amount' | 'stale';
export type CashFormValidation = Readonly<{ ok: true; value: CashFormValue }> | Readonly<{ ok: false; error: CashFormError }>;

/** Optional editor amount; only exact empty text defaults to zero. No FX or rounding. */
export function validateCashForm(context: CashFormContext): CashFormValidation {
  if (context.group !== 'cash' || !context.draft) return { ok: false, error: 'inactive' };
  if (context.interactionReady !== true) return { ok: false, error: 'unavailable' };
  const { formRevision, moneyRevision } = context;
  if (!Number.isSafeInteger(formRevision) || formRevision < 0 || !Number.isSafeInteger(moneyRevision) || moneyRevision < 0) return { ok: false, error: 'origin' };
  const { name, currency, openingAmount } = context.draft;
  if (!isPostingCurrency(currency) || !context.allowedCurrencies.includes(currency)) return { ok: false, error: 'currency' };
  let canonicalName: string;
  try { canonicalName = normalizeNewAccountName(name); } catch { return { ok: false, error: 'name' }; }
  // Resolve the UI default before the strict financial command boundary.
  // Keep the original text in origin so an edited draft is still stale.
  const commandOpeningAmount = openingAmount === '' ? '0' : openingAmount;
  let minorUnits: number;
  try { minorUnits = parseNewOpeningAmount('cash', currency, commandOpeningAmount).minorUnits; } catch { return { ok: false, error: 'opening-amount' }; }
  const origin = Object.freeze({ formRevision, moneyRevision, name, currency, openingAmount });
  return { ok: true, value: Object.freeze({ origin, name: canonicalName, commandOpeningAmount, minorUnits }) };
}

/** Include raw text, not only revisions, so stale same-form callbacks cannot submit a newer draft. */
export function sameCashFormOrigin(a: CashFormOrigin, b: CashFormOrigin): boolean {
  return a.formRevision === b.formRevision && a.moneyRevision === b.moneyRevision && a.name === b.name &&
    a.currency === b.currency && a.openingAmount === b.openingAmount;
}
