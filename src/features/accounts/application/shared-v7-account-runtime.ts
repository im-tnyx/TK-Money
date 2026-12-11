import { validateAccount } from '../../../domain/accounts/account';
import { validateAccountId } from '../../../domain/accounts/account-validation';
import { projectCreditCardDebt } from '../../../domain/accounts/credit-card/create-command';
import { captureOutstandingCreditCardCreateSnapshot } from '../../../domain/accounts/credit-card/outstanding-create-codec';
import { projectCreditCardLimitUsage } from '../../../domain/accounts/credit-card/limit-usage';
import { validateMoney } from '../../../domain/money/money';
import { buildAccountOverview, formatAccountAmount } from '../account-overview';
import { buildAccountDetail } from '../account-detail-model';
import type { CurrencyPreferences } from '../../../shared/currency/currency-preference';
import type { AccountSetupSession } from '../account-setup-session';
import { sharedFormContext, validateSharedForm, type SharedFormContext, type SharedFormValue } from './shared-account-form';
import { outstandingCardFormContext, validateOutstandingCardForm, createSyntheticOutstandingCardIdentityFactory,
  type OutstandingCardFormContext, type OutstandingCardFormValue } from './outstanding-card-form';
import { createVersionedAccountRuntime, verifyResult } from './shared-account-runtime';
import { verifySharedV6Result } from './shared-v6-account-runtime';
import { createSyntheticSharedIdentityFactory } from './synthetic-shared-identity';
import type { SharedV7AccountRepository, SharedV7AccountRow, SharedV7CreateCommand, SharedV10AccountRow } from './shared-v6-account-repository';

export type SharedV7FormContext = Readonly<{ kind: 'basic'; context: SharedFormContext }> |
  Readonly<{ kind: 'credit-card'; context: OutstandingCardFormContext }>;
export type SharedV7FormValue = SharedFormValue | OutstandingCardFormValue;

/** Actual retained setup draft, no manual observation or confirmation UI. */
export function sharedV7FormContext(session: AccountSetupSession, currencies: readonly string[], revision: number,
    ready: boolean): SharedV7FormContext {
  return session.group === 'credit-card'
    ? Object.freeze({ kind: 'credit-card', context: outstandingCardFormContext(session, currencies, revision, ready) })
    : Object.freeze({ kind: 'basic', context: sharedFormContext(session, currencies, revision, ready) });
}
export function validateSharedV7Form(form: SharedV7FormContext): SharedV7FormValue | null {
  return form.kind === 'credit-card' ? validateOutstandingCardForm(form.context) :
    form.kind === 'basic' ? validateSharedForm(form.context) : null;
}
function requireV7(condition: unknown): asserts condition {
  if (!condition) throw new Error('Shared V7 result inconsistent');
}
function equal(a: unknown, b: unknown): boolean { return JSON.stringify(a) === JSON.stringify(b); }

/** The port returns already verified storage rows. Also reconcile every Card
 * presentation fact before installing any list, including init and refresh.
 * Do not convert a missing observation into an invented zero or payable. */
export function verifySharedV7Rows(rows: readonly SharedV7AccountRow[]): readonly SharedV7AccountRow[] {
  const seen = new Set<string>();
  for (const row of rows) {
    const account = validateAccount(row.account), balance = validateMoney(row.balance);
    requireV7(account.currency === balance.currency && !seen.has(account.id));
    seen.add(account.id);
    if (account.type !== 'credit-card') {
      requireV7((account.type === 'cash' || account.type === 'bank') &&
        row.cardMetadata === undefined && row.outstandingCardMetadata === undefined &&
        row.cardDebt === undefined && row.cardLimitUsage === undefined);
      continue;
    }
    requireV7(account.status === 'active' && row.paymentModes.length === 0 && row.bankRevision === undefined &&
      equal(row.cardDebt, projectCreditCardDebt(balance)));
    const metadata = row.outstandingCardMetadata ?? row.cardMetadata;
    requireV7(metadata && !(row.outstandingCardMetadata && row.cardMetadata) &&
      metadata.creditLimit.currency === account.currency &&
      Number.isInteger(metadata.billingDay) && metadata.billingDay >= 1 && metadata.billingDay <= 31 &&
      Number.isInteger(metadata.dueDay) && metadata.dueDay >= 1 && metadata.dueDay <= 31);
    const usage = projectCreditCardLimitUsage(metadata.creditLimit, projectCreditCardDebt(balance).outstanding);
    if (row.outstandingCardMetadata) {
      requireV7(equal(row.cardLimitUsage, usage) && !Object.hasOwn(metadata, 'availableLimit'));
    } else {
      const observed = row.cardMetadata!.availableLimit;
      requireV7(observed.source === 'manual-confirmed' && observed.amount.currency === account.currency &&
        validateMoney(observed.amount).minorUnits >= 0 && observed.amount.minorUnits <= metadata.creditLimit.minorUnits &&
        row.cardLimitUsage === undefined);
    }
  }
  return rows;
}

