/** Disposable post-COMMIT/pre-application-acknowledgment harness. Not a product migration or native response-loss test. */
import { ACCOUNT_POSTCOMMIT_DIRECTORY, ACCOUNT_POSTCOMMIT_NAME, ACCOUNT_POSTCOMMIT_RECEIPT_NAME } from './account-safety-fixture';

const options = Object.freeze({ useNewConnection: true as const, enableChangeListener: false as const });
type Connection = Readonly<{
  databasePath: string;
  execAsync(sql: string): Promise<void>;
  getAllAsync<T>(sql: string): Promise<T[]>;
  isInTransactionAsync(): Promise<boolean>;
  closeAsync(): Promise<void>;
}>;
type Name = typeof ACCOUNT_POSTCOMMIT_NAME | typeof ACCOUNT_POSTCOMMIT_RECEIPT_NAME;
export type PostCommitDependencies = Readonly<{
  reserveFresh: () => Promise<string>;
  locateExisting: () => Promise<string>;
  open: (name: Name, settings: typeof options, directory: string) => Promise<Connection>;
}>;
type Stage = 'process' | 'reservation' | 'open' | 'baseline' | 'transaction' | 'commit' | 'receipt' | 'recovery' | 'close';
export const POSTCOMMIT_ASSERTIONS = 'balance=12500; schema=2; operation=synthetic-op-v1; operations=1; receipts=2 (operation receipt=1); integrity=ok; closed=both';
export type PostCommitResult = Readonly<{ status: 'ready'; stage: 'committed-unacknowledged' } | { status: 'pass'; assertions: typeof POSTCOMMIT_ASSERTIONS } | { status: 'blocked'; stage: Stage }>;

const accountSchema = 'CREATE TABLE postcommit_accounts(id TEXT PRIMARY KEY, balance INTEGER NOT NULL)';
const receiptSchema = 'CREATE TABLE postcommit_receipts(id TEXT PRIMARY KEY, delta INTEGER NOT NULL)';
const operationSchema = 'CREATE TABLE postcommit_operations(id TEXT PRIMARY KEY, delta INTEGER NOT NULL)';
const markerSchema = 'CREATE TABLE postcommit_marker(id INTEGER PRIMARY KEY CHECK(id=1), phase TEXT NOT NULL)';
const marker = 'writer-committed-before-app-ack-v1';
const schemaQuery = "SELECT name, type, sql FROM sqlite_schema WHERE substr(name,1,7) <> 'sqlite_' ORDER BY name";

