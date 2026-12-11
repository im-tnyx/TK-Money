import { isAccountAmountDraft } from '../../domain/money/amount-policy';
import { isAccountNameDraft } from '../../domain/accounts/account-validation';
import type { CurrencyCode } from '../../shared/currency/currency-catalog';
import { getAccountCurrencyCodes, type CurrencyPreferences } from '../../shared/currency/currency-preference';
import { createBankModeState, updateBankModes, type BankModeAction, type BankModeState } from './bank-payment-mode-draft';
import { changeCreditCardCurrency, createCreditCardDraft, isCardDayField, isCardMonthDay, type CardDayField, type CardDayPicker, type CreditCardDraft } from './credit-card-draft';

import { createLoanDraft, changeLoanCurrency, isLoanMoneyField, type LoanDraft, type LoanMoneyField } from './loan-draft';
import { createInvestmentDraft, changeInvestmentCurrency, isInvestmentTenure, type InvestmentDraft } from './investment-draft';
import { parseCalendarDate, type CalendarAccountGroup, type CalendarDatePicker, type LoanDateField } from './calendar-date-draft';
import { calendarYearPageStart, navigateCalendarPicker, type CalendarNavigationIntent } from './calendar-picker-navigation';

export const ACCOUNT_GROUPS = [
  { id: 'cash', label: 'Cash', enabled: true },
  { id: 'bank', label: 'Bank Account', enabled: true },
  { id: 'credit-card', label: 'Credit Card', enabled: true },
  { id: 'wallet', label: 'Wallet', enabled: true },
  { id: 'loan', label: 'Loan', enabled: true },
  { id: 'investment', label: 'Investment', enabled: true },
] as const;

export type AccountGroup = Extract<(typeof ACCOUNT_GROUPS)[number], { enabled: true }>['id'];
export type BalanceAccountGroup = Exclude<AccountGroup, 'credit-card' | 'loan' | 'investment'>;
export type AccountDraft = Readonly<{ name: string; openingAmount: string; currency: CurrencyCode }>;
type AccountDrafts = Readonly<Partial<Record<BalanceAccountGroup, AccountDraft>> & { 'credit-card'?: CreditCardDraft; loan?: LoanDraft; investment?: InvestmentDraft }>;
export type AccountSetupSession = Readonly<{
  pickerOpen: boolean;
  group: AccountGroup | null;
  drafts: AccountDrafts;
  /** Rejected edits retain prior accepted text but must not silently become Save. */
  moneyInputErrors: Readonly<Partial<Record<AccountGroup, readonly string[]>>>;
  /** Transient monetary origin for each retained group draft. */
  moneyRevisions: Readonly<Record<AccountGroup, number>>;
  /** Rotates when a form is re-entered or its input lifetime is invalidated. */
  formRevision: number;
  currencyChange: CurrencyChange | null;
  nextCurrencyKey: number;
  currencyNotices: Readonly<Partial<Record<AccountGroup, { from: CurrencyCode; to: CurrencyCode }>>>;
  bankModes: BankModeState;
  modeMenu: Readonly<{ key: number; id: number }> | null;
  nextModeMenuKey: number;
  cardDayPicker: CardDayPicker | null;
  nextCardDayKey: number;
  calendarDatePicker: CalendarDatePicker | null;
  nextCalendarDateKey: number;
}>;

type MoneyOrigin = { currency: CurrencyCode; moneyRevision: number; formRevision: number };
export type CurrencyChange = Readonly<MoneyOrigin & { key: number; group: AccountGroup; value: CurrencyCode }>;

export type AccountSetupAction =
  | { type: 'picker.open' }
  | { type: 'picker.close' }
  | { type: 'group.select'; group: string; today?: string }
  | { type: 'name'; group: AccountGroup; formRevision: number; value: string }
  | ({ type: 'amount'; group: BalanceAccountGroup; value: string } & MoneyOrigin)
  | ({ type: 'currency'; group: AccountGroup; value: CurrencyCode } & MoneyOrigin)
  | { type: 'currency.confirm'; key: number }
  | { type: 'currency.cancel'; key: number }
  | { type: 'mode'; action: BankModeAction }
  | { type: 'mode.menu.open'; id: number; formRevision: number; key: number }
  | { type: 'mode.menu.close'; key: number }
  | { type: 'mode.menu.action'; key: number; intent: 'edit' | 'remove' }
  | ({ type: 'card.money'; field: 'outstandingAmount' | 'creditLimit'; value: string } & MoneyOrigin)
  | { type: 'card.day.open'; field: CardDayField }
  | { type: 'card.day.select'; key: number; value: number }
  | { type: 'card.day.close'; key: number }
  | ({ type: 'loan.money'; field: LoanMoneyField; value: string } & MoneyOrigin)
  | { type: 'loan.rate'; value: string }
  | { type: 'loan.details.toggle' }
  | ({ type: 'investment.amount'; value: string } & MoneyOrigin)
  | { type: 'investment.tenure'; value: string }
  | { type: 'calendar.open'; group: CalendarAccountGroup; loanField?: LoanDateField }
  | { type: 'calendar.navigate'; key: number; revision: number; intent: CalendarNavigationIntent }
  | { type: 'calendar.select'; key: number; revision: number; value: string }
  | { type: 'calendar.close'; key: number };

