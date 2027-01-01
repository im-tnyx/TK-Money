import { SqliteFoundationError, type WriteSession } from '../sqlite/database';
import { validateMaintenanceIntent, type MaintenanceIntent } from './coordinator';

/** Operational V12 receipt contract; exact V11 remains receipt-free. */
export type MaintenanceReceipt = Readonly<{
  version: 1; status: 'committed'; operationId: string; scope: string; kind: MaintenanceIntent['kind'];
  databaseId: string; generation: number; createdAt: string; sourceDigest: string; targetDigest: string; artifactId: string | null;
}>;
export type MaintenanceDatabaseIdentity = Readonly<{ databaseId: string; generation: number; sourceDigest: string }>;
export type MaintenanceTransactionResult = 'committed' | 'already-committed' | 'rejected' | 'rolled-back' | 'unknown';

function validIdentity(identity: MaintenanceDatabaseIdentity): boolean {
  return /^[A-Za-z0-9_.:-]{1,128}$/.test(identity.databaseId) &&
    Number.isSafeInteger(identity.generation) && identity.generation >= 0 &&
    /^[a-f0-9]{64}$/.test(identity.sourceDigest);
}

export function maintenanceReceipt(intent: MaintenanceIntent, identity: MaintenanceDatabaseIdentity): MaintenanceReceipt {
  validateMaintenanceIntent(intent);
  if (!validIdentity(identity) || identity.sourceDigest !== intent.sourceDigest) throw new Error('Maintenance binding unavailable');
  return Object.freeze({ version: 1, status: 'committed', operationId: intent.id, scope: intent.scope,
    kind: intent.kind, databaseId: identity.databaseId, generation: identity.generation, createdAt: intent.createdAt,
    sourceDigest: intent.sourceDigest, targetDigest: intent.targetDigest, artifactId: intent.artifactId });
}

export function validateMaintenanceReceipt(value: unknown): asserts value is MaintenanceReceipt {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Maintenance receipt unavailable');
  const x = value as Record<string, unknown>;
  const keys = ['artifactId', 'createdAt', 'databaseId', 'generation', 'kind', 'operationId', 'scope', 'sourceDigest', 'status', 'targetDigest', 'version'];
  if (Object.keys(x).sort().join(',') !== keys.join(',') || x.version !== 1 || x.status !== 'committed' ||
      typeof x.operationId !== 'string' || !/^[a-f0-9]{32}$/.test(x.operationId) ||
      typeof x.scope !== 'string' || !x.scope || x.scope.length > 1024 ||
      !['restore', 'reset-financial', 'reset-app'].includes(x.kind as string) ||
      typeof x.createdAt !== 'string' || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(x.createdAt) ||
      !Number.isFinite(Date.parse(x.createdAt)) || new Date(x.createdAt).toISOString() !== x.createdAt ||
      typeof x.databaseId !== 'string' || !/^[A-Za-z0-9_.:-]{1,128}$/.test(x.databaseId) ||
      typeof x.generation !== 'number' || !Number.isSafeInteger(x.generation) || x.generation < 0 ||
      typeof x.sourceDigest !== 'string' || !/^[a-f0-9]{64}$/.test(x.sourceDigest) ||
      typeof x.targetDigest !== 'string' || !/^[a-f0-9]{64}$/.test(x.targetDigest) ||
      (x.artifactId !== null && (typeof x.artifactId !== 'string' || !/^[a-f0-9]{32}$/.test(x.artifactId)))) {
    throw new Error('Maintenance receipt unavailable');
  }
}

/** Read-only consistency check. Receipt claims do not establish an installation
 * identity or the initial generation, even when they form a valid chain. */
export async function inspectMaintenanceReceiptContinuity(session: Pick<WriteSession, 'all'>):
    Promise<'empty' | 'consistent'> {
  const rows = await session.all<unknown>('SELECT version,status,operationId,scope,kind,databaseId,generation,createdAt,sourceDigest,targetDigest,artifactId FROM reset_operation_receipts ORDER BY generation,operationId', []);
  let previous: MaintenanceReceipt | undefined;
  for (const row of rows) {
    validateMaintenanceReceipt(row);
    // Financial records or preferences can change legitimately between operations.
    // Their digests therefore cannot establish cross-operation continuity.
    if (previous && (row.databaseId !== previous.databaseId || row.generation <= previous.generation)) {
      throw new Error('Maintenance receipt continuity unavailable');
    }
    previous = row;
  }
  return previous ? 'consistent' : 'empty';
}

