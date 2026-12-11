/** Manual, disposable native SQLite diagnostic. Never pass the reserved Account file. */
export const ACCOUNT_SAFETY_NAME = 'tk-money-account-safety-fixture-v1.db';

export const ACCOUNT_SAFETY_DIRECTORY = 'tk-money-account-safety-fixture-v1';
export const ACCOUNT_INTERRUPTION_DIRECTORY = 'tk-money-account-interruption-fixture-v1';
export const ACCOUNT_INTERRUPTION_NAME = 'tk-money-account-interruption-fixture-v1.db';
export const ACCOUNT_INTERRUPTION_RECEIPT_NAME = 'tk-money-account-interruption-receipt-v1.db';
export const ACCOUNT_POSTCOMMIT_DIRECTORY = 'tk-money-account-postcommit-fixture-v1';
export const ACCOUNT_POSTCOMMIT_NAME = 'tk-money-account-postcommit-fixture-v1.db';
export const ACCOUNT_POSTCOMMIT_RECEIPT_NAME = 'tk-money-account-postcommit-receipt-v1.db';
export const ACCOUNT_CLOSE_FAILURE_DIRECTORY = 'tk-money-account-close-failure-fixture-v1';
export const ACCOUNT_CLOSE_FAILURE_NAME = 'tk-money-account-close-failure-fixture-v1.db';
export const ACCOUNT_CLOSE_FAILURE_RECEIPT_NAME = 'tk-money-account-close-failure-receipt-v1.db';
type ScratchDirectoryName = typeof ACCOUNT_SAFETY_DIRECTORY | typeof ACCOUNT_INTERRUPTION_DIRECTORY | typeof ACCOUNT_POSTCOMMIT_DIRECTORY | typeof ACCOUNT_CLOSE_FAILURE_DIRECTORY;
type ScratchReason = 'document-unavailable' | 'document-path-invalid' | 'document-inaccessible' |
  'scratch-constructor-failed' | 'scratch-path-invalid' | 'scratch-path-mismatch' |
  'scratch-status-failed' | 'scratch-already-exists' | 'scratch-create-failed' |
  'scratch-missing-or-inaccessible' | 'scratch-list-failed' | 'scratch-not-empty' |
  'database-check-failed' | 'database-path-mismatch' | 'database-missing-or-inaccessible';

type DirectoryIdentity = Readonly<{ uri: string; exists: boolean }>;
type AccountScratchDirectory = DirectoryIdentity & {
  create(options: { intermediates: false; overwrite: false; idempotent: false }): void;
  list(): readonly unknown[];
};
export type AccountScratchAccess = Readonly<{
  document: () => DirectoryIdentity;
  scratch: (uri: string) => AccountScratchDirectory;
  database: (uri: string) => DirectoryIdentity;
}>;

class AccountScratchError extends Error {
  readonly reason: ScratchReason;
  constructor(reason: ScratchReason) {
    super(reason);
    this.reason = reason;
  }
}

function readScratch<T>(reason: ScratchReason, read: () => T): T {
  try { return read(); } catch { throw new AccountScratchError(reason); }
}

/** Android native file URIs may use a single slash; accept only local absolute
 * ASCII sandbox paths, never authorities, encoded paths or traversal. */
function localFilePath(uri: string, reason: ScratchReason): string {
  const match = /^file:(?:\/\/)?(\/[A-Za-z0-9._/-]+)$/u.exec(uri);
  if (!match) throw new AccountScratchError(reason);
  const path = match[1].replace(/\/$/, '');
  if (path.slice(1).split('/').some(part => !part || part === '.' || part === '..')) throw new AccountScratchError(reason);
  return path;
}

function accountScratch(access: AccountScratchAccess, directory: ScratchDirectoryName) {
  const document = readScratch('document-unavailable', access.document);
  const parent = localFilePath(readScratch('document-unavailable', () => document.uri), 'document-path-invalid');
  if (!readScratch('document-inaccessible', () => document.exists)) throw new AccountScratchError('document-inaccessible');
  const path = parent + '/' + directory;
  const uri = 'file://' + path;
  const dir = readScratch('scratch-constructor-failed', () => access.scratch(uri));
  const verifyPath = () => {
    if (localFilePath(readScratch('scratch-path-invalid', () => dir.uri), 'scratch-path-invalid') !== path) {
      throw new AccountScratchError('scratch-path-mismatch');
    }
  };
  verifyPath();
  return { dir, path, uri, verifyPath };
}

