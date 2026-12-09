import { createAccount, type Account } from '../account';
import { normalizeNewAccountName, requireAccountFields } from '../account-validation';
import { accountAmountLimits, isAccountAmountDraft } from '../../money/amount-policy';
import { createMoney, validateMoney, type Money } from '../../money/money';
import { postingPrecision } from '../../money/currency';
import { parseMoney } from '../../money/parser';
import { validateEffectiveDate, validateRecordedAt } from '../../ledger/financial-date';
import { validateOperationKey } from '../../ledger/operation-key';
import { validateLedgerId, requireFields } from '../../ledger/record-validation';
import { validateLedgerEvent, type LedgerEvent } from '../../ledger/ledger-validation';

export type CreditCardCreateCommand = Readonly<{
  kind: 'credit-card'; accountId: string; name: string; currency: Money['currency'];
  creditLimit: string;
  availableLimit: Readonly<{ amount: string; observedAt: string; source: 'manual-confirmed' }>;
  billingDay: number; dueDay: number; confirmedOpeningDebt: string;
  effectiveDate: string; operationKey: string;
  opening: Readonly<{ eventId: string; entryId: string; operationKey: string; recordedAt: string }> | null;
}>;

export type CreditCardMetadata = Readonly<{
  creditLimit: Money;
  availableLimit: Readonly<{ amount: Money; observedAt: string; source: 'manual-confirmed' }>;
  billingDay: number; dueDay: number;
}>;

export type CreditCardOpeningPlan = Readonly<{
  account: Account;
  metadata: CreditCardMetadata;
  effectiveDate: string;
  operationKey: string;
  opening: LedgerEvent | null;
}>;

function parseCardMagnitude(currency: Money['currency'], text: unknown): Money {
  if (!isAccountAmountDraft(currency, text)) throw new RangeError('Invalid card amount or product limit');
  const amount = parseMoney(currency, text);
  if (amount.minorUnits < 0 || amount.minorUnits > accountAmountLimits(currency).openingMagnitude) {
    throw new RangeError('Card amount exceeds product range');
  }
  return amount;
}

function validateCardDay(value: unknown): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 31) {
    throw new RangeError('Invalid card day');
  }
  return value;
}

/** Isolated normal-card create candidate. No existing-history admission, global
 * identity check, durable replay, UI defaults, statement dates or posting.
 * Explicit confirmation is required even for zero debt. Availability is an
 * observed fact, not the source of the ledger amount. */
export function planCreditCardOpening(input: unknown): CreditCardOpeningPlan {
  return planOpening(input, true);
}

/** Structural decoder for retained v3 commands only. Never use as new-write
 * admission; the v3 normal-card constraints stay fixed while product caps
 * and new-name limits may change. A decoded plan is not persisted evidence. */
export function planRetainedCreditCardV3Opening(input: unknown): CreditCardOpeningPlan {
  return planOpening(input, false);
}

function planOpening(input: unknown, newAdmission: boolean): CreditCardOpeningPlan {
  const raw = requireAccountFields(input, ['kind', 'accountId', 'name', 'currency', 'creditLimit',
    'availableLimit', 'billingDay', 'dueDay', 'confirmedOpeningDebt', 'effectiveDate', 'operationKey', 'opening']);
  if (raw.kind !== 'credit-card') throw new TypeError('Expected Credit Card command');
  const account = createAccount({ id: raw.accountId, name: newAdmission ? normalizeNewAccountName(raw.name) : raw.name,
    type: 'credit-card', currency: raw.currency });
  // Shared posting currencies are immutable today. Fail closed if a later
  // registry adds a currency or changes precision outside the v3 contract.
  if (!['INR', 'USD', 'EUR', 'GBP'].includes(account.currency) || postingPrecision(account.currency) !== 2) {
    throw new TypeError('Unsupported Credit Card v3 currency');
  }
  const parse = newAdmission ? parseCardMagnitude : parseMoney;
  const creditLimit = parse(account.currency, raw.creditLimit);
  if (creditLimit.minorUnits === 0) throw new RangeError('Credit limit must be positive');
  const available = requireAccountFields(raw.availableLimit, ['amount', 'observedAt', 'source']);
  if (available.source !== 'manual-confirmed') throw new TypeError('Unsupported availability source');
  const availability = parse(account.currency, available.amount);
  if (availability.minorUnits > creditLimit.minorUnits) throw new RangeError('Unsupported available limit');
  const debt = parse(account.currency, raw.confirmedOpeningDebt);
  // This bounded new-command envelope excludes overlimit cards; it is not a
  // derivation of debt from limit/availability or a rule for historical facts.
  if (debt.minorUnits > creditLimit.minorUnits) throw new RangeError('Overlimit opening requires separate policy');
  const metadata: CreditCardMetadata = Object.freeze({
    creditLimit,
    availableLimit: Object.freeze({ amount: availability, observedAt: validateRecordedAt(available.observedAt),
      source: 'manual-confirmed' as const }),
    billingDay: validateCardDay(raw.billingDay), dueDay: validateCardDay(raw.dueDay),
  });
  const effectiveDate = validateEffectiveDate(raw.effectiveDate);
  const operationKey = validateOperationKey(raw.operationKey);
  let opening: LedgerEvent | null = null;
  if (debt.minorUnits === 0) {
    if (raw.opening !== null) throw new TypeError('Zero opening requires null metadata');
  } else {
    const event = requireAccountFields(raw.opening, ['eventId', 'entryId', 'operationKey', 'recordedAt']);
    const openingKey = validateOperationKey(event.operationKey);
    if (openingKey === operationKey) throw new Error('Create and opening operation keys must differ');
    const eventId = validateLedgerId(event.eventId);
    opening = validateLedgerEvent({ id: eventId, kind: 'opening', effectiveDate,
      operationKey: openingKey, recordedAt: validateRecordedAt(event.recordedAt) }, [
      { id: validateLedgerId(event.entryId), eventId, accountId: account.id,
        money: createMoney(account.currency, -debt.minorUnits) },
    ], [account]);
  }
  return Object.freeze({ account, metadata, effectiveDate, operationKey, opening });
}

/** Opening-only read contract for a caller-supplied verified signed position.
 * Statement evidence is not admitted here. Unknown payable is null, not zero.
 * Do not reapply new-write product caps to already verified positions. */
export function projectCreditCardDebt(verifiedSignedPosition: unknown): Readonly<{ outstanding: Money; balancePayable: null }> {
  const balance = validateMoney(requireFields(verifiedSignedPosition, ['currency', 'minorUnits']));
  if (balance.minorUnits > 0) throw new RangeError('Credit position requires separate policy');
  return Object.freeze({ outstanding: createMoney(balance.currency, -balance.minorUnits), balancePayable: null });
}
