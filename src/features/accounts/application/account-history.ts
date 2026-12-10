import type { BankPaymentMode } from '../../../domain/accounts/bank/payment-modes';
import type { Account } from '../../../domain/accounts/account';
import type { EventKind } from '../../../domain/ledger/event-type';
import type { InvestmentReadTerms } from '../../../domain/accounts/investment/read-terms';
import type { LoanReadTerms } from '../../../domain/accounts/loan/read-terms';
import type { Money } from '../../../domain/money/money';

/** Read-only account-local movement. No counterpart metadata or mutable balance. */
export type AccountMovement = Readonly<{
  id: string; accountId: string; kind: EventKind; effectiveDate: string; recordedAt: string; money: Money;
}>;
export type CreditCardDetailTerms = Readonly<{ creditLimit: Money; dueDay: number; billingDay?: number }>;
export type AccountHistory = Readonly<{ account: Account; balance: Money; movements: readonly AccountMovement[]; cardTerms?: CreditCardDetailTerms; loanTerms?: LoanReadTerms; investmentTerms?: InvestmentReadTerms }>;
export type SharedAccountHistory = AccountHistory & Readonly<{ paymentModes: readonly BankPaymentMode[]; bankRevision?: number }>;
export type AccountDetailTarget = Readonly<{ accountId: string; source: 'saved' | 'sample' }>;
