import type { CurrencyCode } from '../../shared/currency/currency-catalog';
import type { CurrencyPreferences } from '../../shared/currency/currency-preference';
import { createBankModeState, updateBankModes, type BankModeAction, type BankModeState } from './bank-payment-mode-draft';
import { changeCreditCardCurrency, createCreditCardDraft, isCardDayField, isCardMonthDay, type CardDayField, type CardDayPicker, type CreditCardDraft } from './credit-card-draft';

import { createLoanDraft, changeLoanCurrency, isLoanMoneyField, type LoanDraft, type LoanMoneyField } from './loan-draft';
import { createInvestmentDraft, changeInvestmentCurrency, isInvestmentTenure, type InvestmentDraft } from './investment-draft';
import { parseCalendarDate, moveCalendarMonth, type CalendarAccountGroup, type CalendarDatePicker, type CalendarPart, type CalendarStep } from './calendar-date-draft';

export const ACCOUNT_GROUPS = [
  { id: 'cash', label: 'Cash', detail: 'Cash on hand', enabled: true },
  { id: 'bank', label: 'Bank Account', detail: 'Bank balances', enabled: true },
  { id: 'credit-card', label: 'Credit Card', detail: 'Credit card accounts', enabled: true },
  { id: 'wallet', label: 'Wallet', detail: 'Digital wallets', enabled: true },
  { id: 'loan', label: 'Loan', detail: 'Borrowed loans', enabled: true },
  { id: 'investment', label: 'Investment', detail: 'Investment accounts', enabled: true },
] as const;

export type AccountGroup = Extract<(typeof ACCOUNT_GROUPS)[number], { enabled: true }>['id'];
export type BalanceAccountGroup = Exclude<AccountGroup, 'credit-card' | 'loan' | 'investment'>;
export type AccountDraft = Readonly<{ name: string; openingAmount: string; currency: CurrencyCode }>;
type AccountDrafts = Readonly<Partial<Record<BalanceAccountGroup, AccountDraft>> & { 'credit-card'?: CreditCardDraft; loan?: LoanDraft; investment?: InvestmentDraft }>;
export type AccountSetupSession = Readonly<{
  pickerOpen: boolean;
  group: AccountGroup | null;
  drafts: AccountDrafts;
  bankModes: BankModeState;
  cardDayPicker: CardDayPicker | null;
  nextCardDayKey: number;
  calendarDatePicker: CalendarDatePicker | null;
  nextCalendarDateKey: number;
}>;

export type AccountSetupAction =
  | { type: 'picker.open' }
  | { type: 'picker.close' }
  | { type: 'group.select'; group: string; today?: string }
  | { type: 'name'; group: AccountGroup; value: string }
  | { type: 'amount'; group: BalanceAccountGroup; currency: CurrencyCode; value: string }
  | { type: 'currency'; group: AccountGroup; value: CurrencyCode }
  | { type: 'mode'; action: BankModeAction }
  | { type: 'card.money'; field: 'availableLimit' | 'creditLimit'; currency: CurrencyCode; value: string }
  | { type: 'card.day.open'; field: CardDayField }
  | { type: 'card.day.select'; key: number; value: number }
  | { type: 'card.day.close'; key: number }
  | { type: 'loan.money'; field: LoanMoneyField; currency: CurrencyCode; value: string }
  | { type: 'loan.rate'; value: string }
  | { type: 'loan.details.toggle' }
  | { type: 'investment.amount'; currency: CurrencyCode; value: string }
  | { type: 'investment.tenure'; value: string }
  | { type: 'calendar.open'; group: CalendarAccountGroup }
  | { type: 'calendar.move'; key: number; part: CalendarPart; step: CalendarStep }
  | { type: 'calendar.select'; key: number; value: string }
  | { type: 'calendar.close'; key: number };

export function createAccountSetupSession(): AccountSetupSession {
  return { pickerOpen: true, group: null, drafts: {}, bankModes: createBankModeState(), cardDayPicker: null, nextCardDayKey: 1, calendarDatePicker: null, nextCalendarDateKey: 1 };
}

export function accountCurrencies(preferences: CurrencyPreferences): readonly CurrencyCode[] {
  return [preferences.mainCode, ...preferences.subCodes];
}

