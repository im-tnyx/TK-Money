import { isEventKind, type EventKind } from './event-type';
import { validateEffectiveDate, validateRecordedAt } from './financial-date';
import { validateOperationKey } from './operation-key';
import { requireFields, validateLedgerId } from './record-validation';

type EventBase = Readonly<{ id: string; effectiveDate: string; recordedAt: string; operationKey: string }>;
export type EventHeader = EventBase & (
  Readonly<{ kind: Exclude<EventKind, 'reversal'> }> |
  Readonly<{ kind: 'reversal'; originalEventId: string }>
);
const fields = ['id', 'kind', 'effectiveDate', 'recordedAt', 'operationKey'] as const;

/** Header validation is not posting or reversal authorization. */
export function validateEventHeader(value: unknown): EventHeader {
  if (value === null || typeof value !== 'object' || !Object.hasOwn(value, 'kind')) {
    throw new TypeError('Invalid event header');
  }
  const kind = (value as Record<string, unknown>).kind;
  if (!isEventKind(kind)) throw new TypeError('Unsupported event kind');
  const record = requireFields(value, kind === 'reversal' ? [...fields, 'originalEventId'] : fields);
  const id = validateLedgerId(record.id);
  const base = { id, effectiveDate: validateEffectiveDate(record.effectiveDate),
    recordedAt: validateRecordedAt(record.recordedAt), operationKey: validateOperationKey(record.operationKey) };
  if (kind === 'reversal') {
    const originalEventId = validateLedgerId(record.originalEventId);
    if (originalEventId === id) throw new Error('Self reversal');
    return Object.freeze({ ...base, kind, originalEventId });
  }
  return Object.freeze({ ...base, kind });
}
