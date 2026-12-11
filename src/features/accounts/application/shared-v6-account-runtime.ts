import { captureCreditCardCreateSnapshot } from '../../../domain/accounts/credit-card/create-codec';
import { projectCreditCardDebt } from '../../../domain/accounts/credit-card/create-command';
import { createVersionedAccountRuntime, verifyResult } from './shared-account-runtime';
import { createSyntheticSharedIdentityFactory } from './synthetic-shared-identity';
import { validateSharedV6Form, createSyntheticCreditCardIdentityFactory, type SharedV6FormContext, type SharedV6FormValue } from './shared-v6-account-form';
import type { SharedV6AccountRepository, SharedV6AccountRow, SharedV6CreateCommand } from './shared-v6-account-repository';

export function verifySharedV6Result(rows: readonly SharedV6AccountRow[], command: SharedV6CreateCommand, accountId: string): void {
  if (command.kind !== 'credit-card') { verifyResult(rows, command, accountId); return; }
  const { plan } = captureCreditCardCreateSnapshot(command);
  const matches = rows.filter(row => row.account.id === accountId);
  const row = matches[0];
  const expectedBalance = { currency: command.currency, minorUnits: plan.opening?.entries[0].money.minorUnits ?? 0 };
  if (matches.length !== 1 || accountId !== command.accountId ||
      JSON.stringify(row.account) !== JSON.stringify(plan.account) ||
      row.balance.currency !== expectedBalance.currency || row.balance.minorUnits !== expectedBalance.minorUnits ||
      row.paymentModes.length !== 0 || row.bankRevision !== undefined ||
      JSON.stringify(row.cardMetadata) !== JSON.stringify(plan.metadata) ||
      JSON.stringify(row.cardDebt) !== JSON.stringify(projectCreditCardDebt(expectedBalance))) {
    throw new Error('Saved Credit Card result inconsistent');
  }
}

/** Isolated V6 application composition. Same single editor lease, recovery,
 * Cash and Bank lifecycle controllers as earlier versions. The repository
 * must be exclusively owned by this runtime, never a parallel raw writer. */
export function createSharedV6AccountRuntime(repository: SharedV6AccountRepository, clock: () => Date = () => new Date()) {
  const basic = createSyntheticSharedIdentityFactory(clock);
  const card = createSyntheticCreditCardIdentityFactory(clock);
  return createVersionedAccountRuntime<SharedV6CreateCommand, SharedV6AccountRow, SharedV6FormContext, SharedV6FormValue>({
    inspect: async () => (await repository.inspect()).create,
    stage: repository.stage, commit: repository.commit, cancel: repository.cancel,
    acknowledge: repository.acknowledge, list: repository.list, manageCash: repository.manageCash,
  }, { validate: validateSharedV6Form, prepare: value => value.kind === 'credit-card' ? card(value) : basic.prepare(value),
    verify: verifySharedV6Result }, clock, repository.bankLifecycle, repository.inspect);
}
