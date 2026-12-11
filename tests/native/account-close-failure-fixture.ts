/** Disposable actual native close failure harness. No product provider or retained Account file. */
import { SqliteFoundationError, type SqliteDriver } from '../../src/data/sqlite/database';
import { createExpoSqliteOpener, type ExpoSqliteConnection } from '../../src/data/sqlite/expo-driver';
import { createProcessExclusiveConnectionOpener } from '../../src/data/sqlite/native-database';
import { ACCOUNT_CLOSE_FAILURE_DIRECTORY, ACCOUNT_CLOSE_FAILURE_NAME, ACCOUNT_CLOSE_FAILURE_RECEIPT_NAME } from './account-safety-fixture';

const options = Object.freeze({ useNewConnection: true as const, enableChangeListener: false as const });
const failureOptions = Object.freeze({ ...options, finalizeUnusedStatementsBeforeClosing: false as const });
type Name = typeof ACCOUNT_CLOSE_FAILURE_NAME | typeof ACCOUNT_CLOSE_FAILURE_RECEIPT_NAME;
type Connection = ExpoSqliteConnection & Readonly<{
  databasePath: string;
  isInTransactionAsync(): Promise<boolean>;
  prepareAsync(sql: string): Promise<object>;
}>;
export type CloseFailureDependencies = Readonly<{
  reserveFresh: () => Promise<string>;
  locateExisting: () => Promise<string>;
  open: (name: Name, settings: typeof options & { finalizeUnusedStatementsBeforeClosing?: false }, directory: string) => Promise<Connection>;
}>;
type Stage = 'process' | 'reservation' | 'open' | 'baseline' | 'prepare' | 'native-close' | 'guard' | 'receipt' | 'recovery' | 'close';
export const CLOSE_FAILURE_READY_ASSERTIONS = 'native=SQLITE_BUSY(5); open=1; close=1; prepared=1; operations=12; guard=terminal; retry/reopen/read/write=denied; witness=closed';
export const CLOSE_FAILURE_RECOVERY_ASSERTIONS = 'balance=10000; schema=1; receipts=1 (seed=10000); integrity=ok; witness=verified; closed=both';
export type CloseFailureResult = Readonly<
  { status: 'ready'; stage: 'sqlite-busy-terminal'; assertions: typeof CLOSE_FAILURE_READY_ASSERTIONS } |
  { status: 'pass'; assertions: typeof CLOSE_FAILURE_RECOVERY_ASSERTIONS } |
  { status: 'blocked'; stage: Stage }
>;

const accountSchema = 'CREATE TABLE close_accounts(id TEXT PRIMARY KEY, balance INTEGER NOT NULL)';
const receiptSchema = 'CREATE TABLE close_receipts(id TEXT PRIMARY KEY, delta INTEGER NOT NULL)';
const markerSchema = 'CREATE TABLE close_marker(id INTEGER PRIMARY KEY CHECK(id=1), phase TEXT NOT NULL, code INTEGER NOT NULL, opens INTEGER NOT NULL, closes INTEGER NOT NULL, prepared INTEGER NOT NULL, operations INTEGER NOT NULL, guard TEXT NOT NULL)';
const marker = 'sqlite-busy-terminal-v1';
const schemaQuery = "SELECT name, type, sql FROM sqlite_schema WHERE substr(name,1,7) <> 'sqlite_' ORDER BY name";

function requireState(value: unknown): asserts value {
  if (!value) throw new Error('Disposable close failure fixture mismatch');
}
function equal(actual: unknown, expected: unknown) {
  requireState(JSON.stringify(actual) === JSON.stringify(expected));
}
function validDirectory(directory: string) {
  return /^\/[A-Za-z0-9._/-]+$/u.test(directory) && directory.endsWith('/' + ACCOUNT_CLOSE_FAILURE_DIRECTORY) &&
    directory.slice(1).split('/').every(part => part && part !== '.' && part !== '..');
}

/** Pinned SDK exposes generic native code plus SQLite error text. Only classify
 * code 5 with the outstanding-statement close diagnostic, not generic lock BUSY.
 * The caller must have captured this from the sole raw native close invocation. */
