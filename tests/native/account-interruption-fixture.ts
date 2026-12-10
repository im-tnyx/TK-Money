/** Disposable pre-commit OS process interruption harness. Not a product migration. */
import { ACCOUNT_INTERRUPTION_DIRECTORY, ACCOUNT_INTERRUPTION_NAME, ACCOUNT_INTERRUPTION_RECEIPT_NAME } from './account-safety-fixture';

const options = Object.freeze({ useNewConnection: true as const, enableChangeListener: false as const });
type Connection = Readonly<{
  databasePath: string;
  execAsync(sql: string): Promise<void>;
  getAllAsync<T>(sql: string): Promise<T[]>;
  isInTransactionAsync(): Promise<boolean>;
  closeAsync(): Promise<void>;
}>;
type Name = typeof ACCOUNT_INTERRUPTION_NAME | typeof ACCOUNT_INTERRUPTION_RECEIPT_NAME;
export type InterruptionDependencies = Readonly<{
  reserveFresh: () => Promise<string>;
  locateExisting: () => Promise<string>;
  open: (name: Name, settings: typeof options, directory: string) => Promise<Connection>;
}>;
type Stage = 'process' | 'reservation' | 'open' | 'baseline' | 'transaction' | 'receipt' | 'recovery' | 'close';
export type InterruptionResult = Readonly<{ status: 'ready'; stage: 'uncommitted' } | { status: 'pass' } | { status: 'blocked'; stage: Stage }>;

const accountSchema = 'CREATE TABLE interruption_accounts(id TEXT PRIMARY KEY, balance INTEGER NOT NULL)';
const receiptSchema = 'CREATE TABLE interruption_receipts(id TEXT PRIMARY KEY, delta INTEGER NOT NULL)';
const partialSchema = 'CREATE TABLE interruption_partial(id INTEGER PRIMARY KEY)';
const markerSchema = 'CREATE TABLE interruption_marker(id INTEGER PRIMARY KEY CHECK(id=1), phase TEXT NOT NULL)';
const marker = 'writer-uncommitted-v1';
const schemaQuery = "SELECT name, type, sql FROM sqlite_schema WHERE substr(name,1,7) <> 'sqlite_' ORDER BY name";

function requireState(value: unknown): asserts value {
  if (!value) throw new Error('Disposable interruption fixture mismatch');
}
function equal(actual: unknown, expected: unknown) {
  requireState(JSON.stringify(actual) === JSON.stringify(expected));
}
function validDirectory(directory: string) {
  return /^\/[A-Za-z0-9._/-]+$/u.test(directory) && directory.endsWith('/' + ACCOUNT_INTERRUPTION_DIRECTORY) &&
    directory.slice(1).split('/').every(part => part && part !== '.' && part !== '..');
}
async function schema(db: Connection, expected: string[][]) {
  const rows = await db.getAllAsync<{ name: string; type: string; sql: string }>(schemaQuery);
  equal(rows.map(row => [row.name, row.type, row.sql]), expected);
}
async function version(db: Connection, expected: number) {
  const rows = await db.getAllAsync<{ user_version: number }>('PRAGMA user_version');
  equal(rows.map(row => row.user_version), [expected]);
}
async function integrity(db: Connection) {
  const rows = await db.getAllAsync<{ integrity_check: string }>('PRAGMA integrity_check');
  equal(rows.map(row => row.integrity_check), ['ok']);
}
async function payload(db: Connection, uncommitted: boolean) {
  const expected = [['interruption_accounts', 'table', accountSchema]];
  if (uncommitted) expected.push(['interruption_partial', 'table', partialSchema]);
  expected.push(['interruption_receipts', 'table', receiptSchema]);
  await schema(db, expected);
  await version(db, uncommitted ? 2 : 1);
  const accounts = await db.getAllAsync<{ id: string; balance: number }>('SELECT id, balance FROM interruption_accounts ORDER BY id');
  equal(accounts.map(row => [row.id, row.balance]), [['synthetic-account', uncommitted ? 12500 : 10000]]);
  const receipts = await db.getAllAsync<{ id: string; delta: number }>('SELECT id, delta FROM interruption_receipts ORDER BY id');
  equal(receipts.map(row => [row.id, row.delta]), uncommitted ? [['pending', 2500], ['seed', 10000]] : [['seed', 10000]]);
  await integrity(db);
}
async function receipt(db: Connection) {
  await schema(db, [['interruption_marker', 'table', markerSchema]]);
  await version(db, 1);
  const rows = await db.getAllAsync<{ id: number; phase: string }>('SELECT id, phase FROM interruption_marker ORDER BY id');
  equal(rows.map(row => [row.id, row.phase]), [[1, marker]]);
  await integrity(db);
  requireState(!await db.isInTransactionAsync());
}
async function durable(db: Connection) {
  await db.execAsync('PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL;');
  equal((await db.getAllAsync<{ journal_mode: string }>('PRAGMA journal_mode')).map(row => row.journal_mode), ['delete']);
  equal((await db.getAllAsync<{ synchronous: number }>('PRAGMA synchronous')).map(row => row.synchronous), [2]);
}
async function readOnlyQueries(db: Connection) {
  // SQL queries are read-only; SQLite may recover the rollback journal during open/read.
  await db.execAsync('PRAGMA query_only=ON;');
  equal((await db.getAllAsync<{ query_only: number }>('PRAGMA query_only')).map(row => row.query_only), [1]);
}