function supportedGroup(group: string): group is AccountGroup {
  return ACCOUNT_GROUPS.some((choice) => choice.id === group && choice.enabled);
}

/** Draft units are display preferences only; these are not financial records. */
export function reconcileAccountSetup(session: AccountSetupSession, preferences: CurrencyPreferences): AccountSetupSession {
  const allowed = accountCurrencies(preferences);
  let drafts = session.drafts;
  for (const choice of ACCOUNT_GROUPS) {
    if (!choice.enabled) continue;
    const group = choice.id;
    if (group === 'credit-card') {
      const card = drafts[group];
      if (card && !allowed.includes(card.currency)) {
        drafts = { ...drafts, [group]: changeCreditCardCurrency(card, preferences.mainCode) };
      }
      continue;
    }
    if (group === 'loan') {
      const loan = drafts.loan;
      if (loan && !allowed.includes(loan.currency)) drafts = { ...drafts, loan: changeLoanCurrency(loan, preferences.mainCode) };
      continue;
    }
    if (group === 'investment') {
      const investment = drafts.investment;
      if (investment && !allowed.includes(investment.currency)) drafts = { ...drafts, investment: changeInvestmentCurrency(investment, preferences.mainCode) };
      continue;
    }
    const draft = drafts[group];
    if (draft && !allowed.includes(draft.currency)) {
      drafts = { ...drafts, [group]: { ...draft, currency: preferences.mainCode, openingAmount: '' } };
    }
  }
  return drafts === session.drafts ? session : { ...session, drafts };
}

