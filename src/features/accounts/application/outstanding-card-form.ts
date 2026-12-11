import { normalizeNewAccountName, requireAccountFields } from '../../../domain/accounts/account-validation';
import { CREDIT_CARD_OUTSTANDING_PAYLOAD_VERSION, captureNewOutstandingCreditCardCreate, validateNewOutstandingCardTerms,
  type CreditCardOutstandingCreateCommand } from '../../../domain/accounts/credit-card/outstanding-create-codec';
import { validateEffectiveDate, validateRecordedAt } from '../../../domain/ledger/financial-date';
import type { PostingCurrency } from '../../../domain/money/currency';
import type { AccountSetupSession } from '../account-setup-session';
import type { CreditCardDraft } from '../credit-card-draft';
import { localCalendarToday } from '../calendar-date-draft';

export type OutstandingCardFormContext = Readonly<{
  group: string | null; draft: CreditCardDraft | null; formRevision: number;
  moneyRevision: number; editRevision: number; allowedCurrencies: readonly string[]; interactionReady: boolean;
}>;
export type OutstandingCardFormValue = Readonly<{
  kind: 'credit-card'; origin: string; name: string; currency: PostingCurrency;
  creditLimit: string; outstandingAmount: string; debtMinorUnits: number; billingDay: number; dueDay: number;
}>;

/** Adapt the actual existing outstanding-first form. The caller must supply
 * current focus/queued edit admission and rotate editRevision on every edit.
 * No confirmation token, observation timestamp, new UI or runtime binding. */
export function outstandingCardFormContext(session: AccountSetupSession, allowedCurrencies: readonly string[],
    editRevision: number, interactionReady: boolean): OutstandingCardFormContext {
  const group = session.group, draft = group === 'credit-card' ? session.drafts['credit-card'] ?? null : null;
  return Object.freeze({ group, draft: draft && Object.freeze({ ...draft }),
    formRevision: session.formRevision, moneyRevision: session.moneyRevisions['credit-card'], editRevision,
    allowedCurrencies: Object.freeze([...allowedCurrencies]),
    interactionReady: interactionReady && group === 'credit-card' && !session.pickerOpen && !session.bankModes.editor &&
      !session.modeMenu && !session.cardDayPicker && !session.calendarDatePicker && !session.currencyChange &&
      !session.moneyInputErrors['credit-card']?.length });
}

export function validateOutstandingCardForm(context: OutstandingCardFormContext): OutstandingCardFormValue | null {
  try {
    const { group, formRevision, moneyRevision, editRevision } = context;
    if (group !== 'credit-card' || context.interactionReady !== true ||
      ![formRevision, moneyRevision, editRevision].every(n => Number.isSafeInteger(n) && n >= 0)) return null;
    const raw = requireAccountFields(context.draft, ['name', 'currency', 'creditLimit', 'outstandingAmount', 'billingDay', 'dueDay']);
    const { creditLimit, outstandingAmount, currency } = raw;
    if (typeof creditLimit !== 'string' || typeof outstandingAmount !== 'string' || typeof currency !== 'string' ||
      !Array.isArray(context.allowedCurrencies) || !context.allowedCurrencies.includes(currency)) return null;
    const name = normalizeNewAccountName(raw.name);
    const checked = validateNewOutstandingCardTerms({ currency, creditLimit, outstandingAmount,
      billingDay: raw.billingDay, dueDay: raw.dueDay });
    const origin = JSON.stringify({ group, formRevision, moneyRevision, editRevision,
      allowedCurrencies: context.allowedCurrencies, name: raw.name, currency, creditLimit, outstandingAmount,
      billingDay: checked.billingDay, dueDay: checked.dueDay });
    return Object.freeze({ kind: 'credit-card', origin, name, currency: checked.creditLimit.currency,
      creditLimit, outstandingAmount, debtMinorUnits: checked.outstanding.minorUnits,
      billingDay: checked.billingDay, dueDay: checked.dueDay });
  } catch { return null; }
}

/** Isolated synthetic identity candidate; caller must recheck live origin
 * before staging. Future dispatcher owns global collision and recovery gates. */
export function createSyntheticOutstandingCardIdentityFactory(clock: () => Date = () => new Date()) {
  let sequence = 0;
  return (value: OutstandingCardFormValue): CreditCardOutstandingCreateCommand => {
    const now = clock(), millis = now.getTime();
    if (!Number.isSafeInteger(millis) || !Number.isSafeInteger(sequence + 1)) throw new Error('Synthetic Card identity unavailable');
    const effectiveDate = validateEffectiveDate(localCalendarToday(now)), recordedAt = validateRecordedAt(now.toISOString());
    const id = 'synthetic-c5d4:credit-card:' + millis + ':' + ++sequence;
    const snapshot = captureNewOutstandingCreditCardCreate({ kind: 'credit-card', payloadVersion: CREDIT_CARD_OUTSTANDING_PAYLOAD_VERSION,
      name: value.name, currency: value.currency, creditLimit: value.creditLimit, outstandingAmount: value.outstandingAmount,
      billingDay: value.billingDay, dueDay: value.dueDay, accountId: 'account:' + id, operationKey: 'create:' + id,
      effectiveDate, opening: value.debtMinorUnits === 0 ? null : { eventId: 'event:' + id, entryId: 'entry:' + id,
        operationKey: 'opening:' + id, recordedAt } });
    if ((snapshot.plan.opening ? -snapshot.plan.opening.entries[0].money.minorUnits : 0) !== value.debtMinorUnits) {
      throw new Error('Invalid Card outstanding amount');
    }
    return snapshot.command;
  };
}