/** Fresh reservation remains exclusive; a failed attempt is never reset or reused. */
function reserveScratch(access: AccountScratchAccess, directory: ScratchDirectoryName): string {
  const { dir, path, verifyPath } = accountScratch(access, directory);
  if (readScratch('scratch-status-failed', () => dir.exists)) throw new AccountScratchError('scratch-already-exists');
  readScratch('scratch-create-failed', () => dir.create({ intermediates: false, overwrite: false, idempotent: false }));
  verifyPath();
  if (!readScratch('scratch-status-failed', () => dir.exists)) throw new AccountScratchError('scratch-missing-or-inaccessible');
  if (readScratch('scratch-list-failed', () => dir.list()).length !== 0) throw new AccountScratchError('scratch-not-empty');
  return path;
}

/** Restart inspection must find the exact existing file; never create a directory here. */
function locateScratch(access: AccountScratchAccess, directory: ScratchDirectoryName, names: readonly string[]): string {
  const { dir, path, uri } = accountScratch(access, directory);
  if (!readScratch('scratch-status-failed', () => dir.exists)) throw new AccountScratchError('scratch-missing-or-inaccessible');
  for (const name of names) {
    const file = readScratch('database-check-failed', () => access.database(uri + '/' + name));
    if (localFilePath(readScratch('database-check-failed', () => file.uri), 'database-path-mismatch') !== path + '/' + name) {
      throw new AccountScratchError('database-path-mismatch');
    }
    if (!readScratch('database-check-failed', () => file.exists)) throw new AccountScratchError('database-missing-or-inaccessible');
  }
  return path;
}

export function reserveAccountScratch(access: AccountScratchAccess): string {
  return reserveScratch(access, ACCOUNT_SAFETY_DIRECTORY);
}
export function locateAccountScratch(access: AccountScratchAccess): string {
  return locateScratch(access, ACCOUNT_SAFETY_DIRECTORY, [ACCOUNT_SAFETY_NAME]);
}
/** Different fixed scratch target; never accepts a caller-supplied file or directory name. */
export function reserveAccountInterruptionScratch(access: AccountScratchAccess): string {
  return reserveScratch(access, ACCOUNT_INTERRUPTION_DIRECTORY);
}
export function locateAccountInterruptionScratch(access: AccountScratchAccess): string {
  return locateScratch(access, ACCOUNT_INTERRUPTION_DIRECTORY, [ACCOUNT_INTERRUPTION_NAME, ACCOUNT_INTERRUPTION_RECEIPT_NAME]);
}

/** Third fixed scratch target; independent of the earlier fixtures. */
export function reserveAccountPostCommitScratch(access: AccountScratchAccess): string {
  return reserveScratch(access, ACCOUNT_POSTCOMMIT_DIRECTORY);
}
export function locateAccountPostCommitScratch(access: AccountScratchAccess): string {
  return locateScratch(access, ACCOUNT_POSTCOMMIT_DIRECTORY, [ACCOUNT_POSTCOMMIT_NAME, ACCOUNT_POSTCOMMIT_RECEIPT_NAME]);
}

/** Separate fixed scratch target for the actual native close diagnostic. */
export function reserveAccountCloseFailureScratch(access: AccountScratchAccess): string {
  return reserveScratch(access, ACCOUNT_CLOSE_FAILURE_DIRECTORY);
}
export function locateAccountCloseFailureScratch(access: AccountScratchAccess): string {
  return locateScratch(access, ACCOUNT_CLOSE_FAILURE_DIRECTORY, [ACCOUNT_CLOSE_FAILURE_NAME, ACCOUNT_CLOSE_FAILURE_RECEIPT_NAME]);
}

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
export type AccountSafetyResult = Readonly<{ status: 'pass' } | { status: 'blocked'; stage: Stage; reason?: ScratchReason }>;
function blocked(stage: Stage, error: unknown): AccountSafetyResult {
  return stage === 'reservation' && error instanceof AccountScratchError
    ? { status: 'blocked', stage, reason: error.reason }
    : { status: 'blocked', stage };
}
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
    opened.splice(opened.indexOf(alias), 1); await alias.closeAsync();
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
    opened.splice(opened.indexOf(a), 1); await a.closeAsync();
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
    opened.splice(opened.indexOf(b), 1); await b.closeAsync();
    stage = 'reopen';
    const reopened = await open(directory);
    requireFixture(await value(reopened, 'alias') === 'visible' && await value(reopened, 'ambiguous') === 'committed');
    requireFixture((await reopened.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version === 0);
    opened.splice(opened.indexOf(reopened), 1); await reopened.closeAsync();
    return { status: 'pass' };
  } catch (error) { return blocked(stage, error); }
  finally {
    // Explicit close sites remove the handle before awaiting close; cleanup must never retry it.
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
    const closing = db; db = null; await closing.closeAsync();
    return { status: 'pass' };
  } catch (error) { return blocked(stage, error); }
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
