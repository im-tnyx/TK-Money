import { INITIAL_MIGRATIONS, type Migration } from './schema';

export type SqliteValue = string | number | null;
export type SqliteDriver = Readonly<{
  exec(sql: string): Promise<void>;
  first<T>(sql: string, params: readonly SqliteValue[]): Promise<T | null>;
  all<T>(sql: string, params: readonly SqliteValue[]): Promise<T[]>;
  run(sql: string, params: readonly SqliteValue[]): Promise<{ changes: number }>;
  close(): Promise<void>;
}>;
export type ReadSession = Pick<SqliteDriver, 'first' | 'all'>;
export type WriteSession = ReadSession & Pick<SqliteDriver, 'run'>;
/** Trusted initialization policy runs read-only callbacks inside the migration transaction. */
export type SqliteInitializationPolicy = Readonly<{
  beforeMigrations(session: ReadSession, fromVersion: number): Promise<void>;
  afterMigrations(session: ReadSession, toVersion: number): Promise<void>;
}>;
/** Only the trusted fresh-V0 factory may supply a write between its verified
 * empty post-migration foundation and the final read-only postcondition. */
type FreshBootstrapPolicy = Readonly<{
  write(session: WriteSession): Promise<void>;
  verify(session: ReadSession): Promise<void>;
}>;
export type SqliteErrorCode = 'initialization' | 'invalid-migrations' | 'unsupported-schema' | 'migration-pending' |
  'foreign-keys' | 'statement' | 'transaction' | 'rollback' | 'closed-session' | 'unusable';

/** No native SQL, parameters or financial records in infrastructure error messages. */
export class SqliteFoundationError extends Error {
  constructor(readonly code: SqliteErrorCode, cause?: SqliteFoundationError) {
    super(`SQLite foundation: ${code}`, cause ? { cause } : undefined);
    this.name = 'SqliteFoundationError';
  }
}

async function atomic<T>(driver: SqliteDriver, work: () => Promise<T>): Promise<T> {
  try { await driver.exec('BEGIN IMMEDIATE'); }
  catch { throw new SqliteFoundationError('transaction'); }
  try {
    const result = await work();
    await driver.exec('COMMIT');
    return result;
  } catch (error) {
    try { await driver.exec('ROLLBACK'); }
    catch { throw new SqliteFoundationError('rollback'); }
    if (error instanceof SqliteFoundationError) throw error;
    throw new SqliteFoundationError('transaction');
  }
}