/** Both inputs must already have passed the strict receipt codec. */
export function sameMaintenanceReceipt(a: MaintenanceReceipt, b: MaintenanceReceipt): boolean {
  return a.operationId === b.operationId && a.scope === b.scope && a.kind === b.kind &&
    a.databaseId === b.databaseId && a.generation === b.generation && a.createdAt === b.createdAt &&
    a.sourceDigest === b.sourceDigest && a.targetDigest === b.targetDigest && a.artifactId === b.artifactId;
}

/** Same WriteSession for mutation and receipt. The caller's transaction must
 * serialize writers and roll back both on any callback failure. The V12 owner
 * supplies this queue; native identity and product admission remain separate. */
export type IsolatedMaintenancePort = Readonly<{
  write<T>(work: (session: WriteSession) => Promise<T>): Promise<T>;
  read<T>(work: (session: Pick<WriteSession, 'first' | 'all'>) => Promise<T>): Promise<T>;
  observe(session: Pick<WriteSession, 'first' | 'all'>): Promise<MaintenanceDatabaseIdentity>;
  receipt(session: Pick<WriteSession, 'first' | 'all'>, operationId: string): Promise<unknown | null>;
  applySynthetic(session: WriteSession, intent: MaintenanceIntent): Promise<void>;
  persistReceipt(session: WriteSession, receipt: MaintenanceReceipt): Promise<void>;
}>;

/** Never automatically retries an unknown commit. 'rolled-back' is returned
 * only when the existing SQLite foundation reports a successful rollback. */
export async function runIsolatedMaintenanceTransaction(port: IsolatedMaintenancePort, intent: MaintenanceIntent,
    expectedIdentity: MaintenanceDatabaseIdentity): Promise<MaintenanceTransactionResult> {
  let expected: MaintenanceReceipt;
  try { expected = maintenanceReceipt(intent, expectedIdentity); } catch { return 'rejected'; }
  let refused = false;
  try {
    const result = await port.write(async session => {
      const current = await port.observe(session);
      if (!validIdentity(current) || current.databaseId !== expected.databaseId || current.generation !== expected.generation) {
        refused = true; throw new Error('Maintenance database changed');
      }
      const prior = await port.receipt(session, intent.id);
      if (prior !== null) {
        try { validateMaintenanceReceipt(prior); } catch { refused = true; throw new Error('Receipt unreadable'); }
        if (!sameMaintenanceReceipt(prior, expected)) { refused = true; throw new Error('Operation identity conflict'); }
        return 'already-committed' as const;
      }
      if (current.sourceDigest !== expected.sourceDigest) {
        refused = true; throw new Error('Maintenance generation changed');
      }
      await port.applySynthetic(session, intent);
      await port.persistReceipt(session, expected);
      const saved = await port.receipt(session, intent.id);
      try { validateMaintenanceReceipt(saved); } catch { throw new Error('Receipt write unverified'); }
      if (!sameMaintenanceReceipt(saved, expected)) throw new Error('Receipt write mismatch');
      return 'committed' as const;
    });
    return result;
  } catch (error) {
    if (error instanceof SqliteFoundationError && (error.code === 'transaction' || error.code === 'statement')) {
      return refused ? 'rejected' : 'rolled-back';
    }
    return 'unknown';
  }
}

/** Read-only reconciliation. A missing or unreadable receipt never authorizes
 * another mutation; the existing coordinator retains its pending intent. */
export async function reconcileIsolatedMaintenanceReceipt(port: Pick<IsolatedMaintenancePort, 'read' | 'receipt' | 'observe'>,
    expected: MaintenanceReceipt): Promise<'committed' | 'conflict' | 'unknown'> {
  try {
    validateMaintenanceReceipt(expected);
    const { found, current } = await port.read(async session => ({
      found: await port.receipt(session, expected.operationId), current: await port.observe(session),
    }));
    if (!validIdentity(current)) return 'unknown';
    if (current.databaseId !== expected.databaseId || current.generation !== expected.generation) return 'conflict';
    if (found === null) return 'unknown';
    validateMaintenanceReceipt(found);
    return sameMaintenanceReceipt(found, expected) ? 'committed' : 'conflict';
  } catch { return 'unknown'; }
}
