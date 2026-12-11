import type { AccountSetupSession } from '../../src/features/accounts/account-setup-session';
import { retainedV3CreditCardFormContext, type CreditCardOpeningConfirmation } from '../../src/features/accounts/application/shared-v6-account-form';

/** Preserve the original V6 synthetic manual-observation regression fixtures.
 * 900 is independently supplied historical fixture data, NOT the calculation
 * from the current live draft or outstanding field. Never import into app UI. */
export function creditCardFormContext(session: AccountSetupSession, currencies: readonly string[],
    revision: number, ready: boolean, confirmation: CreditCardOpeningConfirmation | null = null) {
  const card = session.drafts['credit-card'];
  const retained = card ? { name: card.name, currency: card.currency, creditLimit: card.creditLimit,
    availableLimit: '900', billingDay: card.billingDay, dueDay: card.dueDay } : null;
  return retainedV3CreditCardFormContext(session, currencies, revision, ready, retained, confirmation);
}