export function createAccountSetupSession(): AccountSetupSession {
  return { pickerOpen: true, group: null, drafts: {}, moneyInputErrors: {}, formRevision: 0, currencyChange: null, nextCurrencyKey: 1, currencyNotices: {},
    moneyRevisions: { cash: 0, bank: 0, 'credit-card': 0, wallet: 0, loan: 0, investment: 0 }, bankModes: createBankModeState(), modeMenu: null, nextModeMenuKey: 1, cardDayPicker: null, nextCardDayKey: 1, calendarDatePicker: null, nextCalendarDateKey: 1 };
}

export function accountCurrencies(preferences: CurrencyPreferences): readonly CurrencyCode[] {
  return getAccountCurrencyCodes(preferences);
}

function supportedGroup(group: string): group is AccountGroup {
  return ACCOUNT_GROUPS.some((choice) => choice.id === group && choice.enabled);
}

function hasDraftMoney(draft: AccountDrafts[AccountGroup]): boolean {
  if (!draft) return false;
  if ('openingAmount' in draft) return draft.openingAmount !== '';
  if ('creditLimit' in draft) return draft.outstandingAmount !== '' || draft.creditLimit !== '';
  if ('principal' in draft) return draft.principal !== '' || draft.emiAmount !== '' || draft.fees !== '' || draft.otherCharges !== '';
  return draft.amount !== '';
}

/** Every real unit replacement clears raw money and advances the same draft's origin.
 * Used for both user selection and reconciliation, including inactive retained drafts.
 */
function replaceDraftCurrency(session: AccountSetupSession, group: AccountGroup, currency: CurrencyCode): AccountSetupSession {
  const previous = session.drafts[group];
  if (!previous || previous.currency === currency) return session;
  let drafts = session.drafts;
  if (group === 'credit-card') {
    const card = drafts[group];
    if (card) drafts = { ...drafts, [group]: changeCreditCardCurrency(card, currency) };
  } else if (group === 'loan') {
    const loan = drafts.loan;
    if (loan) drafts = { ...drafts, loan: changeLoanCurrency(loan, currency) };
  } else if (group === 'investment') {
    const investment = drafts.investment;
    if (investment) drafts = { ...drafts, investment: changeInvestmentCurrency(investment, currency) };
  } else {
    const draft = drafts[group];
    if (draft) drafts = { ...drafts, [group]: { ...draft, currency, openingAmount: '' } };
  }
  return drafts === session.drafts ? session : {
    ...session, drafts,
    moneyInputErrors: { ...session.moneyInputErrors, [group]: undefined },
    currencyNotices: { ...session.currencyNotices, [group]: hasDraftMoney(previous) ? { from: previous.currency, to: currency } : undefined },
    moneyRevisions: { ...session.moneyRevisions, [group]: session.moneyRevisions[group] + 1 },
  };
}

/** Draft units are display preferences only; these are not financial records. */
export function reconcileAccountSetup(session: AccountSetupSession, preferences: CurrencyPreferences): AccountSetupSession {
  const allowed = accountCurrencies(preferences);
  let current = session;
  for (const { id: group } of ACCOUNT_GROUPS) {
    const draft = current.drafts[group];
    if (draft && !allowed.includes(draft.currency)) {
      current = replaceDraftCurrency(current, group, preferences.mainCode);
    }
  }
  const pending = current.currencyChange;
  if (pending && (!allowed.includes(pending.value) || !matchesMoneyOrigin(current, pending.group, pending))) {
    return { ...current, currencyChange: null, formRevision: current.formRevision + 1 };
  }
  return current;
}

function matchesMoneyOrigin(session: AccountSetupSession, group: AccountGroup, origin: MoneyOrigin): boolean {
  return session.drafts[group]?.currency === origin.currency && session.moneyRevisions[group] === origin.moneyRevision && session.formRevision === origin.formRevision;
}

