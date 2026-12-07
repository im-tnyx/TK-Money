import type { CurrencyCode } from '../../src/shared/currency/currency-catalog';
import type { CurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { updateAccountSetup, type AccountGroup, type AccountSetupSession } from '../../src/features/accounts/account-setup-session';

/** Existing transition tests model a user explicitly confirming a nonempty reset. */
export function switchCurrency(state: AccountSetupSession, group: AccountGroup, value: CurrencyCode, preferences: CurrencyPreferences): AccountSetupSession {
  const draft = state.drafts[group];
  if (!draft) return state;
  const requested = updateAccountSetup(state, { type: 'currency', group, value, currency: draft.currency,
    moneyRevision: state.moneyRevisions[group], formRevision: state.formRevision }, preferences);
  return requested.currencyChange ? updateAccountSetup(requested, { type: 'currency.confirm', key: requested.currencyChange.key }, preferences) : requested;
}
