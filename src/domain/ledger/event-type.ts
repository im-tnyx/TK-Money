export const EVENT_KINDS = Object.freeze(['opening', 'income', 'expense', 'transfer', 'reversal'] as const);
export type EventKind = typeof EVENT_KINDS[number];

export function isEventKind(value: unknown): value is EventKind {
  return EVENT_KINDS.some((kind) => kind === value);
}
