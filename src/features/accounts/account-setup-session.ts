import type { CurrencyCode } from '../../shared/currency/currency-catalog';
import type { CurrencyPreferences } from '../../shared/currency/currency-preference';
import { createBankModeState, updateBankModes, type BankModeAction, type BankModeState } from './bank-payment-mode-draft';
import { changeCreditCardCurrency, createCreditCardDraft, isCardDayField, isCardMonthDay, type CardDayField, type CardDayPicker, type CreditCardDraft } from './credit-card-draft';

import { createLoanDraft, changeLoanCurrency, isLoanMoneyField, type LoanDraft, type LoanMoneyField } from './loan-draft';
import { encodeCalendarDate, parseCalendarDate, moveCalendarMonth, type CalendarDatePicker, type CalendarPart, type CalendarStep } from './calendar-date-draft';

export const ACCOUNT_GROUPS = [
  { id: 'cash', label: 'Cash', detail: 'Cash on hand', enabled: true },
  { id: 'bank', label: 'Bank Account', detail: 'Bank balances', enabled: true },
  { id: 'credit-card', label: 'Credit Card', detail: 'Credit card accounts', enabled: true },
  { id: 'wallet', label: 'Wallet', detail: 'Digital wallets', enabled: true },
  { id: 'loan', label: 'Loan', detail: 'Borrowed loans', enabled: true },
  { id: 'investment', label: 'Investment', detail: 'Investment accounts', enabled: false },
] as const;

export type AccountGroup = Extract<(typeof ACCOUNT_GROUPS)[number], { enabled: true }>['id'];
export type BalanceAccountGroup = Exclude<AccountGroup, 'credit-card' | 'loan'>;
export type AccountDraft = Readonly<{ name: string; openingAmount: string; currency: CurrencyCode }>;
type AccountDrafts = Readonly<Partial<Record<BalanceAccountGroup, AccountDraft>> & { 'credit-card'?: CreditCardDraft; loan?: LoanDraft }>;
export type AccountSetupSession = Readonly<{
  pickerOpen: boolean;
  group: AccountGroup | null;
  drafts: AccountDrafts;
  bankModes: BankModeState;
  cardDayPicker: CardDayPicker | null;
  nextCardDayKey: number;
  loanDatePicker: CalendarDatePicker | null;
  nextLoanDateKey: number;
}>;

export type AccountSetupAction =
  | { type: 'picker.open' }
  | { type: 'picker.close' }
  | { type: 'group.select'; group: string; today?: string }
  | { type: 'name'; group: AccountGroup; value: string }
  | { type: 'amount'; group: BalanceAccountGroup; value: string }
  | { type: 'currency'; group: AccountGroup; value: CurrencyCode }
  | { type: 'mode'; action: BankModeAction }
  | { type: 'card.money'; field: 'outstanding' | 'creditLimit'; value: string }
  | { type: 'card.day.open'; field: CardDayField }
  | { type: 'card.day.select'; key: number; value: number }
  | { type: 'card.day.close'; key: number }
  | { type: 'loan.money'; field: LoanMoneyField; value: string }
  | { type: 'loan.rate'; value: string }
  | { type: 'loan.details.toggle' }
  | { type: 'loan.date.open' }
  | { type: 'loan.date.move'; key: number; part: CalendarPart; step: CalendarStep }
  | { type: 'loan.date.select'; key: number; day: number }
  | { type: 'loan.date.close'; key: number };

export function createAccountSetupSession(): AccountSetupSession {
  return { pickerOpen: true, group: null, drafts: {}, bankModes: createBankModeState(), cardDayPicker: null, nextCardDayKey: 1, loanDatePicker: null, nextLoanDateKey: 1 };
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
    const draft = drafts[group];
    if (draft && !allowed.includes(draft.currency)) {
      drafts = { ...drafts, [group]: { ...draft, currency: preferences.mainCode, openingAmount: '' } };
    }
  }
  return drafts === session.drafts ? session : { ...session, drafts };
}

