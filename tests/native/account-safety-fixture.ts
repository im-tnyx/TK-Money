/** Manual, disposable native SQLite diagnostic. Never pass the reserved Account file. */
export const ACCOUNT_SAFETY_NAME = 'tk-money-account-safety-fixture-v1.db';
const options = Object.freeze({ useNewConnection: true as const, enableChangeListener: false as const });
type Connection = Readonly<{
  databasePath: string;
  execAsync(sql: string): Promise<void>;
  getFirstAsync<T>(sql: string): Promise<T | null>;
  closeAsync(): Promise<void>;
}>;
type Dependencies = Readonly<{
  reserveFresh: () => Promise<string>;
  open: (name: typeof ACCOUNT_SAFETY_NAME, settings: typeof options, directory: string) => Promise<Connection>;
}>;
type ReopenDependencies = Readonly<{ locateExisting: () => Promise<string>; open: Dependencies['open'] }>;
type Stage = 'reservation' | 'open' | 'same-file' | 'alias' | 'lock' | 'rollback' | 'abandoned-transaction' | 'ambiguous-response' | 'close' | 'reopen' | 'busy';
export type AccountSafetyResult = Readonly<{ status: 'pass' } | { status: 'blocked'; stage: Stage }>;
let active = false;

function requireFixture(value: unknown): asserts value {
  if (!value) throw new Error('Disposable account safety fixture mismatch');
}
function validDirectory(directory: string): boolean {
  return directory.startsWith('/') && directory.endsWith('/tk-money-account-safety-fixture-v1') &&
    !directory.includes('//') && !directory.includes('/../') && !directory.includes('/./') &&
    !/[\u0000-\u001f\u007f\\%?#]/u.test(directory);
}
function busy(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const code = (error as Error & { code?: unknown }).code;
  return code === 5 || code === '5' || code === 'SQLITE_BUSY' || /\b(?:SQLITE_BUSY|database is locked)\b/i.test(error.message);
}
async function value(db: Connection, key: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>(`SELECT value FROM safety_fixture WHERE key = '${key}'`);
  return row?.value ?? null;
}

/** An injected-driver seam for tests; the real native adapter uses a fresh directory in a separate app. */
export async function runAccountSafetyFixture(deps: Dependencies): Promise<AccountSafetyResult> {
  if (active) return { status: 'blocked', stage: 'busy' };
  active = true;
  let stage: Stage = 'reservation';
  const opened: Connection[] = [];
  try {
    const directory = await deps.reserveFresh();
    requireFixture(validDirectory(directory));
    stage = 'open';
    const open = async (path: string) => {
      const db = await deps.open(ACCOUNT_SAFETY_NAME, options, path);
      opened.push(db);
      return db;
    };
    const a = await open(directory);
    requireFixture(a.databasePath === directory + '/' + ACCOUNT_SAFETY_NAME);
    requireFixture((await a.getFirstAsync<{ n: number }>('SELECT count(*) AS n FROM sqlite_schema'))?.n === 0);
    await a.execAsync("CREATE TABLE safety_fixture(key TEXT PRIMARY KEY, value TEXT NOT NULL); INSERT INTO safety_fixture VALUES ('base','synthetic');");
    stage = 'same-file';
    const b = await open(directory);
    requireFixture(b.databasePath === a.databasePath && await value(b, 'base') === 'synthetic');
    stage = 'alias';
    // An alternate spelling of the same disposable directory. Unsupported native aliases block acceptance.
    const alias = await open(directory + '/.');
    requireFixture(await value(alias, 'base') === 'synthetic');
    await alias.execAsync("INSERT INTO safety_fixture VALUES ('alias','visible');");
    requireFixture(await value(a, 'alias') === 'visible');
    await alias.closeAsync(); opened.splice(opened.indexOf(alias), 1);
    stage = 'lock';
    await b.execAsync('PRAGMA busy_timeout=0');
    await a.execAsync('BEGIN IMMEDIATE');
    let locked = false;
    try { await b.execAsync("INSERT INTO safety_fixture VALUES ('locked','unexpected')"); }
    catch (error) { if (!busy(error)) throw error; locked = true; }
    requireFixture(locked);
    await a.execAsync('ROLLBACK');
    requireFixture(await value(b, 'locked') === null);
    stage = 'rollback';
    await a.execAsync("BEGIN IMMEDIATE; INSERT INTO safety_fixture VALUES ('rollback','unexpected'); ROLLBACK;");
    requireFixture(await value(b, 'rollback') === null);
    stage = 'abandoned-transaction';
    await a.execAsync("BEGIN IMMEDIATE; CREATE TABLE safety_uncommitted(id INTEGER); PRAGMA user_version=7;");
    await a.closeAsync(); opened.splice(opened.indexOf(a), 1);
    requireFixture((await b.getFirstAsync<{ n: number }>("SELECT count(*) AS n FROM sqlite_schema WHERE name='safety_uncommitted'"))?.n === 0);
    requireFixture((await b.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version === 0);
    stage = 'ambiguous-response';
    // Inject a lost response after a successful commit. Inspect durable state; never retry the write.
    let ambiguous = false;
    try {
      await b.execAsync("BEGIN IMMEDIATE; INSERT INTO safety_fixture VALUES ('ambiguous','committed'); COMMIT;");
      throw new Error('Injected lost commit response');
    } catch (error) { ambiguous = error instanceof Error && error.message === 'Injected lost commit response'; }
    requireFixture(ambiguous);
    stage = 'close';
    await b.closeAsync(); opened.splice(opened.indexOf(b), 1);
    stage = 'reopen';
    const reopened = await open(directory);
    requireFixture(await value(reopened, 'alias') === 'visible' && await value(reopened, 'ambiguous') === 'committed');
    requireFixture((await reopened.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version === 0);
    await reopened.closeAsync(); opened.splice(opened.indexOf(reopened), 1);
    return { status: 'pass' };
  } catch { return { status: 'blocked', stage }; }
  finally {
    // A failed close or unknown transaction outcome is never converted to PASS.
    for (const db of opened.reverse()) { try { await db.closeAsync(); } catch { /* preserve blocked result */ } }
    active = false;
  }
}

export async function runNativeAccountSafetyFixture(reserveFresh: Dependencies['reserveFresh']): Promise<AccountSafetyResult> {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return { status: 'blocked', stage: 'reservation' };
  try {
    const { Platform } = await import('react-native');
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') return { status: 'blocked', stage: 'reservation' };
    const { openDatabaseAsync } = await import('expo-sqlite');
    return await runAccountSafetyFixture({ reserveFresh, open: (name, settings, directory) => openDatabaseAsync(name, settings, directory) });
  } catch { return { status: 'blocked', stage: 'open' }; }
}

/** Read the existing disposable fixture only after the operator fully terminates and relaunches the diagnostic app. */
export async function inspectAccountSafetyAfterRestart(deps: ReopenDependencies): Promise<AccountSafetyResult> {
  if (active) return { status: 'blocked', stage: 'busy' };
  active = true;
  let stage: Stage = 'reservation';
  let db: Connection | null = null;
  try {
    const directory = await deps.locateExisting(); // Caller verifies the file already exists before Expo's create-capable open.
    requireFixture(validDirectory(directory));
    stage = 'open';
    db = await deps.open(ACCOUNT_SAFETY_NAME, options, directory);
    requireFixture(db.databasePath === directory + '/' + ACCOUNT_SAFETY_NAME);
    stage = 'reopen';
    requireFixture(await value(db, 'base') === 'synthetic' && await value(db, 'alias') === 'visible' &&
      await value(db, 'ambiguous') === 'committed' && await value(db, 'rollback') === null && await value(db, 'locked') === null);
    requireFixture((await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version === 0);
    requireFixture((await db.getFirstAsync<{ n: number }>("SELECT count(*) AS n FROM sqlite_schema WHERE name='safety_uncommitted'"))?.n === 0);
    stage = 'close';
    await db.closeAsync(); db = null;
    return { status: 'pass' };
  } catch { return { status: 'blocked', stage }; }
  finally { if (db) { try { await db.closeAsync(); } catch { /* preserve blocked result */ } } active = false; }
}

export async function inspectNativeAccountSafetyAfterRestart(locateExisting: ReopenDependencies['locateExisting']): Promise<AccountSafetyResult> {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return { status: 'blocked', stage: 'reservation' };
  try {
    const { Platform } = await import('react-native');
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') return { status: 'blocked', stage: 'reservation' };
    const { openDatabaseAsync } = await import('expo-sqlite');
    return await inspectAccountSafetyAfterRestart({ locateExisting, open: (name, settings, directory) => openDatabaseAsync(name, settings, directory) });
  } catch { return { status: 'blocked', stage: 'open' }; }
}
