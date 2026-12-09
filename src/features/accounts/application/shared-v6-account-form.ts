import { normalizeNewAccountName, requireAccountFields } from '../../../domain/accounts/account-validation';
import { captureNewCreditCardCreate } from '../../../domain/accounts/credit-card/create-codec';
import type { CreditCardCreateCommand } from '../../../domain/accounts/credit-card/create-command';
import { isPostingCurrency, type PostingCurrency } from '../../../domain/money/currency';
import { isAccountAmountDraft, accountAmountLimits } from '../../../domain/money/amount-policy';
import { parseMoney } from '../../../domain/money/parser';
import { validateEffectiveDate, validateRecordedAt } from '../../../domain/ledger/financial-date';
import type { AccountSetupSession } from '../account-setup-session';
import type { CurrencyCode } from '../../../shared/currency/currency-catalog';
import { localCalendarToday } from '../calendar-date-draft';
import { sharedFormContext, validateSharedForm, type SharedFormContext, type SharedFormValue } from './shared-account-form';

/** Retained v3 synthetic manual-availability form only. The approved live
 * outstanding-first draft is intentionally not mapped to this contract. */
export type RetainedV3CreditCardDraft = Readonly<{
  name: string; currency: CurrencyCode; availableLimit: string; creditLimit: string;
  billingDay: number; dueDay: number;
}>;

/** Historical fixture confirmation, not a field on the current Card draft. Caller rotates editRevision on every edit,
 * including rejected/restored values and debt input, and drops old tokens.
 * Explicitly confirm zero or a nonnegative debt
 * and the manually observed available limit on the same raw form origin. */
export type CreditCardOpeningConfirmation = Readonly<{
  origin: string; confirmedOpeningDebt: string; observedAt: string;
}>;
export type CreditCardFormContext = Readonly<{
  group: string | null; draft: RetainedV3CreditCardDraft | null;
  formRevision: number; moneyRevision: number; editRevision: number;
  allowedCurrencies: readonly string[]; interactionReady: boolean;
  confirmation: CreditCardOpeningConfirmation | null;
}>;
export type SharedV6FormContext = Readonly<{ kind: 'basic'; context: SharedFormContext }> |
  Readonly<{ kind: 'credit-card'; context: CreditCardFormContext }>;
export type CreditCardFormValue = Readonly<{
  kind: 'credit-card'; origin: string; name: string; currency: PostingCurrency;
  creditLimit: string; availableLimit: string; billingDay: number; dueDay: number;
  confirmedOpeningDebt: string; debtMinorUnits: number; observedAt: string;
}>;
export type SharedV6FormValue = SharedFormValue | CreditCardFormValue;

export function retainedV3CreditCardFormContext(session: AccountSetupSession, allowedCurrencies: readonly string[],
    editRevision: number, interactionReady: boolean, retainedDraft: RetainedV3CreditCardDraft | null,
    confirmation: CreditCardOpeningConfirmation | null = null): CreditCardFormContext {
  const group = session.group;
  const draft = group === 'credit-card' ? retainedDraft : null;
  return Object.freeze({ group, draft: draft && Object.freeze({ ...draft }),
    formRevision: session.formRevision, moneyRevision: session.moneyRevisions['credit-card'], editRevision,
    allowedCurrencies: Object.freeze([...allowedCurrencies]), confirmation: confirmation && Object.freeze({ ...confirmation }),
    interactionReady: interactionReady && group === 'credit-card' && !session.pickerOpen && !session.bankModes.editor &&
      !session.modeMenu && !session.cardDayPicker && !session.calendarDatePicker && !session.currencyChange &&
      !session.moneyInputErrors['credit-card']?.length });
}
export function sharedV6FormContext(session: AccountSetupSession, currencies: readonly string[], editRevision: number,
    ready: boolean): SharedV6FormContext {
  // New outstanding-first Card Save needs its own versioned evidence contract.
  // Do not fabricate a manual observation from calculated availability.
  return session.group === 'credit-card'
    ? Object.freeze({ kind: 'credit-card', context: retainedV3CreditCardFormContext(session, currencies, editRevision, false, null) })
    : Object.freeze({ kind: 'basic', context: sharedFormContext(session, currencies, editRevision, ready) });
}