export function updateAccountSetup(session: AccountSetupSession, action: AccountSetupAction, preferences: CurrencyPreferences | null): AccountSetupSession {
  const current = preferences ? reconcileAccountSetup(session, preferences) : session;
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
  if (action.type === 'calendar.move' || action.type === 'calendar.select') {
    const picker = current.calendarDatePicker;
    if (!picker || current.group !== picker.group || picker.key !== action.key) return current;
    if (action.type === 'calendar.move') {
      const next = moveCalendarMonth(picker, action.part, action.step);
      return next ? { ...current, calendarDatePicker: { ...picker, ...next } } : current;
    }
    // Reject delayed day callbacks from a previously displayed month as well as invalid civil dates.
    const date = parseCalendarDate(action.value);
    if (!date || date.year !== picker.year || date.month !== picker.month) return current;
    if (picker.group === 'loan') {
      const loan = current.drafts.loan;
      if (!loan) return current;
      return { ...current, calendarDatePicker: null, drafts: action.value === loan.firstEmiDate ? current.drafts : { ...current.drafts, loan: { ...loan, firstEmiDate: action.value } } };
    }
    const investment = current.drafts.investment;
    if (!investment) return current;
    return { ...current, calendarDatePicker: null, drafts: action.value === investment.startDate ? current.drafts : { ...current.drafts, investment: { ...investment, startDate: action.value } } };
  }
  if (current.calendarDatePicker) return current;
  if (action.type === 'group.select') {
    if (!current.pickerOpen || !supportedGroup(action.group)) return current;
    const group = action.group;
    if (group === 'credit-card') {
      const card = current.drafts[group] ?? createCreditCardDraft(preferences.mainCode);
      return { ...current, pickerOpen: false, group, drafts: { ...current.drafts, [group]: card } };
    }
    if (group === 'loan') {
      const loan = current.drafts.loan ?? (action.today ? createLoanDraft(preferences.mainCode, action.today) : null);
      return loan ? { ...current, pickerOpen: false, group, drafts: { ...current.drafts, loan } } : current;
    }
    if (group === 'investment') {
      const investment = current.drafts.investment ?? (action.today ? createInvestmentDraft(preferences.mainCode, action.today) : null);
      return investment ? { ...current, pickerOpen: false, group, drafts: { ...current.drafts, investment } } : current;
    }
    const draft = current.drafts[group] ?? { name: '', openingAmount: '', currency: preferences.mainCode };
    return { ...current, pickerOpen: false, group, drafts: { ...current.drafts, [group]: draft } };
  }
  if (current.pickerOpen) return current;
  if (action.type === 'calendar.open') {
    if (current.group !== action.group) return current;
    const value = action.group === 'loan' ? current.drafts.loan?.firstEmiDate
      : action.group === 'investment' ? current.drafts.investment?.startDate : undefined;
    const date = value ? parseCalendarDate(value) : null;
    if (!date) return current;
    return { ...current, nextCalendarDateKey: current.nextCalendarDateKey + 1,
      calendarDatePicker: { key: current.nextCalendarDateKey, group: action.group, year: date.year, month: date.month } };
  }
  if (action.type === 'card.day.open') {
    if (current.group !== 'credit-card' || !current.drafts['credit-card'] || !isCardDayField(action.field)) return current;
    return { ...current, nextCardDayKey: current.nextCardDayKey + 1, cardDayPicker: { key: current.nextCardDayKey, field: action.field } };
  }
  if (action.type === 'card.money') {
    const card = current.drafts['credit-card'];
    if (current.group !== 'credit-card' || !card || card.currency !== action.currency || (action.field !== 'availableLimit' && action.field !== 'creditLimit') || card[action.field] === action.value) return current;
    return { ...current, drafts: { ...current.drafts, 'credit-card': { ...card, [action.field]: action.value } } };
  }
  if (action.type === 'loan.money' || action.type === 'loan.rate' || action.type === 'loan.details.toggle') {
    const loan = current.drafts.loan;
    if (current.group !== 'loan' || !loan) return current;
    let next = loan;
    if (action.type === 'loan.money' && loan.currency === action.currency && isLoanMoneyField(action.field) && loan[action.field] !== action.value && (action.field !== 'fees' || loan.moreDetailsOpen)) {
      next = { ...loan, [action.field]: action.value };
    }
    if (action.type === 'loan.rate' && loan.moreDetailsOpen && loan.interestRate !== action.value) next = { ...loan, interestRate: action.value };
    if (action.type === 'loan.details.toggle') next = { ...loan, moreDetailsOpen: !loan.moreDetailsOpen };
    return next === loan ? current : { ...current, drafts: { ...current.drafts, loan: next } };
  }
  if (action.type === 'investment.amount' || action.type === 'investment.tenure') {
    const investment = current.drafts.investment;
    if (current.group !== 'investment' || !investment) return current;
    let next = investment;
    if (action.type === 'investment.amount' && investment.currency === action.currency && investment.amount !== action.value) next = { ...investment, amount: action.value };
    if (action.type === 'investment.tenure' && isInvestmentTenure(action.value) && investment.tenure !== action.value) next = { ...investment, tenure: action.value };
    return next === investment ? current : { ...current, drafts: { ...current.drafts, investment: next } };
  }
  if (current.group !== action.group) return current;
  if (action.group === 'investment') {
    const investment = current.drafts.investment;
    if (!investment) return current;
    let next = investment;
    if (action.type === 'name' && investment.name !== action.value) next = { ...investment, name: action.value };
    if (action.type === 'currency' && accountCurrencies(preferences).includes(action.value)) next = changeInvestmentCurrency(investment, action.value);
    return next === investment ? current : { ...current, drafts: { ...current.drafts, investment: next } };
  }
  if (action.group === 'loan') {
    const loan = current.drafts.loan;
    if (!loan) return current;
    let next = loan;
    if (action.type === 'name' && loan.name !== action.value) next = { ...loan, name: action.value };
    if (action.type === 'currency' && accountCurrencies(preferences).includes(action.value)) next = changeLoanCurrency(loan, action.value);
    return next === loan ? current : { ...current, drafts: { ...current.drafts, loan: next } };
  }
  if (action.group === 'credit-card') {
    const card = current.drafts[action.group];
    if (!card) return current;
    let next = card;
    if (action.type === 'name' && card.name !== action.value) next = { ...card, name: action.value };
    if (action.type === 'currency' && accountCurrencies(preferences).includes(action.value)) next = changeCreditCardCurrency(card, action.value);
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
      if (draft.currency === action.currency && draft.openingAmount !== action.value) next = { ...draft, openingAmount: action.value };
      break;
    case 'currency':
      if (action.value !== draft.currency && accountCurrencies(preferences).includes(action.value)) {
        next = { ...draft, currency: action.value, openingAmount: '' };
      }
      break;
  }
  return next === draft ? current : { ...current, drafts: { ...current.drafts, [action.group]: next } };
}
