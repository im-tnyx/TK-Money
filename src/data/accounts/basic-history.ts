import { validateBasicLedgerHistory, type BasicLedgerHistory } from '../../domain/ledger/history';
import type { ReadSession } from '../sqlite/database';

type HeaderRow = Readonly<{
  id: string; kind: string; effective_date: string; recorded_at: string; operation_key: string;
  original_event_id: string | null; replacement_event_id: string | null; replaces_event_id: string | null;
}>;
type EntryRow = Readonly<{ id: string; event_id: string; account_id: string; currency: string; minor_units: number }>;

/** Read every persisted account, event and entry; assemble candidates only.
 * No domain or receipt admission is implied. Never discard unlinked rows. */
export async function loadLedgerRecordCandidates(session: ReadSession) {
  const accounts = await session.all<unknown>('SELECT id,name,type,currency,status FROM accounts ORDER BY id', []);
  const headers = await session.all<HeaderRow>('SELECT id,kind,effective_date,recorded_at,operation_key,original_event_id,replacement_event_id,replaces_event_id FROM ledger_events ORDER BY id', []);
  const rows = await session.all<EntryRow>('SELECT id,event_id,account_id,currency,minor_units FROM ledger_entries ORDER BY id', []);
  const entries = new Map<string, unknown[]>();
  for (const row of headers) {
    if (entries.has(row.id)) throw new Error('Duplicate event row');
    entries.set(row.id, []);
  }
  for (const row of rows) {
    const target = entries.get(row.event_id);
    if (!target) throw new Error('Unlinked ledger entry');
    target.push({ id: row.id, eventId: row.event_id, accountId: row.account_id,
      money: { currency: row.currency, minorUnits: row.minor_units } });
  }
  const events = headers.map(row => ({ header: { id: row.id, kind: row.kind, effectiveDate: row.effective_date,
    recordedAt: row.recorded_at, operationKey: row.operation_key,
    ...(row.original_event_id !== null ? { originalEventId: row.original_event_id } : {}),
    ...(row.replacement_event_id !== null ? { replacementEventId: row.replacement_event_id } : {}),
    ...(row.replaces_event_id !== null ? { replacesEventId: row.replaces_event_id } : {}) }, entries: entries.get(row.id) }));
  return { accounts, events };
}

/** Legacy basic admission remains unchanged; special account history fails closed. */
export async function loadBasicHistory(session: ReadSession): Promise<BasicLedgerHistory> {
  const { accounts, events } = await loadLedgerRecordCandidates(session);
  return validateBasicLedgerHistory(accounts, events);
}