function requireForm(condition: unknown): asserts condition {
  if (!condition) throw new Error('Invalid Credit Card confirmation');
}
function magnitude(currency: PostingCurrency, raw: unknown): number {
  requireForm(isAccountAmountDraft(currency, raw));
  const amount = parseMoney(currency, raw);
  requireForm(amount.minorUnits >= 0 && amount.minorUnits <= accountAmountLimits(currency).openingMagnitude);
  return amount.minorUnits;
}
function readDraft(context: CreditCardFormContext) {
  const { group, formRevision, moneyRevision, editRevision } = context;
  requireForm(group === 'credit-card' && context.interactionReady === true &&
    [formRevision, moneyRevision, editRevision].every(n => Number.isSafeInteger(n) && n >= 0));
  const raw = requireAccountFields(context.draft, ['name','currency','creditLimit','availableLimit','billingDay','dueDay']);
  const { currency, creditLimit, availableLimit, billingDay, dueDay } = raw;
  requireForm(isPostingCurrency(currency) && context.allowedCurrencies.includes(currency));
  const name = normalizeNewAccountName(raw.name);
  requireForm(typeof creditLimit === 'string' && typeof availableLimit === 'string');
  const limit = magnitude(currency, creditLimit);
  requireForm(limit > 0 && magnitude(currency, availableLimit) <= limit);
  requireForm(typeof billingDay === 'number' && Number.isInteger(billingDay) && billingDay >= 1 && billingDay <= 31 &&
    typeof dueDay === 'number' && Number.isInteger(dueDay) && dueDay >= 1 && dueDay <= 31);
  const origin = JSON.stringify({ group, formRevision, moneyRevision, editRevision, name: raw.name, currency,
    creditLimit, availableLimit, billingDay, dueDay });
  return { origin, name, currency, creditLimit, availableLimit, billingDay, dueDay, limit };
}

/** Pure presentation admission; never allocates a confirmation or timestamp. */
export function canConfirmCreditCardOpening(context: CreditCardFormContext, debt: string): boolean {
  try {
    const draft = readDraft(context);
    return magnitude(draft.currency, debt) <= draft.limit;
  } catch { return false; }
}

/** Called only by an explicit user confirmation, not while typing or by Save
 * itself. Caller supplies the actual manual observation timestamp; no limit
 * difference or blank-to-zero inference. Any form edit invalidates origin. */
export function confirmCreditCardOpening(context: CreditCardFormContext, debt: string, observedAt: string): CreditCardOpeningConfirmation | null {
  try {
    const draft = readDraft(context);
    requireForm(magnitude(draft.currency, debt) <= draft.limit);
    return Object.freeze({ origin: draft.origin, confirmedOpeningDebt: debt, observedAt: validateRecordedAt(observedAt) });
  } catch { return null; }
}
export function validateCreditCardForm(context: CreditCardFormContext): CreditCardFormValue | null {
  try {
    const draft = readDraft(context);
    const confirmation = requireAccountFields(context.confirmation, ['origin','confirmedOpeningDebt','observedAt']);
    requireForm(confirmation.origin === draft.origin && typeof confirmation.confirmedOpeningDebt === 'string');
    const debtMinorUnits = magnitude(draft.currency, confirmation.confirmedOpeningDebt);
    requireForm(debtMinorUnits <= draft.limit);
    const observedAt = validateRecordedAt(confirmation.observedAt);
    const { limit: _limit, origin: rawOrigin, ...value } = draft;
    return Object.freeze({ kind: 'credit-card', ...value, confirmedOpeningDebt: confirmation.confirmedOpeningDebt, debtMinorUnits, observedAt,
      origin: JSON.stringify([rawOrigin, confirmation.confirmedOpeningDebt, observedAt]) });
  } catch { return null; }
}
export function validateSharedV6Form(form: SharedV6FormContext): SharedV6FormValue | null {
  try {
    if (form.kind === 'credit-card') return validateCreditCardForm(form.context);
    if (form.kind === 'basic') return validateSharedForm(form.context);
    return null;
  } catch { return null; }
}

/** Synthetic identity only. Allocation happens after the live origin check.
 * Preserve captured observation time independently from Save time; no actual
 * billing date or issuer authentication is asserted. Durable collision checks
 * still belong to the journal. */
export function createSyntheticCreditCardIdentityFactory(clock: () => Date) {
  let sequence = 0;
  return (value: CreditCardFormValue): CreditCardCreateCommand => {
    const now = clock(), millis = now.getTime();
    requireForm(Number.isSafeInteger(millis) && Number.isSafeInteger(sequence + 1));
    const recordedAt = validateRecordedAt(now.toISOString());
    const effectiveDate = validateEffectiveDate(localCalendarToday(now));
    const id = 'synthetic-c5d3:credit-card:' + millis + ':' + ++sequence;
    const snapshot = captureNewCreditCardCreate({ kind: 'credit-card', name: value.name, currency: value.currency,
      creditLimit: value.creditLimit, availableLimit: { amount: value.availableLimit, observedAt: value.observedAt, source: 'manual-confirmed' },
      billingDay: value.billingDay, dueDay: value.dueDay, confirmedOpeningDebt: value.confirmedOpeningDebt,
      accountId: 'account:' + id, operationKey: 'create:' + id, effectiveDate,
      opening: value.debtMinorUnits === 0 ? null : { eventId: 'event:' + id, entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt } });
    requireForm((snapshot.plan.opening ? -snapshot.plan.opening.entries[0].money.minorUnits : 0) === value.debtMinorUnits);
    return snapshot.command;
  };
}
