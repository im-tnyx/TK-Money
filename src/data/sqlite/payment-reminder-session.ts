import type { ReadSession } from './database';

// V11 preserves the V10 financial contract. This transaction-scoped capability
// permits its readers/writers to verify the actual additive V11 schema. It never
// changes PRAGMA, filters schema objects or escapes the owning manager callback.
const active = new WeakMap<ReadSession, 11 | 12 | 13>();
export function paymentReminderSessionVersion(session: ReadSession): 11 | 12 | 13 | null { return active.get(session) ?? null; }
export function isPaymentReminderSession(session: ReadSession): boolean { return active.has(session); }
export async function withPaymentReminderSession<S extends ReadSession, T>(session: S,
    verify: (session: ReadSession) => Promise<void>, work: (session: S) => Promise<T>, version: 11 | 12 | 13 = 11): Promise<T> {
  await verify(session);
  active.set(session, version);
  try { return await work(session); } finally { active.delete(session); }
}
