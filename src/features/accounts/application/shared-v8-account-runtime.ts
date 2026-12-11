import { validateAccount } from '../../../domain/accounts/account';
import { captureWalletCreateSnapshot } from '../../../domain/accounts/wallet/create-codec';
import { validateMoney } from '../../../domain/money/money';
import type { AccountSetupSession } from '../account-setup-session';
import { walletFormContext, validateWalletForm, type SharedFormContext, type WalletFormValue } from './shared-account-form';
import { createSyntheticSharedIdentityFactory, createSyntheticWalletIdentityFactory } from './synthetic-shared-identity';
import { createSyntheticOutstandingCardIdentityFactory } from './outstanding-card-form';
import { createVersionedAccountRuntime } from './shared-account-runtime';
import { sharedV7FormContext, validateSharedV7Form, verifySharedV7Rows, verifySharedV7Result,
  withVerifiedAccountReadSurface, type SharedV7FormContext, type SharedV7FormValue } from './shared-v7-account-runtime';
import type { SharedV8AccountRepository, SharedV8AccountRow, SharedV8CreateCommand } from './shared-v6-account-repository';

export type SharedV8FormContext = SharedV7FormContext | Readonly<{ kind: 'wallet'; context: SharedFormContext }>;
export type SharedV8FormValue = SharedV7FormValue | WalletFormValue;

export function sharedV8FormContext(session: AccountSetupSession, currencies: readonly string[], revision: number,
    ready: boolean): SharedV8FormContext {
  return session.group === 'wallet'
    ? Object.freeze({ kind: 'wallet', context: walletFormContext(session, currencies, revision, ready) })
    : sharedV7FormContext(session, currencies, revision, ready);
}

export function validateSharedV8Form(form: SharedV8FormContext): SharedV8FormValue | null {
  return form.kind === 'wallet' ? validateWalletForm(form.context) : validateSharedV7Form(form);
}

function requireV8(condition: unknown): asserts condition {
  if (!condition) throw new Error('Shared V8 result inconsistent');
}
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Wallet is an active basic asset, with no Bank or Card metadata. Keep
 * full V7 verification for every other row; check identity across groups
 * before partitioning so a duplicate cannot disappear from verification. */
export function verifySharedV8Rows(rows: readonly SharedV8AccountRow[]): readonly SharedV8AccountRow[] {
  const seen = new Set<string>();
  for (const row of rows) {
    const account = validateAccount(row.account), balance = validateMoney(row.balance);
    requireV8(!seen.has(account.id) && account.currency === balance.currency);
    seen.add(account.id);
    if (account.type === 'wallet') {
      requireV8(account.status === 'active' && balance.minorUnits >= 0 &&
        Array.isArray(row.paymentModes) && row.paymentModes.length === 0 && row.bankRevision === undefined &&
        row.cardMetadata === undefined && row.outstandingCardMetadata === undefined &&
        row.cardDebt === undefined && row.cardLimitUsage === undefined);
    }
  }
  verifySharedV7Rows(rows.filter(row => row.account.type !== 'wallet'));
  return rows;
}

export function verifySharedV8Result(rows: readonly SharedV8AccountRow[], command: SharedV8CreateCommand, accountId: string): void {
  verifySharedV8Rows(rows);
  requireV8(accountId === command.accountId);
  if (command.kind !== 'wallet') {
    verifySharedV7Result(rows.filter(row => row.account.type !== 'wallet'), command, accountId);
    return;
  }
  const { plan } = captureWalletCreateSnapshot(command);
  const matches = rows.filter(row => row.account.id === accountId);
  requireV8(matches.length === 1 && equal(matches[0].account, plan.account) && equal(matches[0].balance, plan.amount));
}

/** Isolated V8 application candidate: one repository and one existing editor
 * lease/recovery state machine for all four supported groups. No live native
 * owner or migration activation. Wallet uses the real retained basic form,
 * its own v5 command identity, and verified list before acknowledgment. */
export function createSharedV8AccountRuntime(repository: SharedV8AccountRepository, clock: () => Date = () => new Date()) {
  const basic = createSyntheticSharedIdentityFactory(clock);
  const card = createSyntheticOutstandingCardIdentityFactory(clock);
  const wallet = createSyntheticWalletIdentityFactory(clock);
  const runtime = createVersionedAccountRuntime<SharedV8CreateCommand, SharedV8AccountRow, SharedV8FormContext, SharedV8FormValue>({
    inspect: async () => (await repository.inspect()).create,
    stage: repository.stage, commit: repository.commit, cancel: repository.cancel, acknowledge: repository.acknowledge,
    list: async () => verifySharedV8Rows(await repository.list()), manageCash: repository.manageCash,
  }, { validate: validateSharedV8Form,
    prepare: value => value.kind === 'wallet' ? wallet(value) : value.kind === 'credit-card' ? card(value) : basic.prepare(value),
    verify: verifySharedV8Result }, clock, repository.bankLifecycle, repository.inspect);
  return withVerifiedAccountReadSurface(runtime, {
    async readHistory(id) {
      const history = await repository.readHistory(id);
      // Current Wallet storage admits only an opening position; don't show
      // synthetic top-ups, later movements, or a fictitious opening at zero.
      if (history?.account.type === 'wallet') {
        requireV8(history.balance.minorUnits === 0 ? history.movements.length === 0 :
          history.balance.minorUnits > 0 && history.movements.length === 1 &&
          history.movements[0].kind === 'opening' && equal(history.movements[0].money, history.balance));
      }
      return history;
    },
  });
}
