import { classifyCalculatorDraft, createCalculatorDraft } from '../../domain/money/calculator';
import type { AmountKeypadTarget } from '../../shared/ui/amount-keypad-session';
import type { CurrencyPreferences } from '../../shared/currency/currency-preference';
import { updateAccountSetup, type AccountSetupAction, type AccountSetupSession } from './account-setup-session';
import { isLoanMoneyField } from './loan-draft';

export type AccountAmountField = 'openingAmount' | 'outstandingAmount' | 'creditLimit' |
  'principal' | 'emiAmount' | 'fees' | 'otherCharges' | 'amount';

/** Pure prospective application through the original form reducer. A label,
 * native input ID, retained value or amount alone never identifies a field. */
export function prepareAccountKeypadAmount(session: AccountSetupSession, preferences: CurrencyPreferences,
    target: AmountKeypadTarget, amount: string): AccountSetupSession | null {
  const group = session.group, field = target.field;
  const draft = group && session.drafts[group];
  if (!group || !draft || !field || target.formKey !==
      group + ':' + draft.currency + ':' + session.moneyRevisions[group] + ':' + session.formRevision ||
      target.policy.currency !== draft.currency || target.policy.allowNegative !== (group === 'bank' && field === 'openingAmount') ||
      (draft as unknown as Record<string, unknown>)[field] !== target.value) return null;
  if (group === 'loan' && (field === 'fees' || field === 'otherCharges') && !session.drafts.loan?.moreDetailsOpen) return null;
  try {
    const classified = classifyCalculatorDraft(createCalculatorDraft(amount, target.policy), target.policy);
    if (!('amount' in classified) || classified.amount !== amount) return null;
  } catch { return null; }
  const origin = { currency: draft.currency, moneyRevision: session.moneyRevisions[group], formRevision: session.formRevision, value: amount };
  let action: AccountSetupAction;
  if ((group === 'cash' || group === 'bank' || group === 'wallet') && field === 'openingAmount') action = { type: 'amount', group, ...origin };
  else if (group === 'credit-card' && (field === 'outstandingAmount' || field === 'creditLimit')) action = { type: 'card.money', field, ...origin };
  else if (group === 'loan' && isLoanMoneyField(field)) action = { type: 'loan.money', field, ...origin };
  else if (group === 'investment' && field === 'amount') action = { type: 'investment.amount', ...origin };
  else return null;
  const next = updateAccountSetup(session, action, preferences);
  return (next.drafts[group] as unknown as Record<string, unknown> | undefined)?.[field] === amount ? next : null;
}

/** Exact rendered session identity and edit revision are stronger than equal
 * money values; currency/other-field changes must cancel the Save intent. */
export function isAccountAmountSaveRender(expected: Readonly<{ session: AccountSetupSession; preferences: CurrencyPreferences;
  editRevision: number; origin: string; owner: object | null; focus: object }>, actual: Readonly<{ session: AccountSetupSession; preferences: CurrencyPreferences;
  editRevision: number; latestEdit: number; origin: string | null; owner: object | null; focus: object | null; mounted: boolean; focused: boolean }>): boolean {
  return actual.session === expected.session && actual.preferences === expected.preferences &&
    actual.editRevision === expected.editRevision && actual.latestEdit === expected.editRevision && actual.origin === expected.origin &&
    actual.owner === expected.owner && actual.focus === expected.focus && actual.mounted && actual.focused;
}
