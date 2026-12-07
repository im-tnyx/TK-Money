import { isEventKind, type EventKind } from './event-type';
import { validateEffectiveDate, validateRecordedAt } from './financial-date';
import { validateOperationKey } from './operation-key';
import { requireFields, validateLedgerId } from './record-validation';

type EventBase = Readonly<{ id: string; effectiveDate: string; recordedAt: string; operationKey: string }>;
export type EventHeader = EventBase & (
  Readonly<{ kind: 'opening' }> |
  Readonly<{ kind: Exclude<EventKind, 'opening' | 'reversal'>; replacesEventId?: string }> |
  Readonly<{ kind: 'reversal'; originalEventId: string; replacementEventId?: string }>
);
const fields = ['id', 'kind', 'effectiveDate', 'recordedAt', 'operationKey'] as const;

/** Header validation is structural; cross-event links are checked by history validation. */
export function validateEventHeader(value: unknown): EventHeader {
  if (value === null || typeof value !== 'object' || !Object.hasOwn(value, 'kind')) {
    throw new TypeError('Invalid event header');
  }
  const kind = (value as Record<string, unknown>).kind;
  if (!isEventKind(kind)) throw new TypeError('Unsupported event kind');
  const correction = kind === 'reversal' && Object.hasOwn(value, 'replacementEventId');
  const replacement = kind !== 'opening' && kind !== 'reversal' && Object.hasOwn(value, 'replacesEventId');
  const record = requireFields(value, kind === 'reversal' ? [...fields, 'originalEventId', ...(correction ? ['replacementEventId'] : [])] :
    replacement ? [...fields, 'replacesEventId'] : fields);
  const id = validateLedgerId(record.id);
  const base = { id, effectiveDate: validateEffectiveDate(record.effectiveDate),
    recordedAt: validateRecordedAt(record.recordedAt), operationKey: validateOperationKey(record.operationKey) };
  if (kind === 'reversal') {
    const originalEventId = validateLedgerId(record.originalEventId);
    if (originalEventId === id) throw new Error('Self reversal');
    if (correction) {
      const replacementEventId = validateLedgerId(record.replacementEventId);
      if (replacementEventId === id || replacementEventId === originalEventId) throw new Error('Invalid correction identity');
      return Object.freeze({ ...base, kind, originalEventId, replacementEventId });
    }
    return Object.freeze({ ...base, kind, originalEventId });
  }
  if (replacement) {
    const replacesEventId = validateLedgerId(record.replacesEventId);
    if (replacesEventId === id) throw new Error('Self replacement');
    return Object.freeze({ ...base, kind, replacesEventId });
  }
  return Object.freeze({ ...base, kind });
}