function requireState(value: unknown): asserts value {
  if (!value) throw new Error('Disposable post-commit fixture mismatch');
}
function equal(actual: unknown, expected: unknown) {
  requireState(JSON.stringify(actual) === JSON.stringify(expected));
}
function validDirectory(directory: string) {
  return /^\/[A-Za-z0-9._/-]+$/u.test(directory) && directory.endsWith('/' + ACCOUNT_POSTCOMMIT_DIRECTORY) &&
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
async function payload(db: Connection, operationApplied: boolean) {
  const expected = [['postcommit_accounts', 'table', accountSchema]];
  if (operationApplied) expected.push(['postcommit_operations', 'table', operationSchema]);
  expected.push(['postcommit_receipts', 'table', receiptSchema]);
  await schema(db, expected);
  await version(db, operationApplied ? 2 : 1);
  const accounts = await db.getAllAsync<{ id: string; balance: number }>('SELECT id, balance FROM postcommit_accounts ORDER BY id');
  equal(accounts.map(row => [row.id, row.balance]), [['synthetic-account', operationApplied ? 12500 : 10000]]);
  const receipts = await db.getAllAsync<{ id: string; delta: number }>('SELECT id, delta FROM postcommit_receipts ORDER BY id');
  equal(receipts.map(row => [row.id, row.delta]), operationApplied ? [['seed', 10000], ['synthetic-op-v1', 2500]] : [['seed', 10000]]);
  if (operationApplied) {
    const operations = await db.getAllAsync<{ id: string; delta: number }>('SELECT id, delta FROM postcommit_operations ORDER BY id');
    equal(operations.map(row => [row.id, row.delta]), [['synthetic-op-v1', 2500]]);
  }
  await integrity(db);
}
async function receipt(db: Connection) {
  await schema(db, [['postcommit_marker', 'table', markerSchema]]);
  await version(db, 1);
  const rows = await db.getAllAsync<{ id: number; phase: string }>('SELECT id, phase FROM postcommit_marker ORDER BY id');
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

/** Native COMMIT must return before readiness. Only an operator signal is returned;
 * the diagnostic models withheld application acknowledgment, not a lost native reply.
 * No retry, replay, timer or close is reachable on readiness. PID evidence required. */
export function createAccountPostCommitSession(deps: PostCommitDependencies) {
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

  async function arm(): Promise<PostCommitResult> {
    if (attempted || held.length) return { status: 'blocked', stage: 'process' };
    attempted = true;
    let stage: Stage = 'reservation';
    const opened: Connection[] = [];
    try {
      const directory = await deps.reserveFresh();
      requireState(validDirectory(directory));
      stage = 'open';
      const writer = await open(ACCOUNT_POSTCOMMIT_NAME, directory, opened);
      stage = 'baseline';
      await schema(writer, []);
      await version(writer, 0);
      await durable(writer);
      await writer.execAsync("BEGIN IMMEDIATE; " + accountSchema + "; " + receiptSchema +
        "; INSERT INTO postcommit_accounts VALUES ('synthetic-account',10000);" +
        " INSERT INTO postcommit_receipts VALUES ('seed',10000); PRAGMA user_version=1; COMMIT;");
      requireState(!await writer.isInTransactionAsync());
      await payload(writer, false);
      stage = 'transaction';
      await writer.execAsync("BEGIN IMMEDIATE; UPDATE postcommit_accounts SET balance=balance+2500 WHERE id='synthetic-account';" +
        " INSERT INTO postcommit_receipts VALUES ('synthetic-op-v1',2500); " + operationSchema +
        "; INSERT INTO postcommit_operations VALUES ('synthetic-op-v1',2500); PRAGMA user_version=2;");
      requireState(await writer.isInTransactionAsync());
      await payload(writer, true);
      stage = 'commit';
      // A successful native response is required; normal application acknowledgment is withheld.
      await writer.execAsync('COMMIT;');
      requireState(!await writer.isInTransactionAsync());
      await payload(writer, true);
      stage = 'receipt';
      // Independent durable marker exists only after native COMMIT and exact state checks.
      const witness = await open(ACCOUNT_POSTCOMMIT_RECEIPT_NAME, directory, opened);
      await schema(witness, []);
      await version(witness, 0);
      await durable(witness);
      await witness.execAsync("BEGIN IMMEDIATE; " + markerSchema + "; INSERT INTO postcommit_marker VALUES (1,'" + marker +
        "'); PRAGMA user_version=1; COMMIT;");
      await receipt(witness);
      requireState(!await writer.isInTransactionAsync());
      held.push(...opened);
      return { status: 'ready', stage: 'committed-unacknowledged' };
    } catch {
      await cleanup(opened);
      return { status: 'blocked', stage };
    }
  }

  async function inspect(): Promise<PostCommitResult> {
    if (attempted || held.length) return { status: 'blocked', stage: 'process' };
    attempted = true;
    let stage: Stage = 'reservation';
    const opened: Connection[] = [];
    try {
      const directory = await deps.locateExisting(); // Both exact existing files required before create-capable native opens.
      requireState(validDirectory(directory));
      stage = 'open';
      const witness = await open(ACCOUNT_POSTCOMMIT_RECEIPT_NAME, directory, opened);
      stage = 'receipt';
      await readOnlyQueries(witness);
      await receipt(witness);
      stage = 'open';
      const writer = await open(ACCOUNT_POSTCOMMIT_NAME, directory, opened);
      stage = 'recovery';
      await readOnlyQueries(writer);
      requireState(!await writer.isInTransactionAsync());
      await payload(writer, true);
      stage = 'close';
      // Remove before attempting close; an ambiguous close is never retried.
      opened.pop(); await writer.closeAsync();
      opened.pop(); await witness.closeAsync();
      return { status: 'pass', assertions: POSTCOMMIT_ASSERTIONS };
    } catch {
      await cleanup(opened);
      return { status: 'blocked', stage };
    }
  }
  return { arm, inspect };
}
