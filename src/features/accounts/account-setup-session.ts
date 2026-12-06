import type { CurrencyCode } from '../../shared/currency/currency-catalog';
import type { CurrencyPreferences } from '../../shared/currency/currency-preference';
import { createBankModeState, updateBankModes, type BankModeAction, type BankModeState } from './bank-payment-mode-draft';

export const ACCOUNT_GROUPS = [
  { id: 'cash', label: 'Cash', detail: 'Cash on hand', enabled: true },
  { id: 'bank', label: 'Bank Account', detail: 'Bank balances', enabled: true },
  { id: 'credit-card', label: 'Credit Card', detail: 'Credit card accounts', enabled: false },
  { id: 'wallet', label: 'Wallet', detail: 'Digital wallets', enabled: true },
  { id: 'loan', label: 'Loan', detail: 'Borrowed or given loans', enabled: false },
  { id: 'investment', label: 'Investment', detail: 'Investment accounts', enabled: false },
] as const;

export type AccountGroup = Extract<(typeof ACCOUNT_GROUPS)[number], { enabled: true }>['id'];
export type AccountDraft = Readonly<{ name: string; openingAmount: string; currency: CurrencyCode }>;
export type AccountSetupSession = Readonly<{
  pickerOpen: boolean;
  group: AccountGroup | null;
  drafts: Readonly<Partial<Record<AccountGroup, AccountDraft>>>;
  bankModes: BankModeState;
}>;

export type AccountSetupAction =
  | { type: 'picker.open' }
  | { type: 'picker.close' }
  | { type: 'group.select'; group: string }
  | { type: 'name' | 'amount'; group: AccountGroup; value: string }
  | { type: 'currency'; group: AccountGroup; value: CurrencyCode }
  | { type: 'mode'; action: BankModeAction };

export function createAccountSetupSession(): AccountSetupSession {
  return { pickerOpen: true, group: null, drafts: {}, bankModes: createBankModeState() };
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
    const draft = drafts[group];
    if (draft && !allowed.includes(draft.currency)) {
      drafts = { ...drafts, [group]: { ...draft, currency: preferences.mainCode, openingAmount: '' } };
    }
  }
  return drafts === session.drafts ? session : { ...session, drafts };
}

export function updateAccountSetup(session: AccountSetupSession, action: AccountSetupAction, preferences: CurrencyPreferences | null): AccountSetupSession {
  const current = preferences ? reconcileAccountSetup(session, preferences) : session;
  if (action.type === 'picker.open') return current.pickerOpen || current.bankModes.editor ? current : { ...current, pickerOpen: true };
  if (action.type === 'picker.close') return current.pickerOpen ? { ...current, pickerOpen: false } : current;
  if (action.type === 'mode') {
    if (current.group !== 'bank' || current.pickerOpen || (!preferences && action.action.type !== 'cancel')) return current;
    const bankModes = updateBankModes(current.bankModes, action.action);
    return bankModes === current.bankModes ? current : { ...current, bankModes };
  }
  if (!preferences || current.bankModes.editor) return current;
  if (action.type === 'group.select') {
    if (!current.pickerOpen || !supportedGroup(action.group)) return current;
    const group = action.group;
    const draft = current.drafts[group] ?? { name: '', openingAmount: '', currency: preferences.mainCode };
    return { ...current, pickerOpen: false, group, drafts: { ...current.drafts, [group]: draft } };
  }
  if (current.pickerOpen || current.group !== action.group) return current;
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