export function updateAccountSetup(session: AccountSetupSession, action: AccountSetupAction, preferences: CurrencyPreferences | null): AccountSetupSession {
  const current = preferences ? reconcileAccountSetup(session, preferences) : session;
  if (action.type === 'picker.open') return current.pickerOpen || current.bankModes.editor || current.cardDayPicker || current.loanDatePicker ? current : { ...current, pickerOpen: true };
  if (action.type === 'picker.close') return current.pickerOpen ? { ...current, pickerOpen: false } : current;
  if (action.type === 'mode') {
    if (current.group !== 'bank' || current.pickerOpen || current.cardDayPicker || current.loanDatePicker || (!preferences && action.action.type !== 'cancel')) return current;
    const bankModes = updateBankModes(current.bankModes, action.action);
    return bankModes === current.bankModes ? current : { ...current, bankModes };
  }
  if (action.type === 'card.day.close') {
    return current.group === 'credit-card' && current.cardDayPicker?.key === action.key
      ? { ...current, cardDayPicker: null } : current;
  }
  if (action.type === 'loan.date.close') {
    return current.group === 'loan' && current.loanDatePicker?.key === action.key
      ? { ...current, loanDatePicker: null } : current;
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
  if (action.type === 'loan.date.move' || action.type === 'loan.date.select') {
    const picker = current.loanDatePicker;
    const loan = current.drafts.loan;
    if (current.group !== 'loan' || !loan || !picker || picker.key !== action.key) return current;
    if (action.type === 'loan.date.move') {
      const next = moveCalendarMonth(picker, action.part, action.step);
      return next ? { ...current, loanDatePicker: { ...next, key: picker.key } } : current;
    }
    const value = encodeCalendarDate(picker.year, picker.month, action.day);
    if (!value) return current;
    return { ...current, loanDatePicker: null, drafts: value === loan.firstEmiDate ? current.drafts : { ...current.drafts, loan: { ...loan, firstEmiDate: value } } };
  }
  if (current.loanDatePicker) return current;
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
    const draft = current.drafts[group] ?? { name: '', openingAmount: '', currency: preferences.mainCode };
    return { ...current, pickerOpen: false, group, drafts: { ...current.drafts, [group]: draft } };
  }
  if (current.pickerOpen) return current;
  if (action.type === 'card.day.open') {
    if (current.group !== 'credit-card' || !current.drafts['credit-card'] || !isCardDayField(action.field)) return current;
    return { ...current, nextCardDayKey: current.nextCardDayKey + 1, cardDayPicker: { key: current.nextCardDayKey, field: action.field } };
  }
  if (action.type === 'card.money') {
    const card = current.drafts['credit-card'];
    if (current.group !== 'credit-card' || !card || (action.field !== 'outstanding' && action.field !== 'creditLimit') || card[action.field] === action.value) return current;
    return { ...current, drafts: { ...current.drafts, 'credit-card': { ...card, [action.field]: action.value } } };
  }
  if (action.type === 'loan.money' || action.type === 'loan.rate' || action.type === 'loan.details.toggle' || action.type === 'loan.date.open') {
    const loan = current.drafts.loan;
    if (current.group !== 'loan' || !loan) return current;
    if (action.type === 'loan.date.open') {
      const date = parseCalendarDate(loan.firstEmiDate);
      if (!date) return current;
      return { ...current, nextLoanDateKey: current.nextLoanDateKey + 1, loanDatePicker: { key: current.nextLoanDateKey, year: date.year, month: date.month } };
    }
    let next = loan;
    if (action.type === 'loan.money' && isLoanMoneyField(action.field) && loan[action.field] !== action.value && (action.field !== 'fees' || loan.moreDetailsOpen)) {
      next = { ...loan, [action.field]: action.value };
    }
    if (action.type === 'loan.rate' && loan.moreDetailsOpen && loan.interestRate !== action.value) next = { ...loan, interestRate: action.value };
    if (action.type === 'loan.details.toggle') next = { ...loan, moreDetailsOpen: !loan.moreDetailsOpen };
    return next === loan ? current : { ...current, drafts: { ...current.drafts, loan: next } };
  }
  if (current.group !== action.group) return current;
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
      if (draft.openingAmount !== action.value) next = { ...draft, openingAmount: action.value };
      break;
    case 'currency':
      if (action.value !== draft.currency && accountCurrencies(preferences).includes(action.value)) {
        next = { ...draft, currency: action.value, openingAmount: '' };
      }
      break;
  }
  return next === draft ? current : { ...current, drafts: { ...current.drafts, [action.group]: next } };
}