export function isOutstandingStatementCloseBusy(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = (error as Error & { code?: unknown }).code;
  return code === 'ERR_INTERNAL_SQLITE_ERROR' &&
    /\bError code 5:\s*unable to close due to unfinalized statements or unfinished backups\b/iu.test(error.message);
}
async function denied(action: () => unknown): Promise<boolean> {
  try { await action(); return false; }
  catch (error) { return error instanceof SqliteFoundationError && error.code === 'unusable'; }
}
async function schema(db: SqliteDriver, expected: string[][]) {
  const rows = await db.all<{ name: string; type: string; sql: string }>(schemaQuery, []);
  equal(rows.map(row => [row.name, row.type, row.sql]), expected);
}
async function version(db: SqliteDriver, expected: number) {
  equal((await db.all<{ user_version: number }>('PRAGMA user_version', [])).map(row => row.user_version), [expected]);
}
async function integrity(db: SqliteDriver) {
  equal((await db.all<{ integrity_check: string }>('PRAGMA integrity_check', [])).map(row => row.integrity_check), ['ok']);
}
async function payload(db: SqliteDriver) {
  await schema(db, [['close_accounts', 'table', accountSchema], ['close_receipts', 'table', receiptSchema]]);
  await version(db, 1);
  const accounts = await db.all<{ id: string; balance: number }>('SELECT id, balance FROM close_accounts ORDER BY id', []);
  equal(accounts.map(row => [row.id, row.balance]), [['synthetic-account', 10000]]);
  const receipts = await db.all<{ id: string; delta: number }>('SELECT id, delta FROM close_receipts ORDER BY id', []);
  equal(receipts.map(row => [row.id, row.delta]), [['seed', 10000]]);
  await integrity(db);
}
async function receipt(db: SqliteDriver) {
  await schema(db, [['close_marker', 'table', markerSchema]]);
  await version(db, 1);
  const rows = await db.all<{ id: number; phase: string; code: number; opens: number; closes: number; prepared: number; operations: number; guard: string }>('SELECT id, phase, code, opens, closes, prepared, operations, guard FROM close_marker ORDER BY id', []);
  equal(rows.map(row => [row.id, row.phase, row.code, row.opens, row.closes, row.prepared, row.operations, row.guard]),
    [[1, marker, 5, 1, 1, 1, 12, 'terminal']]);
  await integrity(db);
}
async function durable(db: SqliteDriver) {
  await db.exec('PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL;');
  equal((await db.all<{ journal_mode: string }>('PRAGMA journal_mode', [])).map(row => row.journal_mode), ['delete']);
  equal((await db.all<{ synchronous: number }>('PRAGMA synchronous', [])).map(row => row.synchronous), [2]);
}
async function readOnlyQueries(db: SqliteDriver) {
  await db.exec('PRAGMA query_only=ON;');
  equal((await db.all<{ query_only: number }>('PRAGMA query_only', [])).map(row => row.query_only), [1]);
}

/** The failed target and statement stay strongly held until external process death.
 * All arm outcomes consume the session; no target cleanup/retry is attempted.
 * The UI must hold even on a blocked arm. PID evidence is still required. */