/** One session per JS process. A ready session intentionally retains native handles;
 * no timer, COMMIT, rollback, close or follow-on action is reachable on success.
 * Operator PID evidence is mandatory; inspection alone cannot prove OS termination. */
export function createAccountInterruptionSession(deps: InterruptionDependencies) {
  let attempted = false;
  const held: Connection[] = [];
  async function open(name: Name, directory: string, opened: Connection[]) {
    const db = await deps.open(name, options, directory);
    opened.push(db);
    requireState(db.databasePath === directory + '/' + name);
    return db;
  }
  async function cleanup(opened: Connection[]) {
    for (const db of opened.reverse()) { try { await db.closeAsync(); } catch { /* never upgrade a blocked result */ } }
  }

  async function arm(): Promise<InterruptionResult> {
    if (attempted || held.length) return { status: 'blocked', stage: 'process' };
    attempted = true;
    let stage: Stage = 'reservation';
    const opened: Connection[] = [];
    try {
      const directory = await deps.reserveFresh();
      requireState(validDirectory(directory));
      stage = 'open';
      const writer = await open(ACCOUNT_INTERRUPTION_NAME, directory, opened);
      stage = 'baseline';
      await schema(writer, []);
      await version(writer, 0);
      await durable(writer);
      await writer.execAsync("BEGIN IMMEDIATE; " + accountSchema + "; " + receiptSchema +
        "; INSERT INTO interruption_accounts VALUES ('synthetic-account',10000);" +
        " INSERT INTO interruption_receipts VALUES ('seed',10000); PRAGMA user_version=1; COMMIT;");
      requireState(!await writer.isInTransactionAsync());
      await payload(writer, false);
      stage = 'transaction';
      await writer.execAsync("BEGIN IMMEDIATE; UPDATE interruption_accounts SET balance=12500 WHERE id='synthetic-account';" +
        " INSERT INTO interruption_receipts VALUES ('pending',2500); " + partialSchema + "; PRAGMA user_version=2;");
      requireState(await writer.isInTransactionAsync());
      await payload(writer, true);
      stage = 'receipt';
      // Independent database: this marker survives the intended rollback in the writer.
      const witness = await open(ACCOUNT_INTERRUPTION_RECEIPT_NAME, directory, opened);
      await schema(witness, []);
      await version(witness, 0);
      await durable(witness);
      await witness.execAsync("BEGIN IMMEDIATE; " + markerSchema + "; INSERT INTO interruption_marker VALUES (1,'" + marker +
        "'); PRAGMA user_version=1; COMMIT;");
      await receipt(witness);
      requireState(await writer.isInTransactionAsync());
      held.push(...opened);
      return { status: 'ready', stage: 'uncommitted' };
    } catch {
      await cleanup(opened);
      return { status: 'blocked', stage };
    }
  }

  async function inspect(): Promise<InterruptionResult> {
    if (attempted || held.length) return { status: 'blocked', stage: 'process' };
    attempted = true;
    let stage: Stage = 'reservation';
    const opened: Connection[] = [];
    try {
      const directory = await deps.locateExisting(); // Both exact existing files required before create-capable native opens.
      requireState(validDirectory(directory));
      stage = 'open';
      const witness = await open(ACCOUNT_INTERRUPTION_RECEIPT_NAME, directory, opened);
      stage = 'receipt';
      await readOnlyQueries(witness);
      await receipt(witness);
      stage = 'open';
      const writer = await open(ACCOUNT_INTERRUPTION_NAME, directory, opened);
      stage = 'recovery';
      await readOnlyQueries(writer);
      requireState(!await writer.isInTransactionAsync());
      await payload(writer, false);
      stage = 'close';
      // Remove before attempting close; an ambiguous close is never retried.
      opened.pop(); await writer.closeAsync();
      opened.pop(); await witness.closeAsync();
      return { status: 'pass' };
    } catch {
      await cleanup(opened);
      return { status: 'blocked', stage };
    }
  }
  return { arm, inspect };
}