export function updateAccountSetup(session: AccountSetupSession, action: AccountSetupAction, preferences: CurrencyPreferences | null): AccountSetupSession {
  let current = preferences ? reconcileAccountSetup(session, preferences) : session;
  // Reject delayed names from an earlier form lifetime, even after returning to the same group.
  if (action.type === 'name' && (action.formRevision !== current.formRevision || !isAccountNameDraft(action.value))) return current;
  const menu = current.modeMenu;
  if (menu) {
    if (action.type === 'mode.menu.close' && action.key === menu.key) return { ...current, modeMenu: null };
    if (action.type === 'mode.menu.action' && action.key === menu.key && preferences && current.group === 'bank' &&
      current.bankModes.items.some(({ id }) => id === menu.id) && (action.intent === 'edit' || action.intent === 'remove')) {
      const bankModes = updateBankModes(current.bankModes, action.intent === 'edit' ? { type: 'open', id: menu.id } : { type: 'remove', id: menu.id });
      return { ...current, modeMenu: null, bankModes };
    }
    return current;
  }
  if (action.type === 'mode.menu.close' || action.type === 'mode.menu.action') return current;
  if (action.type === 'mode.menu.open') {
    if (!preferences || current.group !== 'bank' || current.formRevision !== action.formRevision || current.nextModeMenuKey !== action.key || current.pickerOpen || current.bankModes.editor ||
      current.cardDayPicker || current.calendarDatePicker || current.currencyChange || !current.bankModes.items.some(({ id }) => id === action.id)) return current;
    return { ...current, modeMenu: { key: current.nextModeMenuKey, id: action.id }, nextModeMenuKey: current.nextModeMenuKey + 1 };
  }
  const pending = current.currencyChange;
  if (pending) {
    if (action.type === 'currency.cancel' && action.key === pending.key) {
      return { ...current, currencyChange: null, formRevision: current.formRevision + 1 };
    }
    if (action.type === 'currency.confirm' && action.key === pending.key && preferences &&
      current.group === pending.group && matchesMoneyOrigin(current, pending.group, pending) &&
      accountCurrencies(preferences).includes(pending.value)) {
      return replaceDraftCurrency({ ...current, currencyChange: null }, pending.group, pending.value);
    }
    return current;
  }
  if (action.type === 'currency.cancel' || action.type === 'currency.confirm') return current;
  if (action.type === 'picker.open') return current.pickerOpen || current.bankModes.editor || current.cardDayPicker || current.calendarDatePicker ? current : { ...current, pickerOpen: true };
  if (action.type === 'picker.close') return current.pickerOpen ? { ...current, pickerOpen: false } : current;
  if (action.type === 'mode') {
    if (current.group !== 'bank' || current.pickerOpen || current.cardDayPicker || current.calendarDatePicker || (!preferences && action.action.type !== 'cancel')) return current;
    const bankModes = updateBankModes(current.bankModes, action.action);
    return bankModes === current.bankModes ? current : { ...current, bankModes };
  }
  if (action.type === 'card.day.close') {
    return current.group === 'credit-card' && current.cardDayPicker?.key === action.key
      ? { ...current, cardDayPicker: null } : current;
  }
  if (action.type === 'calendar.close') {
    const picker = current.calendarDatePicker;
    return picker && current.group === picker.group && picker.key === action.key
      ? { ...current, calendarDatePicker: null } : current;
  }
  if (!preferences || current.bankModes.editor) return current;
  if (action.type === 'card.day.select') {
    const picker = current.cardDayPicker;
    const card = current.drafts['credit-card'];
    if (current.group !== 'credit-card' || !card || !picker || picker.key !== action.key || !isCardMonthDay(action.value)) return current;
    const next = card[picker.field] === action.value ? card : { ...card, [picker.field]: action.value };
    return { ...current, cardDayPicker: null, drafts: next === card ? current.drafts : { ...current.drafts, 'credit-card': next } };
  }
  if (current.cardDayPicker) return current;
  if (action.type === 'calendar.navigate' || action.type === 'calendar.select') {
    const picker = current.calendarDatePicker;
    if (!picker || current.group !== picker.group || picker.key !== action.key || picker.revision !== action.revision) return current;
    if (action.type === 'calendar.navigate') {
      const next = navigateCalendarPicker(picker, action.intent);
      return next ? { ...current, calendarDatePicker: next } : current;
    }
    // Reject delayed day callbacks from any previous mode/page or invalid civil dates.
    if (picker.mode !== 'date') return current;
    const date = parseCalendarDate(action.value);
    if (!date || date.year !== picker.year || date.month !== picker.month) return current;
    if (picker.group === 'loan') {
      const loan = current.drafts.loan;
      if (!loan) return current;
      const field = picker.loanField ?? 'firstEmiDate';
      if (field !== 'startDate' && field !== 'firstEmiDate') return current;
      return { ...current, calendarDatePicker: null, drafts: action.value === loan[field] ? current.drafts : { ...current.drafts, loan: { ...loan, [field]: action.value } } };
    }
    const investment = current.drafts.investment;
    if (!investment) return current;
    return { ...current, calendarDatePicker: null, drafts: action.value === investment.startDate ? current.drafts : { ...current.drafts, investment: { ...investment, startDate: action.value } } };
  }
  if (current.calendarDatePicker) return current;
  if (action.type === 'group.select') {
    if (!current.pickerOpen || !supportedGroup(action.group)) return current;
    const group = action.group;
    const formRevision = current.formRevision + (group === current.group ? 0 : 1);
    if (group === 'credit-card') {
      const card = current.drafts[group] ?? createCreditCardDraft(preferences.mainCode);
      return { ...current, pickerOpen: false, group, formRevision, drafts: { ...current.drafts, [group]: card } };
    }
    if (group === 'loan') {
      const loan = current.drafts.loan ?? (action.today ? createLoanDraft(preferences.mainCode, action.today) : null);
      return loan ? { ...current, pickerOpen: false, group, formRevision, drafts: { ...current.drafts, loan } } : current;
    }
    if (group === 'investment') {
      const investment = current.drafts.investment ?? (action.today ? createInvestmentDraft(preferences.mainCode, action.today) : null);
      return investment ? { ...current, pickerOpen: false, group, formRevision, drafts: { ...current.drafts, investment } } : current;
    }
    const draft = current.drafts[group] ?? { name: '', openingAmount: '', currency: preferences.mainCode };
    return { ...current, pickerOpen: false, group, formRevision, drafts: { ...current.drafts, [group]: draft } };
  }
  if (current.pickerOpen) return current;
  if (action.type === 'calendar.open') {
    if (current.group !== action.group) return current;
    if (action.loanField !== undefined && (action.group !== 'loan' ||
      (action.loanField !== 'startDate' && action.loanField !== 'firstEmiDate'))) return current;
    const value = action.group === 'loan' ? current.drafts.loan?.[action.loanField ?? 'firstEmiDate']
      : action.group === 'investment' ? current.drafts.investment?.startDate : undefined;
    const date = value ? parseCalendarDate(value) : null;
    if (!date) return current;
    return { ...current, nextCalendarDateKey: current.nextCalendarDateKey + 1,
      calendarDatePicker: { key: current.nextCalendarDateKey, group: action.group, year: date.year, month: date.month,
        ...(action.loanField === undefined ? {} : { loanField: action.loanField }),
        mode: 'date', revision: 0, yearPageStart: calendarYearPageStart(date.year) } };
  }
  if (action.type === 'card.day.open') {
    if (current.group !== 'credit-card' || !current.drafts['credit-card'] || !isCardDayField(action.field)) return current;
    return { ...current, nextCardDayKey: current.nextCardDayKey + 1, cardDayPicker: { key: current.nextCardDayKey, field: action.field } };
  }
  // Admit every live monetary edit before any group-specific mutation.
  // Invalid paste/typing rejects the whole value and records the affected field.
  if (action.type === 'amount' || action.type === 'card.money' || action.type === 'loan.money' || action.type === 'investment.amount') {
    const target: AccountGroup = action.type === 'amount' ? action.group : action.type === 'card.money' ? 'credit-card' :
      action.type === 'loan.money' ? 'loan' : 'investment';
    if (current.group !== target || !matchesMoneyOrigin(current, target, action)) return current;
    if (action.type === 'amount' && target !== 'cash' && target !== 'bank' && target !== 'wallet') return current;
    if (action.type === 'card.money' && action.field !== 'outstandingAmount' && action.field !== 'creditLimit') return current;
    if (action.type === 'loan.money' && (!isLoanMoneyField(action.field) || ((action.field === 'fees' || action.field === 'otherCharges') && !current.drafts.loan?.moreDetailsOpen))) return current;
    const field = action.type === 'amount' ? 'openingAmount' : action.type === 'investment.amount' ? 'amount' : action.field;
    const errors = current.moneyInputErrors[target] ?? [];
    const accepted = isAccountAmountDraft(action.currency, action.value, target === 'bank');
    const nextErrors = accepted ? errors.filter(item => item !== field) : errors.includes(field) ? errors : [...errors, field];
    if (nextErrors.length !== errors.length) current = { ...current, moneyInputErrors: { ...current.moneyInputErrors, [target]: nextErrors } };
    if (!accepted) return current;
  }
  if (action.type === 'card.money') {
    const card = current.drafts['credit-card'];
    if (current.group !== 'credit-card' || !card || !matchesMoneyOrigin(current, 'credit-card', action) || (action.field !== 'outstandingAmount' && action.field !== 'creditLimit') || card[action.field] === action.value) return current;
    return { ...current, drafts: { ...current.drafts, 'credit-card': { ...card, [action.field]: action.value } } };
  }
  if (action.type === 'loan.money' || action.type === 'loan.rate' || action.type === 'loan.details.toggle') {
    const loan = current.drafts.loan;
    if (current.group !== 'loan' || !loan) return current;
    let next = loan;
    if (action.type === 'loan.money' && matchesMoneyOrigin(current, 'loan', action) && isLoanMoneyField(action.field) && loan[action.field] !== action.value && ((action.field !== 'fees' && action.field !== 'otherCharges') || loan.moreDetailsOpen)) {
      next = { ...loan, [action.field]: action.value };
    }
    if (action.type === 'loan.rate' && loan.moreDetailsOpen && loan.interestRate !== action.value) next = { ...loan, interestRate: action.value };
    if (action.type === 'loan.details.toggle') {
      return { ...current, formRevision: current.formRevision + 1, drafts: { ...current.drafts, loan: { ...loan, moreDetailsOpen: !loan.moreDetailsOpen } } };
    }
    return next === loan ? current : { ...current, drafts: { ...current.drafts, loan: next } };
  }
  if (action.type === 'investment.amount' || action.type === 'investment.tenure') {
    const investment = current.drafts.investment;
    if (current.group !== 'investment' || !investment) return current;
    let next = investment;
    if (action.type === 'investment.amount' && matchesMoneyOrigin(current, 'investment', action) && investment.amount !== action.value) next = { ...investment, amount: action.value };
    if (action.type === 'investment.tenure' && isInvestmentTenure(action.value) && investment.tenure !== action.value) next = { ...investment, tenure: action.value };
    return next === investment ? current : { ...current, drafts: { ...current.drafts, investment: next } };
  }
  if (current.group !== action.group) return current;
  if (action.type === 'currency') {
    const draft = current.drafts[action.group];
    if (!draft || action.value === draft.currency || !matchesMoneyOrigin(current, action.group, action) ||
      !accountCurrencies(preferences).includes(action.value)) return current;
    if (!hasDraftMoney(draft)) return replaceDraftCurrency(current, action.group, action.value);
    return { ...current, nextCurrencyKey: current.nextCurrencyKey + 1,
      currencyChange: { key: current.nextCurrencyKey, group: action.group, value: action.value,
        currency: action.currency, moneyRevision: action.moneyRevision, formRevision: action.formRevision } };
  }
  if (action.group === 'investment') {
    const investment = current.drafts.investment;
    if (!investment) return current;
    let next = investment;
    if (action.type === 'name' && investment.name !== action.value) next = { ...investment, name: action.value };
    return next === investment ? current : { ...current, drafts: { ...current.drafts, investment: next } };
  }
  if (action.group === 'loan') {
    const loan = current.drafts.loan;
    if (!loan) return current;
    let next = loan;
    if (action.type === 'name' && loan.name !== action.value) next = { ...loan, name: action.value };
    return next === loan ? current : { ...current, drafts: { ...current.drafts, loan: next } };
  }
  if (action.group === 'credit-card') {
    const card = current.drafts[action.group];
    if (!card) return current;
    let next = card;
    if (action.type === 'name' && card.name !== action.value) next = { ...card, name: action.value };
    return next === card ? current : { ...current, drafts: { ...current.drafts, [action.group]: next } };
  }
  const draft = current.drafts[action.group];
  if (!draft) return current;
  let next = draft;
  switch (action.type) {
    case 'name':
      if (draft.name !== action.value) next = { ...draft, name: action.value };
      break;
    case 'amount':
      if (matchesMoneyOrigin(current, action.group, action) && draft.openingAmount !== action.value) next = { ...draft, openingAmount: action.value };
      break;
  }
  return next === draft ? current : { ...current, drafts: { ...current.drafts, [action.group]: next } };
}
