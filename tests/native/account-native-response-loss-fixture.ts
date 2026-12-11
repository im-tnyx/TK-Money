/** Isolated NRL fixture. Native dependencies must be supplied by the separately patched APK.
 * A simulated pending promise is host-test evidence only, never a device result. */
export const NRL_MODE = 'android-native-response-loss-v1';
export const NRL_DIRECTORY = 'tk-money-account-native-response-loss-v1';
export const NRL_DATABASE = 'native-response-loss.db';
export const NRL_RECOVERY = 'balance=12500; schema=2; operation=synthetic-op-v1; operations=1; receipts=2 (seed=10000, operation=2500); integrity=ok; closed=target+witness';
type Provenance = Readonly<{ source: string; appId: string; patch: string }>;
export type NrlIdentity = Provenance & Readonly<{ mode: typeof NRL_MODE; pid: number; nonce: string }>;
export type NrlWitness = Readonly<{ identity: NrlIdentity; phase: 'native-committed-reply-withheld'; operation: 'synthetic-op-v1'; rc: 0; autocommit: 1; executions: 1 }>;
type NativePhase = 'idle' | 'reserved' | 'opening' | 'writer' | 'armed' | 'committing' | 'held' | 'observed' | 'located' | 'inspecting' | 'closing' | 'closed' | 'blocked';
type Status = Readonly<{ identity: NrlIdentity; phase: NativePhase; witness: NrlWitness | null }>;
const phases: NativePhase[] = ['idle','reserved','opening','writer','armed','committing','held','observed','located','inspecting','closing','closed','blocked'];
const options = Object.freeze({ useNewConnection: true as const, enableChangeListener: false as const });
type Connection = Readonly<{ databasePath: string; execAsync(sql: string): Promise<void>; getAllAsync<T>(sql: string): Promise<T[]>; isInTransactionAsync(): Promise<boolean>; closeAsync(): Promise<void> }>;
export type NrlDependencies = Readonly<{
  provenance: Provenance;
  nativeStatus: () => string;
  reserveFresh: () => Promise<string>;
  armNative: () => Promise<void>;
  confirmObserved: () => Promise<void>;
  invalidateObservation: () => Promise<void>;
  locateExisting: () => Promise<string>;
  open: (name: typeof NRL_DATABASE, settings: typeof options, directory: string) => Promise<Connection>;
  wait: () => Promise<void>;
}>;
type Stage = 'process' | 'reservation' | 'open' | 'baseline' | 'transaction' | 'arm' | 'response' | 'witness' | 'recovery' | 'close';
type Result = Readonly<{ status: 'blocked'; stage: Stage } | { status: 'ready'; stage: 'native-reply-withheld'; witness: NrlWitness } | { status: 'pass'; assertions: typeof NRL_RECOVERY; previous: NrlIdentity; current: NrlIdentity }>;
const accountSchema = 'CREATE TABLE nrl_accounts(id TEXT PRIMARY KEY, balance INTEGER NOT NULL)';
const receiptSchema = 'CREATE TABLE nrl_receipts(id TEXT PRIMARY KEY, delta INTEGER NOT NULL)';
const operationSchema = 'CREATE TABLE nrl_operations(id TEXT PRIMARY KEY, delta INTEGER NOT NULL)';
const schemaQuery = "SELECT name, type, sql FROM sqlite_schema WHERE substr(name,1,7) <> 'sqlite_' ORDER BY name";
function requireState(value: unknown): asserts value {
  if (!value) throw new Error('Native response-loss fixture blocked');
}
function equal(actual: unknown, expected: unknown) { requireState(JSON.stringify(actual) === JSON.stringify(expected)); }
function record(value: unknown, keys: string[]): Record<string, unknown> {
  requireState(typeof value === 'object' && value !== null && !Array.isArray(value));
  const obj = value as Record<string, unknown>;
  equal(Object.keys(obj).sort(), [...keys].sort());
  return obj;
}
function parse(text: string): unknown { requireState(typeof text === 'string' && text.length > 0 && text.length <= 4096); return JSON.parse(text); }
function identity(value: unknown, provenance: Provenance): NrlIdentity {
  const v = record(value, ['mode','source','appId','patch','pid','nonce']);
  requireState(v.mode === NRL_MODE && v.source === provenance.source && v.appId === provenance.appId && v.patch === provenance.patch);
  requireState(typeof v.pid === 'number' && Number.isSafeInteger(v.pid) && v.pid > 0 &&
    typeof v.nonce === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/u.test(v.nonce));
  return { mode: NRL_MODE, ...provenance, pid: v.pid, nonce: v.nonce };
}
function witness(value: unknown, provenance: Provenance): NrlWitness {
  const v = record(value, ['identity','phase','operation','rc','autocommit','executions']);
  requireState(v.phase === 'native-committed-reply-withheld' && v.operation === 'synthetic-op-v1' && v.rc === 0 && v.autocommit === 1 && v.executions === 1);
  return { identity: identity(v.identity, provenance), phase: 'native-committed-reply-withheld', operation: 'synthetic-op-v1', rc: 0, autocommit: 1, executions: 1 };
}
function status(deps: NrlDependencies): Status {
  const v = record(parse(deps.nativeStatus()), ['identity','phase','witness']);
  requireState(typeof v.phase === 'string' && phases.includes(v.phase as NativePhase));
  return { identity: identity(v.identity, deps.provenance), phase: v.phase as NativePhase, witness: v.witness === null ? null : witness(v.witness, deps.provenance) };
}
function directory(value: unknown): string {
  requireState(typeof value === 'string' && /^\/[A-Za-z0-9._/-]+$/u.test(value) && value.endsWith('/' + NRL_DIRECTORY) &&
    value.slice(1).split('/').every(part => part && part !== '.' && part !== '..'));
  return value;
}
async function schema(db: Connection, expected: string[][]) {
  const rows = await db.getAllAsync<{ name: string; type: string; sql: string }>(schemaQuery);
  equal(rows.map(row => [row.name, row.type, row.sql]), expected);
}
async function version(db: Connection, expected: number) {
  equal((await db.getAllAsync<{ user_version: number }>('PRAGMA user_version')).map(row => row.user_version), [expected]);
}
async function payload(db: Connection, applied: boolean) {
  const expected = [['nrl_accounts', 'table', accountSchema]];
  if (applied) expected.push(['nrl_operations', 'table', operationSchema]);
  expected.push(['nrl_receipts', 'table', receiptSchema]);
  await schema(db, expected); await version(db, applied ? 2 : 1);
  const accounts = await db.getAllAsync<{ id: string; balance: number }>('SELECT id, balance FROM nrl_accounts ORDER BY id');
  equal(accounts.map(row => [row.id, row.balance]), [['synthetic-account', applied ? 12500 : 10000]]);
  const receipts = await db.getAllAsync<{ id: string; delta: number }>('SELECT id, delta FROM nrl_receipts ORDER BY id');
  equal(receipts.map(row => [row.id, row.delta]), applied ? [['seed',10000],['synthetic-op-v1',2500]] : [['seed',10000]]);
  if (applied) {
    const operations = await db.getAllAsync<{ id: string; delta: number }>('SELECT id, delta FROM nrl_operations ORDER BY id');
    equal(operations.map(row => [row.id, row.delta]), [['synthetic-op-v1',2500]]);
  }
  equal((await db.getAllAsync<{ integrity_check: string }>('PRAGMA integrity_check')).map(row => row.integrity_check), ['ok']);
}
export function createNativeResponseLossSession(deps: NrlDependencies) {
  const p = deps.provenance;
  requireState(/^[a-f0-9]{40}$/u.test(p.source) && /^[a-f0-9]{64}$/u.test(p.patch) &&
    p.appId === 'com.tanik.tkstoragediagnostic.r' + p.source.slice(0,12));
  let attempted = false;
  let settlement: 'pending' | 'fulfilled' | 'rejected' = 'pending';
  const held: object[] = [];
  let observed: NrlWitness | null = null;
  let invalidation: Promise<void> | undefined;
  function invalidate(): Promise<void> {
    observed = null;
    return invalidation ??= Promise.resolve().then(() => deps.invalidateObservation()).catch(() => { /* uncertain witness, never report ready */ });
  }
  function stillReady(): boolean {
    try {
      if (!observed || settlement !== 'pending') return false;
      const s = status(deps);
      const ok = s.phase === 'observed' && JSON.stringify(s.witness) === JSON.stringify(observed) &&
        JSON.stringify(s.identity) === JSON.stringify(observed.identity);
      if (!ok) void invalidate();
      return ok;
    } catch { void invalidate(); return false; }
  }
  async function arm(): Promise<Result> {
    if (attempted) return { status: 'blocked', stage: 'process' };
    attempted = true;
    let stage: Stage = 'process';
    let started = false;
    try {
      const initial = status(deps);
      requireState(initial.phase === 'idle' && initial.witness === null);
      started = true;
      stage = 'reservation';
      const dir = directory(await deps.reserveFresh());
      const reserved = status(deps);
      equal(reserved.identity, initial.identity); requireState(reserved.phase === 'reserved' && reserved.witness === null);
      stage = 'open';
      const db = await deps.open(NRL_DATABASE, options, dir);
      held.push(db); requireState(db.databasePath === dir + '/' + NRL_DATABASE);
      stage = 'baseline';
      await schema(db, []); await version(db, 0);
      await db.execAsync('PRAGMA journal_mode=DELETE; PRAGMA synchronous=FULL;');
      equal((await db.getAllAsync<{ journal_mode: string }>('PRAGMA journal_mode')).map(row => row.journal_mode), ['delete']);
      equal((await db.getAllAsync<{ synchronous: number }>('PRAGMA synchronous')).map(row => row.synchronous), [2]);
      await db.execAsync("BEGIN IMMEDIATE; " + accountSchema + "; " + receiptSchema +
        "; INSERT INTO nrl_accounts VALUES ('synthetic-account',10000); INSERT INTO nrl_receipts VALUES ('seed',10000); PRAGMA user_version=1; COMMIT;");
      requireState(!await db.isInTransactionAsync()); await payload(db, false);
      stage = 'transaction';
      await db.execAsync("BEGIN IMMEDIATE; UPDATE nrl_accounts SET balance=balance+2500 WHERE id='synthetic-account'; " + operationSchema +
        "; INSERT INTO nrl_operations VALUES ('synthetic-op-v1',2500); INSERT INTO nrl_receipts VALUES ('synthetic-op-v1',2500); PRAGMA user_version=2;");
      requireState(await db.isInTransactionAsync()); await payload(db, true);
      stage = 'arm'; await deps.armNative();
      const armed = status(deps);
      equal(armed.identity, initial.identity); requireState(armed.phase === 'armed' && armed.witness === null);
      stage = 'response';
      // Observe the actual native Promise, never a wrapper that suppresses settlement.
      const original = db.execAsync('COMMIT;');
      held.push(original);
      void original.then(() => { settlement = 'fulfilled'; void invalidate(); }, () => { settlement = 'rejected'; void invalidate(); });
      // Poll the independent native status channel. Waiting alone can NEVER yield ready.
      for (let i = 0; i < 200; i++) {
        await deps.wait();
        requireState(settlement === 'pending');
        const s = status(deps); equal(s.identity, initial.identity);
        requireState(s.phase === 'armed' || s.phase === 'committing' || s.phase === 'held');
        if (s.phase !== 'held') { requireState(s.witness === null); continue; }
        stage = 'witness';
        requireState(s.witness); equal(s.witness.identity, initial.identity);
        await deps.confirmObserved();
        await deps.wait();
        requireState(settlement === 'pending');
        const confirmed = status(deps);
        equal(confirmed.identity, initial.identity);
        requireState(confirmed.phase === 'observed'); equal(confirmed.witness, s.witness);
        observed = s.witness;
        return { status: 'ready', stage: 'native-reply-withheld', witness: s.witness };
      }
      throw new Error('Native readiness not observed');
    } catch { if (started) await invalidate(); return { status: 'blocked', stage }; }
    // Deliberately no cleanup/retry/rollback of the arm connection or original Promise.
  }
  async function inspect(): Promise<Result> {
    if (attempted) return { status: 'blocked', stage: 'process' };
    attempted = true;
    let stage: Stage = 'process';
    let db: Connection | undefined;
    let closing = false;
    try {
      const initial = status(deps); requireState(initial.phase === 'idle' && initial.witness === null);
      stage = 'reservation';
      const located = record(parse(await deps.locateExisting()), ['directory','witness']);
      const dir = directory(located.directory);
      const prior = witness(located.witness, p);
      requireState(prior.identity.pid !== initial.identity.pid && prior.identity.nonce !== initial.identity.nonce);
      const admitted = status(deps);
      equal(admitted.identity, initial.identity); requireState(admitted.phase === 'located'); equal(admitted.witness, prior);
      stage = 'open';
      db = await deps.open(NRL_DATABASE, options, dir);
      requireState(db.databasePath === dir + '/' + NRL_DATABASE);
      stage = 'recovery';
      await db.execAsync('PRAGMA query_only=ON;');
      equal((await db.getAllAsync<{ query_only: number }>('PRAGMA query_only')).map(row => row.query_only), [1]);
      requireState(!await db.isInTransactionAsync()); await payload(db, true);
      stage = 'close'; closing = true; await db.closeAsync(); db = undefined;
      const final = status(deps); equal(final.identity, initial.identity); requireState(final.phase === 'closed'); equal(final.witness, prior);
      return { status: 'pass', assertions: NRL_RECOVERY, previous: prior.identity, current: initial.identity };
    } catch {
      if (db && !closing) { try { await db.closeAsync(); } catch { /* blocked, never retry */ } }
      return { status: 'blocked', stage };
    }
  }
  return Object.freeze({ arm, inspect, stillReady });
}
