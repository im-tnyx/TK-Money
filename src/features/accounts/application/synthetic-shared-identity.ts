import { captureNewBankCreate } from '../../../domain/accounts/bank/create-codec';
import { prepareCashCreate } from '../../../domain/accounts/cash/create-command';
import { validateEffectiveDate, validateRecordedAt } from '../../../domain/ledger/financial-date';
import { postingPrecision } from '../../../domain/money/currency';
import { localCalendarToday } from '../calendar-date-draft';
import type { SharedFormValue } from './shared-account-form';
import type { SharedCreateCommand } from './shared-account-repository';

/** One instance per synthetic V3 application owner. Not a production identity
 * provider. New purpose-scoped namespace; the legacy V2 identity is unchanged. */
export function createSyntheticSharedIdentityFactory(clock: () => Date = () => new Date()) {
  let sequence = 0;
  return Object.freeze({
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
