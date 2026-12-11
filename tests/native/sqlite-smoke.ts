import { createCashRepository } from '../../src/data/accounts/cash-repository';
import { SqliteFoundationError, type createSqliteDatabase, type ReadSession, type SqliteValue } from '../../src/data/sqlite/database';
import { CASH_CREATE_PAYLOAD_VERSION, prepareCashCreate, type CashCreateCommand } from '../../src/domain/accounts/cash/create-command';

/** Reserved synthetic-only v1 file. Never supply a production database or real data. */
export const SQLITE_SMOKE_NAME = 'tk-money-c1f-native-smoke-v1.db';
type Database = ReturnType<typeof createSqliteDatabase>;
type OpenFixture = (name: typeof SQLITE_SMOKE_NAME) => Database;
const command: CashCreateCommand = Object.freeze({ kind: 'cash', name: 'Synthetic Cash Smoke', currency: 'INR', openingAmount: '12.34',
  effectiveDate: '2026-12-07', accountId: 'smoke-cash-v1', operationKey: 'smoke-create-v1',
  opening: Object.freeze({ eventId: 'smoke-event-v1', entryId: 'smoke-entry-v1', operationKey: 'smoke-opening-v1', recordedAt: '2026-12-07T12:00:00.000Z' }) });
const plan = prepareCashCreate(command);
const tables = ['accounts', 'ledger_events', 'ledger_entries', 'account_create_operations'] as const;
let active = false;

function requireFixture(condition: unknown): asserts condition {
  if (!condition) throw new Error('SQLite synthetic fixture mismatch');
}
async function count(session: ReadSession, sql: string, params: readonly SqliteValue[] = []): Promise<number> {
  const n = (await session.first<{ n: number }>(sql, params))?.n;
  requireFixture(typeof n === 'number' && Number.isSafeInteger(n) && n >= 0);
  return n;
}

/** Reject unknown or modified rows before any fixture write. The filename must also be isolated by the caller. */
async function verify(database: Database): Promise<'fresh' | 'existing'> {
  const state = await database.read(async s => {
    requireFixture((await s.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version === 1);
    requireFixture((await s.first<{ foreign_keys: number }>('PRAGMA foreign_keys', []))?.foreign_keys === 1);
    requireFixture(await s.first('PRAGMA foreign_key_check', []) === null);
    const objects = await s.all<{ type: string; name: string }>("SELECT type,name FROM sqlite_schema WHERE substr(name,1,7) <> 'sqlite_' ORDER BY type,name", []);
    requireFixture(objects.map(row => row.type + ':' + row.name).join(',') === 'index:accounts_type_status,index:ledger_entries_account,index:ledger_entries_event,table:account_create_operations,table:accounts,table:ledger_entries,table:ledger_events');
    const counts = await Promise.all(tables.map(table => count(s, 'SELECT count(*) AS n FROM ' + table)));
    if (counts.every(n => n === 0)) return 'fresh' as const;
    requireFixture(counts.every(n => n === 1));
    requireFixture(await count(s, 'SELECT count(*) AS n FROM accounts WHERE id=? AND name=? AND type=? AND currency=? AND status=?', [command.accountId, command.name, 'cash', 'INR', 'active']) === 1);
    const opening = command.opening!;
    requireFixture(await count(s, 'SELECT count(*) AS n FROM ledger_events WHERE id=? AND kind=? AND effective_date=? AND recorded_at=? AND operation_key=? AND original_event_id IS NULL AND replacement_event_id IS NULL AND replaces_event_id IS NULL', [opening.eventId, 'opening', command.effectiveDate, opening.recordedAt, opening.operationKey]) === 1);
    requireFixture(await count(s, 'SELECT count(*) AS n FROM ledger_entries WHERE id=? AND event_id=? AND account_id=? AND currency=? AND minor_units=?', [opening.entryId, opening.eventId, command.accountId, 'INR', 1234]) === 1);
    requireFixture(await count(s, 'SELECT count(*) AS n FROM account_create_operations WHERE operation_key=? AND payload_version=? AND canonical_payload=? AND result_account_id=?', [command.operationKey, CASH_CREATE_PAYLOAD_VERSION, plan.canonicalPayload, command.accountId]) === 1);
    return 'existing' as const;
  });
  const rows = await createCashRepository(database).list();
  requireFixture(state === 'fresh' ? rows.length === 0 : rows.length === 1 && rows[0].account.id === command.accountId && rows[0].balance.currency === 'INR' && rows[0].balance.minorUnits === 1234);
  return state;
}

async function verifyRollback(database: Database): Promise<void> {
  let inserted = false;
  let rejected = false;
  try {
    await database.write(async s => {
      const result = await s.run('INSERT INTO accounts(id,name,type,currency,status) VALUES (?,?,?,?,?)', ['smoke-rollback-account', 'Synthetic rollback', 'cash', 'INR', 'active']);
      requireFixture(result.changes === 1);
      inserted = true;
      await s.run('INSERT INTO ledger_entries(id,event_id,account_id,currency,minor_units) VALUES (?,?,?,?,?)', ['smoke-rollback-entry', 'smoke-missing-event', 'smoke-rollback-account', 'INR', 100]);
    });
  } catch (error) {
    if (!(error instanceof SqliteFoundationError) || error.code !== 'statement') throw error;
    rejected = true;
  }
  requireFixture(inserted && rejected);
  requireFixture(await verify(database) === 'existing');
}

/** Manual diagnostic, never imported by the app root or called automatically. No reset/delete or real data. */
export async function runSqliteSmokeFixture(openFixture: OpenFixture): Promise<Readonly<{ status: 'pass'; initialState: 'fresh' | 'existing' }>> {
  if (active) throw new Error('SQLite smoke already running');
  active = true;
  try {
    let initialState: 'fresh' | 'existing';
    const first = openFixture(SQLITE_SMOKE_NAME);
    try {
      await first.initialize();
      initialState = await verify(first);
      const result = await createCashRepository(first).create(command);
      requireFixture(result.status === (initialState === 'fresh' ? 'created' : 'replayed') && result.accountId === command.accountId);
      requireFixture(await verify(first) === 'existing');
      await verifyRollback(first);
    } finally { await first.close(); }
    // A new manager and fresh native connection, not an in-memory cached list.
    const reopened = openFixture(SQLITE_SMOKE_NAME);
    try {
      await reopened.initialize();
      requireFixture(await verify(reopened) === 'existing');
      const result = await createCashRepository(reopened).create(command);
      requireFixture(result.status === 'replayed' && result.accountId === command.accountId);
      requireFixture(await verify(reopened) === 'existing');
    } finally { await reopened.close(); }
    return Object.freeze({ status: 'pass', initialState });
  } catch {
    throw new Error('SQLite synthetic smoke failed; preserve the fixture and investigate');
  } finally { active = false; }
}
