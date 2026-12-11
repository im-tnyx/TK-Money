import { requireAccountFields } from '../../../domain/accounts/account-validation';
import { captureNewBankLifecycle } from '../../../domain/accounts/bank/lifecycle-codec';
import type { BankLifecycleCommand } from '../../../domain/accounts/bank/lifecycle-command';
import type { BankMetadataIntent, BankPaymentModeIntent } from './bank-lifecycle-journal';
import { captureNewWalletCreate, WALLET_CREATE_PAYLOAD_VERSION, type WalletCreateCommand } from '../../../domain/accounts/wallet/create-codec';
import { captureNewBankCreate } from '../../../domain/accounts/bank/create-codec';
import { prepareCashCreate } from '../../../domain/accounts/cash/create-command';
import { validateEffectiveDate, validateRecordedAt } from '../../../domain/ledger/financial-date';
import { postingPrecision } from '../../../domain/money/currency';
import { localCalendarToday } from '../calendar-date-draft';
import type { SharedFormValue, WalletFormValue } from './shared-account-form';
import type { SharedCreateCommand } from './shared-account-repository';

/** One instance per synthetic V3 application owner. Not a production identity
 * provider. New purpose-scoped namespace; the legacy V2 identity is unchanged. */
export function createSyntheticSharedIdentityFactory(clock: () => Date = () => new Date()) {
  let sequence = 0;
  let lifecycleSequence = 0;
  function allocateLifecycleKey(value: { accountId: string; expectedRevision: number }): string {
    const millis = clock().getTime();
    if (!Number.isSafeInteger(millis) || !Number.isSafeInteger(lifecycleSequence + 1)) throw new Error('Synthetic identity unavailable');
    return 'lifecycle:synthetic-c3f5:' + JSON.stringify([value.accountId, value.expectedRevision, millis, ++lifecycleSequence]);
  }
  return Object.freeze({
    /** Synthetic-only allocation after confirmation. The journal checks durable
     * collisions; never generate a replacement identity on uncertainty. */
    prepareBankMetadata(value: BankMetadataIntent): BankLifecycleCommand {
      if (value.kind !== 'bank.rename' && value.kind !== 'bank.archive') throw new TypeError('Unsupported metadata intent');
      requireAccountFields(value, value.kind === 'bank.rename'
        ? ['accountId', 'expectedRevision', 'kind', 'name'] : ['accountId', 'expectedRevision', 'kind']);
      const operationKey = allocateLifecycleKey(value);
      return captureNewBankLifecycle({ ...value, operationKey }).command;
    },
    prepareBankPaymentMode(value: BankPaymentModeIntent): BankLifecycleCommand {
      if (value.kind !== 'bank.mode.add' && value.kind !== 'bank.mode.edit' && value.kind !== 'bank.mode.delete') throw new TypeError('Unsupported mode intent');
      requireAccountFields(value, ['accountId', 'expectedRevision', 'kind', value.kind === 'bank.mode.delete' ? 'modeId' : 'mode']);
      if (value.kind !== 'bank.mode.delete') requireAccountFields(value.mode, value.kind === 'bank.mode.add' ? ['name', 'kind'] : ['id', 'name', 'kind']);
      const operationKey = allocateLifecycleKey(value);
      return captureNewBankLifecycle(value.kind === 'bank.mode.add'
        ? { ...value, operationKey, mode: { ...value.mode, id: 'mode:' + operationKey } }
        : { ...value, operationKey }).command;
    },
    prepare(value: SharedFormValue): SharedCreateCommand {
      const now = clock();
      const millis = now.getTime();
      if (!Number.isSafeInteger(millis) || !Number.isSafeInteger(sequence + 1)) throw new Error('Synthetic identity unavailable');
      const effectiveDate = validateEffectiveDate(localCalendarToday(now));
      const recordedAt = validateRecordedAt(now.toISOString());
      const id = 'synthetic-c3d:' + value.kind + ':' + millis + ':' + ++sequence;
      const opening = value.minorUnits === 0 ? null : Object.freeze({
        eventId: 'event:' + id, entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt,
      });
      const common = { name: value.name, currency: value.currency, openingAmount: value.commandOpeningAmount,
        effectiveDate, operationKey: 'create:' + id, accountId: 'account:' + id, opening };
      if (value.kind === 'bank') {
        return captureNewBankCreate({ kind: 'bank', ...common, paymentModes: value.appliedModes.map(mode => ({
          id: 'mode:' + id + ':' + mode.id, name: mode.name, kind: mode.kind,
        })) }).command;
      }
      const plan = prepareCashCreate({ kind: 'cash', ...common });
      if (plan.amount.minorUnits !== value.minorUnits) throw new Error('Invalid Cash amount');
      const precision = postingPrecision(plan.amount.currency);
      const digits = String(plan.amount.minorUnits).padStart(precision + 1, '0');
      const openingAmount = precision === 0 ? digits : digits.slice(0, -precision) + '.' + digits.slice(-precision);
      return Object.freeze({ kind: 'cash', ...common, openingAmount });
    },
  });
}

/** Isolated Wallet identity candidate after future runtime live-origin admission.
 * Existing Cash/Bank identity factory and native Save route remain unchanged. */
export function createSyntheticWalletIdentityFactory(clock: () => Date = () => new Date()) {
  let sequence = 0;
  return (value: WalletFormValue): WalletCreateCommand => {
    if (value.kind !== 'wallet' || value.appliedModes.length !== 0) throw new TypeError('Invalid Wallet intent');
    const now = clock(), millis = now.getTime();
    if (!Number.isSafeInteger(millis) || !Number.isSafeInteger(sequence + 1)) throw new Error('Synthetic Wallet identity unavailable');
    const effectiveDate = validateEffectiveDate(localCalendarToday(now)), recordedAt = validateRecordedAt(now.toISOString());
    const id = 'synthetic-c4:wallet:' + millis + ':' + ++sequence;
    const captured = captureNewWalletCreate({ kind: 'wallet', payloadVersion: WALLET_CREATE_PAYLOAD_VERSION,
      accountId: 'account:' + id, name: value.name, currency: value.currency, openingAmount: value.commandOpeningAmount,
      effectiveDate, operationKey: 'create:' + id,
      opening: value.minorUnits === 0 ? null : { eventId: 'event:' + id, entryId: 'entry:' + id,
        operationKey: 'opening:' + id, recordedAt } });
    if (captured.plan.amount.minorUnits !== value.minorUnits) throw new Error('Invalid Wallet opening amount');
    return captured.command;
  };
}
