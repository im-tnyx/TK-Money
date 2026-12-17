import { validateBackupPayload, type BackupPayload } from '../backup/container';
export const RECORD_FIELDS = ['format', 'record_type', 'record_id', 'account_id', 'name', 'account_type', 'currency', 'status', 'event_id', 'event_kind', 'effective_date', 'recorded_at', 'minor_units'] as const;
export type FinancialRecord = Record<typeof RECORD_FIELDS[number], string>;
export const RECORD_FORMAT = 'tk-money-records-v2';
export const MAX_RECORDS = 10000, MAX_RECORD_BYTES = 4 * 1024 * 1024;
export function validateRecords(rows: unknown): asserts rows is FinancialRecord[] {
  if (!Array.isArray(rows) || rows.length > MAX_RECORDS) throw Error('Record limit exceeded');
  const ids = new Set<string>();
  for (const row of rows) {
    if (!row || Object.keys(row).sort().join(',') !== [...RECORD_FIELDS].sort().join(',') || RECORD_FIELDS.some(k => typeof row[k] !== 'string' || row[k].length > 4096 || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/u.test(row[k])) || row.format !== RECORD_FORMAT ||
      !['account', 'entry'].includes(row.record_type) || !row.record_id || !row.account_id || !/^-?(0|[1-9]\d*)$/.test(row.minor_units)) throw Error('Unsupported financial mapping');
    const id = row.record_type + ':' + row.record_id; if (ids.has(id)) throw Error('Duplicate record'); ids.add(id);
  }
}
/** Public financial mapping: excludes security metadata, immutable evidence,
 * operation receipts, reminder preferences and all app/provider credentials. */
export function publicFinancialRecords(payload: BackupPayload): FinancialRecord[] {
  validateBackupPayload(payload);
  const tables = new Map(payload.database.tables.map(t => [t.name, t.rows.map(r => Object.fromEntries(t.columns.map((c, i) => [c, r[i].value ?? '']))) ]));
  const blank = (): FinancialRecord => Object.fromEntries(RECORD_FIELDS.map(k => [k, k === 'format' ? RECORD_FORMAT : ''])) as FinancialRecord;
  const entries = tables.get('ledger_entries')!, events = new Map(tables.get('ledger_events')!.map(e => [e.id, e]));
  const accounts = tables.get('accounts')!; if (accounts.length + entries.length > MAX_RECORDS) throw Error('Record limit exceeded');
  const balances = new Map<string, bigint>(); for (const e of entries) balances.set(e.account_id, (balances.get(e.account_id) ?? 0n) + BigInt(e.minor_units));
  const byId = new Map(accounts.map(a => [a.id, a]));
  const result: FinancialRecord[] = accounts.map(a => ({ ...blank(), record_type: 'account', record_id: a.id, account_id: a.id, name: a.name, account_type: a.type, currency: a.currency, status: a.status,
    minor_units: (balances.get(a.id) ?? 0n).toString() }));
  for (const e of entries) { const a = byId.get(e.account_id)!, event = events.get(e.event_id)!;
    result.push({ ...blank(), record_type: 'entry', record_id: e.id, account_id: a.id, name: '', account_type: a.type, currency: e.currency, status: a.status, event_id: e.event_id,
      event_kind: event.kind, effective_date: event.effective_date, recorded_at: event.recorded_at, minor_units: e.minor_units }); }
  validateRecords(result); return result;
}
