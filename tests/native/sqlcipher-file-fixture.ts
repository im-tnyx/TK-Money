import type { ExpoSqliteConnection } from '../../src/data/sqlite/expo-driver';
import { runNativeSqlCipherCapabilityProbe, type SqlCipherCapability } from './sqlcipher-capability';

/** Public test vectors, never production credentials. A fresh disposable directory is mandatory. */
export const SQLCIPHER_FIXTURE_NAME = 'tk-money-cipher-fixture-v1.db';
const goodKey = "PRAGMA key = 'tk-money-public-fixture-v1'";
const wrongKey = "PRAGMA key = 'tk-money-public-wrong-v1'";
const marker = 'tk-money-cipher-synthetic-marker-v1';
const limit = 1024 * 1024;
const options = Object.freeze({ useNewConnection: true as const, enableChangeListener: false as const });
type Connection = Pick<ExpoSqliteConnection, 'execAsync' | 'getFirstAsync' | 'closeAsync'> & { readonly databasePath: string };
type Stage = 'runtime' | 'capability' | 'reservation' | 'create' | 'disk' | 'correct-key' | 'wrong-key' | 'missing-key' | 'final-read' | 'busy';
export type CipherFixtureResult = Readonly<{ status: 'pass' } | { status: 'blocked'; stage: Stage }>;

/** Adapter must exclusively reserve a NEW disposable directory, not a reused app DB location.
 * readBytes returns null only for verified absence, never for an inaccessible file, and
 * refuses oversized input before allocating it. No reset or delete is part of this contract.
 */
export type CipherScratch = Readonly<{
  directory: string;
  readBytes: (maximum: number) => Promise<Uint8Array | null>;
}>;
type Dependencies = Readonly<{
  capability: () => Promise<SqlCipherCapability>;
  reserveFresh: () => Promise<CipherScratch>;
  open: (name: typeof SQLCIPHER_FIXTURE_NAME, settings: typeof options, directory: string) => Promise<Connection>;
}>;
let active = false;

function requireFixture(value: unknown): asserts value {
  if (!value) throw new Error('Synthetic cipher fixture mismatch');
}
function isNotDatabase(error: unknown): boolean {
  // Only the first schema read may establish the expected wrong/missing-key rejection.
  // Open, key-setting, permission, IO and close failures must not count as success.
  if (!(error instanceof Error)) return false;
  const code = (error as Error & { code?: unknown }).code;
  if (code === 26 || code === '26' || code === 'SQLITE_NOTADB') return true;
  return /(?:\bSQLITE_NOTADB\b|\bfile is not a database\b)/i.test(error.message);
}
function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  return a.length === b.length && a.every((byte, i) => byte === b[i]);
}
function containsAscii(bytes: Uint8Array, text: string): boolean {
  const needle = Array.from(text, value => value.charCodeAt(0));
  for (let i = 0; i <= bytes.length - needle.length; i++) {
    if (needle.every((byte, j) => byte === bytes[i + j])) return true;
  }
  return false;
}
async function snapshot(scratch: CipherScratch): Promise<Uint8Array> {
  const bytes = await scratch.readBytes(limit);
  requireFixture(bytes instanceof Uint8Array && bytes.length >= 16 && bytes.length <= limit);
  // Copy the adapter's buffer so a later mutation cannot change the reference evidence.
  return new Uint8Array(bytes);
}
async function withConnection<T>(deps: Dependencies, scratch: CipherScratch, body: (db: Connection) => Promise<T>): Promise<T> {
  const db = await deps.open(SQLCIPHER_FIXTURE_NAME, options, scratch.directory);
  try {
    requireFixture(db.databasePath === scratch.directory + '/' + SQLCIPHER_FIXTURE_NAME);
    return await body(db);
  } finally { await db.closeAsync(); }
}
async function verifyMarker(db: Connection): Promise<void> {
  const row = await db.getFirstAsync<{ n: number; marker: string }>('SELECT count(*) AS n, min(marker) AS marker FROM cipher_fixture', []);
  requireFixture(row?.n === 1 && row.marker === marker);
}
async function verifyRejected(db: Connection, key: string | null): Promise<void> {
  if (key !== null) await db.execAsync(key);
  try { await db.getFirstAsync('SELECT count(*) FROM sqlite_schema', []); }
  catch (error) { if (isNotDatabase(error)) return; throw error; }
  throw new Error('Unexpected readable fixture');
}

