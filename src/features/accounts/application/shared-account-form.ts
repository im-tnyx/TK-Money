import { normalizeNewAccountName, requireAccountFields } from '../../../domain/accounts/account-validation';
import { prepareBankPaymentModes } from '../../../domain/accounts/bank/payment-modes';
import { isPostingCurrency, type PostingCurrency } from '../../../domain/money/currency';
import { parseNewOpeningAmount } from '../../../domain/money/amount-policy';
import type { AccountSetupSession } from '../account-setup-session';
import type { BankMode } from '../bank-payment-mode-draft';

export type SharedFormContext = Readonly<{
  group: string | null;
  draft: Readonly<{ name: string; currency: string; openingAmount: string }> | null;
  appliedModes: readonly BankMode[];
  formRevision: number; moneyRevision: number; editRevision: number;
  allowedCurrencies: readonly string[];
  interactionReady: boolean;
}>;
export type SharedFormValue = Readonly<{
  kind: 'cash' | 'bank'; origin: string; name: string; currency: PostingCurrency;
  commandOpeningAmount: string; minorUnits: number; appliedModes: readonly BankMode[];
}>;

/** Adapt the real retained setup draft. Only applied modes enter Save; an
 * unfinished overlay, queued edit or rejected monetary edit must not post. */
export function sharedFormContext(session: AccountSetupSession, allowedCurrencies: readonly string[],
    editRevision: number, interactionReady: boolean): SharedFormContext {
  const group = session.group;
  const admitted = group === 'cash' || group === 'bank';
  const draft = admitted ? session.drafts[group] ?? null : null;
  return Object.freeze({
    group, draft: draft && Object.freeze({ ...draft }),
    appliedModes: Object.freeze(group === 'bank' ? session.bankModes.items.map(mode => Object.freeze({ ...mode })) : []),
    formRevision: session.formRevision, moneyRevision: group === null ? 0 : session.moneyRevisions[group], editRevision,
    allowedCurrencies: Object.freeze([...allowedCurrencies]),
    interactionReady: interactionReady && admitted && !session.pickerOpen && !session.bankModes.editor && !session.modeMenu &&
      !session.cardDayPicker && !session.calendarDatePicker && !session.currencyChange && !session.moneyInputErrors[group]?.length,
  });
}

/** Raw revisions/text/order remain part of the origin, even if two drafts
 * produce the same normalized financial payload. No generated identity here. */
export function validateSharedForm(context: SharedFormContext): SharedFormValue | null {
  try {
    const { group, draft, formRevision, moneyRevision, editRevision } = context;
    if ((group !== 'cash' && group !== 'bank') || !draft || context.interactionReady !== true) return null;
    if (![formRevision, moneyRevision, editRevision].every(n => Number.isSafeInteger(n) && n >= 0)) return null;
    const { name, currency, openingAmount } = draft;
    if (!isPostingCurrency(currency) || !context.allowedCurrencies.includes(currency)) return null;
    const normalizedName = normalizeNewAccountName(name);
    const commandOpeningAmount = openingAmount === '' ? '0' : openingAmount;
    const minorUnits = parseNewOpeningAmount(group, currency, commandOpeningAmount).minorUnits;
    if (!Array.isArray(context.appliedModes) || (group === 'cash' && context.appliedModes.length !== 0)) return null;
    const rawModes = context.appliedModes.map(mode => {
      const raw = requireAccountFields(mode, ['id', 'name', 'kind']);
      if (typeof raw.id !== 'number' || !Number.isSafeInteger(raw.id) || raw.id <= 0) throw new TypeError('Invalid draft mode ID');
      return { id: raw.id, name: raw.name, kind: raw.kind };
    });
    const normalized = prepareBankPaymentModes(rawModes.map(mode => ({ id: 'draft:' + mode.id, name: mode.name, kind: mode.kind })));
    const appliedModes = Object.freeze(normalized.map((mode, index) => Object.freeze({
      id: rawModes[index].id, name: mode.name, kind: mode.kind,
    })));
    const origin = JSON.stringify({ group, formRevision, moneyRevision, editRevision, name, currency, openingAmount, modes: rawModes });
    return Object.freeze({ kind: group, origin, name: normalizedName, currency, commandOpeningAmount, minorUnits, appliedModes });
  } catch { return null; }
}
