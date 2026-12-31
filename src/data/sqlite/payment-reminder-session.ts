import type { ReadSession } from './database';

// V11 preserves the V10 financial contract. This transaction-scoped capability
// permits its readers/writers to verify the actual additive V11 schema. It never
// changes PRAGMA, filters schema objects or escapes the owning manager callback.
const active = new WeakMap<ReadSession, { version: 11 | 12 | 13; count: number }>();
export function paymentReminderSessionVersion(session: ReadSession): 11 | 12 | 13 | null { return active.get(session)?.version ?? null; }
export function isPaymentReminderSession(session: ReadSession): boolean { return active.has(session); }
export async function withPaymentReminderSession<S extends ReadSession, T>(session: S,
    verify: (session: ReadSession) => Promise<void>, work: (session: S) => Promise<T>, version: 11 | 12 | 13 = 11): Promise<T> {
  await verify(session);
  const scope = active.get(session) ?? { version, count: 0 };
  if (scope.version !== version) throw new Error('Conflicting reminder session version');
  active.set(session, scope);
  scope.count++;
  try { return await work(session); }
  finally { if (--scope.count === 0) active.delete(session); }
}