async function initialize(driver: SqliteDriver, migrations: readonly Migration[], policy?: SqliteInitializationPolicy,
    freshBootstrap?: FreshBootstrapPolicy): Promise<void> {
  if (migrations.some((migration, index) => migration.version !== index + 1 || !migration.sql.trim())) {
    throw new SqliteFoundationError('invalid-migrations');
  }
  await driver.exec('PRAGMA foreign_keys = ON');
  if ((await driver.first<{ foreign_keys: number }>('PRAGMA foreign_keys', []))?.foreign_keys !== 1) {
    throw new SqliteFoundationError('foreign-keys');
  }
  await atomic(driver, async () => {
    const version = (await driver.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version;
    if (version === undefined || !Number.isInteger(version) || version < 0 || version > migrations.length) {
      throw new SqliteFoundationError('unsupported-schema');
    }
    if (version === 0 && await driver.first("SELECT name FROM sqlite_schema WHERE substr(name,1,7) <> 'sqlite_' LIMIT 1", [])) {
      throw new SqliteFoundationError('unsupported-schema');
    }
    if (policy) await scoped(driver, ({ first, all }) => policy.beforeMigrations(Object.freeze({ first, all }), version));
    for (const migration of migrations.slice(version)) {
      await driver.exec(migration.sql);
      await driver.exec(`PRAGMA user_version = ${migration.version}`);
    }
    if (await driver.first('PRAGMA foreign_key_check', [])) throw new SqliteFoundationError('foreign-keys');
    if (policy) await scoped(driver, ({ first, all }) => policy.afterMigrations(Object.freeze({ first, all }), migrations.length));
    if (freshBootstrap && version === 0) {
      await scoped(driver, freshBootstrap.write);
      await scoped(driver, ({ first, all }) => freshBootstrap.verify(Object.freeze({ first, all })));
    }
  });
}

/** Scoped, serialized statements; callback must await all its work. Never expose native handles. */
async function scoped<T>(driver: SqliteDriver, work: (session: WriteSession) => Promise<T>): Promise<T> {
  let active = true;
  let failed = false;
  let tail: Promise<void> = Promise.resolve();
  function submit<R>(operation: () => Promise<R>): Promise<R> {
    if (!active) return Promise.reject(new SqliteFoundationError('closed-session'));
    const result = tail.then(async () => {
      if (failed) throw new SqliteFoundationError('statement');
      try { return await operation(); }
      catch { failed = true; throw new SqliteFoundationError('statement'); }
    });
    tail = result.then(() => undefined, () => undefined);
    return result;
  }
  const session: WriteSession = Object.freeze({
    first: <R>(sql: string, params: readonly SqliteValue[]) => submit(() => driver.first<R>(sql, params)),
    all: <R>(sql: string, params: readonly SqliteValue[]) => submit(() => driver.all<R>(sql, params)),
    run: (sql: string, params: readonly SqliteValue[]) => submit(() => driver.run(sql, params)),
  });
  try {
    const result = await work(session);
    active = false;
    await tail;
    if (failed) throw new SqliteFoundationError('statement');
    return result;
  } finally {
    active = false;
    await tail;
  }
}

/** One private connection, one ordered queue for initialization, reads, writes and close.
 * Only trusted repository SQL is accepted; callbacks must not re-enter this manager.
 * Native opening, privacy policy and adapter wiring are separate activation gates.
 */
function createDatabase(open: () => Promise<SqliteDriver>, migrations: readonly Migration[],
    initializationPolicy?: SqliteInitializationPolicy, freshBootstrap?: FreshBootstrapPolicy) {
  const plan = migrations.map(({ version, sql }) => ({ version, sql }));
  let connection: SqliteDriver | undefined;
  let unusable = false;
  let queue: Promise<void> = Promise.resolve();
  function enqueue<T>(work: () => Promise<T>): Promise<T> {
    const result = queue.then(work);
    queue = result.then(() => undefined, () => undefined);
    return result;
  }
  async function discard(driver: SqliteDriver): Promise<void> {
    connection = undefined;
    try { await driver.close(); }
    catch { unusable = true; throw new SqliteFoundationError('unusable'); }
  }
  async function ready(): Promise<SqliteDriver> {
    if (unusable) throw new SqliteFoundationError('unusable');
    if (connection) return connection;
    let driver: SqliteDriver;
    try { driver = await open(); }
    catch (error) {
      if (error instanceof SqliteFoundationError && error.code === 'unusable') {
        unusable = true;
        throw error;
      }
      throw new SqliteFoundationError('initialization');
    }
    try {
      await initialize(driver, plan, initializationPolicy, freshBootstrap);
      connection = driver;
      return driver;
    } catch (error) {
      if (error instanceof SqliteFoundationError && error.code === 'rollback') unusable = true;
      const failure = error instanceof SqliteFoundationError ? error : new SqliteFoundationError('initialization');
      try { await discard(driver); }
      catch { throw new SqliteFoundationError('unusable', failure); }
      throw failure;
    }
  }
  return Object.freeze({
    initialize: () => enqueue(async () => { await ready(); }),
    read: <T>(work: (session: ReadSession) => Promise<T>) => enqueue(async () => scoped(await ready(),
      ({ first, all }) => work(Object.freeze({ first, all })))),
    /** Consistent multi-query read on the same queue/connection; no write session escapes. */
    snapshot: <T>(work: (session: ReadSession) => Promise<T>) => enqueue(async () => {
      const driver = await ready();
      await driver.exec('BEGIN');
      try {
        const result = await scoped(driver, ({ first, all }) => work(Object.freeze({ first, all })));
        await driver.exec('COMMIT');
        return result;
      } catch (error) {
        try { await driver.exec('ROLLBACK'); }
        catch {
          unusable = true;
          try { await discard(driver); } catch { /* Preserve the uncertain rollback outcome. */ }
          throw new SqliteFoundationError('rollback');
        }
        throw error;
      }
    }),
    write: <T>(work: (session: WriteSession) => Promise<T>) => enqueue(async () => {
      const driver = await ready();
      try { return await atomic(driver, () => scoped(driver, work)); }
      catch (error) {
        if (error instanceof SqliteFoundationError && error.code === 'rollback') {
          unusable = true;
          try { await discard(driver); } catch { /* Preserve the uncertain rollback outcome. */ }
        }
        throw error;
      }
    }),
    close: () => enqueue(async () => { if (connection) await discard(connection); }),
  });
}

export function createSqliteDatabase(open: () => Promise<SqliteDriver>, migrations = INITIAL_MIGRATIONS,
    initializationPolicy?: SqliteInitializationPolicy) {
  return createDatabase(open, migrations, initializationPolicy);
}

/** Separate capability; ordinary initialization policies remain read-only. The
 * fresh factory must independently reject every non-V0 schema in its policy. */
export function createFreshBootstrapSqliteDatabase(open: () => Promise<SqliteDriver>, migrations: readonly Migration[],
    initializationPolicy: SqliteInitializationPolicy, freshBootstrap: FreshBootstrapPolicy) {
  return createDatabase(open, migrations, initializationPolicy, freshBootstrap);
}
