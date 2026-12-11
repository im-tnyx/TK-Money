import { validateEffectiveDate, validateRecordedAt } from '../../../../domain/ledger/financial-date';
import { localCalendarToday } from '../../calendar-date-draft';
import type { CashFormValue } from './cash-form';
import type { CashIdentity } from './cash-save-controller';

/** Reserved test namespace only. Not a production identity provider. A collision
 * after a JS restart fails closed in the journal; never re-key a pending command.
 */
export function createSyntheticCashIdentityFactory(clock: () => Date = () => new Date()) {
  let sequence = 0;
  function allocate(now: Date): string {
    const millis = now.getTime();
    if (!Number.isSafeInteger(millis) || !Number.isSafeInteger(sequence + 1)) throw new Error('Synthetic identity unavailable');
    return 'synthetic-c1j:' + millis + ':' + ++sequence;
  }
  return Object.freeze({
    editorId: () => 'editor:' + allocate(clock()),
    prepareIdentity(value: CashFormValue): CashIdentity {
      const now = clock();
      const effectiveDate = validateEffectiveDate(localCalendarToday(now));
      const recordedAt = validateRecordedAt(now.toISOString());
      const id = allocate(now);
      return Object.freeze({
        accountId: 'account:' + id,
        operationKey: 'create:' + id,
        effectiveDate,
        opening: value.minorUnits === 0 ? null : Object.freeze({
          eventId: 'event:' + id, entryId: 'entry:' + id, operationKey: 'opening:' + id, recordedAt,
        }),
      });
    },
  });
}