export function createAccountCloseFailureSession(deps: CloseFailureDependencies) {
  let attempted = false;
  const held: object[] = [];
  async function openPlain(name: Name, directory: string, opened: Connection[]) {
    let native: Connection | undefined;
    const driver = await createExpoSqliteOpener(async (actualName, settings, actualDirectory) => {
      requireState(actualName === name && actualDirectory === directory);
      native = await deps.open(name, settings, directory);
      opened.push(native);
      requireState(native.databasePath === directory + '/' + name);
      return native;
    }, { name, directory })();
    requireState(native);
    return { driver, native };
  }
  async function cleanup(opened: Connection[]) {
    while (opened.length) {
      const db = opened.pop()!;
      try { await db.closeAsync(); } catch { /* preserve blocked outcome; never retry */ }
    }
  }
  async function arm(): Promise<CloseFailureResult> {
    if (attempted || held.length) return { status: 'blocked', stage: 'process' };
    attempted = true;
    let stage: Stage = 'reservation';
    const opened: Connection[] = []; // Witness only, never the target.
    const counts = { opens: 0, closes: 0, prepared: 0, operations: 0 };
    let nativeBusy = false;
    let closeAttempted = false;
    // Independent diagnostic safety latch: a broken product guard must not reach
    // SQLite after the first close attempt. Increment boundary counters first so
    // an accidental raw invocation still fails the guard/counter assertions.
    const beforeRawOperation = () => { counts.operations++; requireState(!closeAttempted); };
    let target: Connection | undefined;
    try {
      const directory = await deps.reserveFresh();
      requireState(validDirectory(directory));
      stage = 'open';
      const raw = createExpoSqliteOpener(async (name, settings, path) => {
        requireState(name === ACCOUNT_CLOSE_FAILURE_NAME && path === directory);
        counts.opens++;
        requireState(!closeAttempted);
        const native = await deps.open(ACCOUNT_CLOSE_FAILURE_NAME, { ...settings, ...failureOptions }, directory);
        target = native;
        held.push(native);
        requireState(native.databasePath === directory + '/' + ACCOUNT_CLOSE_FAILURE_NAME);
        return {
          execAsync: async sql => { beforeRawOperation(); await native.execAsync(sql); },
          getFirstAsync: async <T>(sql: string, params: Parameters<ExpoSqliteConnection['getFirstAsync']>[1]) => {
            beforeRawOperation(); return native.getFirstAsync<T>(sql, params);
          },
          getAllAsync: async <T>(sql: string, params: Parameters<ExpoSqliteConnection['getAllAsync']>[1]) => {
            beforeRawOperation(); return native.getAllAsync<T>(sql, params);
          },
          runAsync: async (sql, params) => { beforeRawOperation(); return native.runAsync(sql, params); },
          closeAsync: async () => {
            counts.closes++;
            requireState(!closeAttempted);
            closeAttempted = true;
            try { await native.closeAsync(); }
            catch (error) { nativeBusy = isOutstandingStatementCloseBusy(error); throw error; }
          },
        };
      }, { name: ACCOUNT_CLOSE_FAILURE_NAME, directory });
      const runtime = {};
      held.push(runtime); // Preserve the isolated registry and its terminal lease for this session.
      const open = createProcessExclusiveConnectionOpener(raw, { owner: {}, version: 'v3', runtime });
      const writer = await open();
      held.push(writer);
      requireState(target);
      stage = 'baseline';
      await schema(writer, []);
      await version(writer, 0);
      await durable(writer);
      await writer.exec("BEGIN IMMEDIATE; " + accountSchema + "; " + receiptSchema +
        "; INSERT INTO close_accounts VALUES ('synthetic-account',10000);" +
        " INSERT INTO close_receipts VALUES ('seed',10000); PRAGMA user_version=1; COMMIT;");
      await payload(writer);
      beforeRawOperation();
      requireState(!await target.isInTransactionAsync());
      stage = 'prepare';
      counts.prepared++;
      const statement = await target.prepareAsync('SELECT balance FROM close_accounts');
      requireState(statement && typeof statement === 'object');
      held.push(statement); // Never finalize or execute this statement.
      stage = 'native-close';
      requireState(await denied(() => writer.close()));
      requireState(nativeBusy);
      const expected = { opens: 1, closes: 1, prepared: 1, operations: 12 };
      equal(counts, expected);
      stage = 'guard';
      // All probes must be rejected by the actual product guard before raw native access.
      requireState(await denied(() => writer.close()));
      requireState(await denied(() => writer.first('SELECT 1', [])));
      requireState(await denied(() => writer.all('SELECT 1', [])));
      requireState(await denied(() => writer.run("UPDATE close_accounts SET balance=0", [])));
      requireState(await denied(() => writer.exec('SELECT 1')));
      requireState(await denied(() => open()));
      requireState(await denied(() => createProcessExclusiveConnectionOpener(raw, { owner: {}, version: 'v10', runtime })));
      equal(counts, expected);
      stage = 'receipt';
      const witness = await openPlain(ACCOUNT_CLOSE_FAILURE_RECEIPT_NAME, directory, opened);
      await schema(witness.driver, []);
      await version(witness.driver, 0);
      await durable(witness.driver);
      await witness.driver.exec("BEGIN IMMEDIATE; " + markerSchema + "; INSERT INTO close_marker VALUES (1,'" + marker +
        "',5,1,1,1,12,'terminal'); PRAGMA user_version=1; COMMIT;");
      await receipt(witness.driver);
      requireState(!await witness.native.isInTransactionAsync());
      opened.pop(); await witness.driver.close();
      equal(counts, expected);
      return { status: 'ready', stage: 'sqlite-busy-terminal', assertions: CLOSE_FAILURE_READY_ASSERTIONS };
    } catch {
      await cleanup(opened);
      return { status: 'blocked', stage };
    }
  }
  async function inspect(): Promise<CloseFailureResult> {
    if (attempted || held.length) return { status: 'blocked', stage: 'process' };
    attempted = true;
    let stage: Stage = 'reservation';
    const opened: Connection[] = [];
    try {
      const directory = await deps.locateExisting(); // Both existing exact files required.
      requireState(validDirectory(directory));
      stage = 'open';
      const witness = await openPlain(ACCOUNT_CLOSE_FAILURE_RECEIPT_NAME, directory, opened);
      stage = 'receipt';
      await readOnlyQueries(witness.driver);
      await receipt(witness.driver);
      requireState(!await witness.native.isInTransactionAsync());
      stage = 'open';
      const writer = await openPlain(ACCOUNT_CLOSE_FAILURE_NAME, directory, opened);
      stage = 'recovery';
      await readOnlyQueries(writer.driver);
      requireState(!await writer.native.isInTransactionAsync());
      await payload(writer.driver);
      stage = 'close';
      opened.pop(); await writer.driver.close();
      opened.pop(); await witness.driver.close();
      return { status: 'pass', assertions: CLOSE_FAILURE_RECOVERY_ASSERTIONS };
    } catch {
      await cleanup(opened);
      return { status: 'blocked', stage };
    }
  }
  return { arm, inspect };
}