export function verifySharedV7Result(rows: readonly SharedV7AccountRow[], command: SharedV7CreateCommand, accountId: string): void {
  verifySharedV7Rows(rows);
  if (command.kind !== 'credit-card') { verifyResult(rows, command, accountId); return; }
  if (!('payloadVersion' in command)) { verifySharedV6Result(rows, command, accountId); return; }
  const { plan } = captureOutstandingCreditCardCreateSnapshot(command);
  const matches = rows.filter(row => row.account.id === accountId), row = matches[0];
  const expectedBalance = { currency: command.currency, minorUnits: plan.opening?.entries[0].money.minorUnits ?? 0 };
  const debt = projectCreditCardDebt(expectedBalance);
  requireV7(matches.length === 1 && accountId === command.accountId && equal(row.account, plan.account) &&
    equal(row.balance, expectedBalance) && row.cardMetadata === undefined && equal(row.outstandingCardMetadata, plan.metadata) &&
    equal(row.cardDebt, debt) && equal(row.cardLimitUsage, projectCreditCardLimitUsage(plan.metadata.creditLimit, debt.outstanding)));
}

/** Isolated application owner, not a provider or route activation. One
 * existing runtime lease covers Cash, Bank and outstanding-first Card Save.
 * The caller owns an exclusive V7 repository and the live form-origin gate. */
export function createSharedV7AccountRuntime(repository: SharedV7AccountRepository, clock: () => Date = () => new Date()) {
  const basic = createSyntheticSharedIdentityFactory(clock), card = createSyntheticOutstandingCardIdentityFactory(clock);
  const runtime = createVersionedAccountRuntime<SharedV7CreateCommand, SharedV7AccountRow, SharedV7FormContext, SharedV7FormValue>({
    inspect: async () => (await repository.inspect()).create,
    stage: repository.stage, commit: repository.commit, cancel: repository.cancel, acknowledge: repository.acknowledge,
    list: async () => verifySharedV7Rows(await repository.list()), manageCash: repository.manageCash,
  }, { validate: validateSharedV7Form, prepare: value => value.kind === 'credit-card' ? card(value) : basic.prepare(value),
    verify: verifySharedV7Result }, clock, repository.bankLifecycle, repository.inspect);
  return withVerifiedAccountReadSurface(runtime, repository);
}

type ReadSurfaceSnapshot = Readonly<{
  status: string; busy: boolean; recovery: unknown; bankRecovery?: unknown; editor: unknown;
  revision: number; rows: readonly SharedV10AccountRow[] | null;
}>;

/** Shared verified read projection for versioned history-capable runtimes.
 * Version-specific list and result admission remains in each runtime adapter. */
export function withVerifiedAccountReadSurface<T extends Readonly<{ getSnapshot(): ReadSurfaceSnapshot }>>(
    runtime: T, repository: Pick<SharedV7AccountRepository, 'readHistory'>) {
  function readable(view: ReadSurfaceSnapshot) {
    return view.status === 'ready' && !view.busy && !view.recovery && !view.bankRecovery && !view.editor && view.rows !== null;
  }
  return Object.freeze({ ...runtime,
    /** Same overview model used by the existing AccountScreen; no sample data. */
    getOverview(preferences: CurrencyPreferences) {
      const view = runtime.getSnapshot();
      if (!readable(view) || !view.rows) return null;
      return buildAccountOverview(view.rows, preferences.mainCode, money => formatAccountAmount(money, preferences));
    },
    /** Reject stale selection/read results across refresh, recovery, editor or close.
     * Storage also verifies both idle slots and actual account-local entries. */
    async readHistory(accountId: string, displayedRevision: number) {
      const id = validateAccountId(accountId), view = runtime.getSnapshot();
      if (!readable(view) || view.revision !== displayedRevision) return null;
      const row = view.rows?.find(item => item.account.id === id && item.account.status === 'active');
      if (!row) return null;
      const history = await repository.readHistory(id);
      if (runtime.getSnapshot() !== view) return null;
      requireV7(history && equal(history.account, row.account) && equal(history.balance, row.balance) &&
        equal(history.paymentModes, row.paymentModes) && history.bankRevision === row.bankRevision);
      const card = row.outstandingCardMetadata ?? row.cardMetadata;
      requireV7(equal(history.cardTerms, card ? { creditLimit: card.creditLimit, dueDay: card.dueDay, billingDay: card.billingDay } : undefined));
      requireV7(equal(history.loanTerms, row.loanTerms));
      requireV7(equal(history.investmentTerms, row.investmentTerms));
      // Reconcile the same local movement model as the existing detail screen.
      buildAccountDetail(id, history, money => String(money.minorUnits));
      return history;
    },
  });
}