/** Manual test harness only. The adapter owns exclusive scratch reservation.
 * This is not a native no-create opener, encryption-key provider, or production recovery API.
 */
export async function runSqlCipherFileFixture(deps: Dependencies): Promise<CipherFixtureResult> {
  if (active) return { status: 'blocked', stage: 'busy' };
  active = true;
  let stage: Stage = 'capability';
  try {
    const capability = await deps.capability();
    requireFixture(capability.status === 'available');
    stage = 'reservation';
    const scratch = await deps.reserveFresh();
    // The adapter must guarantee a new isolated directory; reject ambiguous path forms.
    requireFixture(typeof scratch.directory === 'string' && scratch.directory.startsWith('/') &&
      scratch.directory.endsWith('/tk-money-cipher-fixture-v1') &&
      !scratch.directory.includes('//') && !scratch.directory.includes('/../') &&
      !scratch.directory.includes('/./') && !/[\u0000-\u001f\u007f\\]/u.test(scratch.directory));
    requireFixture(await scratch.readBytes(limit) === null);
    stage = 'create';
    await withConnection(deps, scratch, async db => {
      await db.execAsync(goodKey);
      const row = await db.getFirstAsync<{ n: number }>('SELECT count(*) AS n FROM sqlite_schema', []);
      requireFixture(row?.n === 0);
      await db.execAsync("BEGIN; CREATE TABLE cipher_fixture(marker TEXT NOT NULL); INSERT INTO cipher_fixture VALUES ('tk-money-cipher-synthetic-marker-v1'); COMMIT;");
      await verifyMarker(db);
    });
    stage = 'disk';
    const original = await snapshot(scratch);
    requireFixture(!containsAscii(original.subarray(0, 16), 'SQLite format 3\u0000') && !containsAscii(original, marker));
    async function unchanged() {
      requireFixture(sameBytes(original, await snapshot(scratch)));
    }
    stage = 'correct-key';
    await unchanged();
    await withConnection(deps, scratch, async db => { await db.execAsync(goodKey); await verifyMarker(db); });
    await unchanged();
    stage = 'wrong-key';
    await withConnection(deps, scratch, db => verifyRejected(db, wrongKey));
    await unchanged();
    stage = 'missing-key';
    await withConnection(deps, scratch, db => verifyRejected(db, null));
    await unchanged();
    stage = 'final-read';
    await withConnection(deps, scratch, async db => { await db.execAsync(goodKey); await verifyMarker(db); });
    await unchanged();
    return { status: 'pass' };
  } catch {
    return { status: 'blocked', stage };
  } finally { active = false; }
}

/** Explicit native diagnostic, with filesystem adapter supplied by a disposable build.
 * Never register this on an app route or pass the production database directory.
 */
export async function runNativeSqlCipherFileFixture(reserveFresh: Dependencies['reserveFresh']): Promise<CipherFixtureResult> {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return { status: 'blocked', stage: 'runtime' };
  try {
    const { Platform } = await import('react-native');
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') return { status: 'blocked', stage: 'runtime' };
    const { openDatabaseAsync } = await import('expo-sqlite');
    return await runSqlCipherFileFixture({
      capability: runNativeSqlCipherCapabilityProbe,
      reserveFresh,
      open: (name, settings, directory) => openDatabaseAsync(name, settings, directory),
    });
  } catch { return { status: 'blocked', stage: 'runtime' }; }
}
