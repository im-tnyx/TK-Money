import { verifyMaintenanceV12Schema, verifyMaintenanceV13Schema } from './account-upgrade';
import { SqliteFoundationError, type ReadSession, type SqliteDriver, type WriteSession } from './database';
import { sameMaintenanceReceipt, validateMaintenanceReceipt, type MaintenanceReceipt } from '../maintenance/atomic-receipt';
import { MAINTENANCE_IDENTITY_V13_SQL } from './maintenance-receipt-migrations';

const id = (value: string) => /^[a-f0-9]{32}$/.test(value);
export type V13Identity = Readonly<{
  installationId: string; databaseId: string; generation: number; lastOperationId: string | null;
}>;

/** Exact row verification; no fallback ID generation on missing or conflicting data. */
export async function readV13Identity(session: ReadSession): Promise<V13Identity> {
  await verifyMaintenanceV13Schema(session);
  const version = (await session.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version;
  const ddl = await session.first<{ sql: string }>(
    "SELECT sql FROM sqlite_schema WHERE type='table' AND name='maintenance_identity'", []);
  if (version !== 13 || ddl?.sql !== MAINTENANCE_IDENTITY_V13_SQL.slice(0, -1)) {
    throw new SqliteFoundationError('unsupported-schema');
  }
  const rows = await session.all<V13Identity>(
    'SELECT installationId,databaseId,generation,lastOperationId FROM maintenance_identity', []);
  if (rows.length !== 1 || !id(rows[0].installationId) || !id(rows[0].databaseId) ||
      !Number.isSafeInteger(rows[0].generation) || rows[0].generation < 0 ||
      (rows[0].lastOperationId !== null && !id(rows[0].lastOperationId))) {
    throw new SqliteFoundationError('unsupported-schema');
  }
  return Object.freeze({ installationId: rows[0].installationId, databaseId: rows[0].databaseId,
    generation: rows[0].generation, lastOperationId: rows[0].lastOperationId });
}

/** Caller must own the selected file and a verified fresh enrollment marker
 * before supplying IDs. Legacy V12 ownership needs separate proof. DDL, row
 * and version commit atomically; this is not an identity issuer. */
export async function migrateOwnedV12Identity(driver: SqliteDriver,
    identity: Readonly<{ installationId: string; databaseId: string }>): Promise<void> {
  if (!id(identity.installationId) || !id(identity.databaseId)) throw new SqliteFoundationError('unsupported-schema');
  let began = false, committed = false;
  try {
    await driver.exec('PRAGMA foreign_keys = ON');
    await driver.exec('BEGIN IMMEDIATE');
    began = true;
    await verifyMaintenanceV12Schema(driver);
    if ((await driver.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version !== 12) {
      throw new SqliteFoundationError('unsupported-schema');
    }
    await driver.exec(MAINTENANCE_IDENTITY_V13_SQL);
    if ((await driver.run('INSERT INTO maintenance_identity VALUES (1,?,?,0,NULL)',
      [identity.installationId, identity.databaseId])).changes !== 1) throw new Error('Identity write unavailable');
    await driver.exec('PRAGMA user_version = 13');
    const actual = await readV13Identity(driver);
    if (actual.installationId !== identity.installationId || actual.databaseId !== identity.databaseId ||
        actual.generation !== 0 || actual.lastOperationId !== null) throw new Error('Identity readback unavailable');
    await driver.exec('COMMIT');
    committed = true;
  } catch (error) {
    if (began) {
      try { await driver.exec('ROLLBACK'); } catch { throw new SqliteFoundationError('rollback'); }
    }
    throw error;
  } finally {
    try { await driver.close(); }
    catch { if (committed) throw new SqliteFoundationError('unusable'); }
  }
}

/** Must run in the existing owner's write transaction after receipt and
 * target verification. Duplicate reconciliation is idempotent. */
export async function advanceV13Generation(session: WriteSession, expected: V13Identity,
    receipt: MaintenanceReceipt): Promise<V13Identity> {
  validateMaintenanceReceipt(receipt);
  const current = await readV13Identity(session);
  if (current.installationId !== expected.installationId || current.databaseId !== expected.databaseId ||
      receipt.databaseId !== current.databaseId) throw new Error('Identity binding changed');
  if (current.lastOperationId === receipt.operationId && current.generation === expected.generation + 1) {
    const saved = await session.first<MaintenanceReceipt>(
      'SELECT version,status,operationId,scope,kind,databaseId,generation,createdAt,sourceDigest,targetDigest,artifactId FROM reset_operation_receipts WHERE operationId=?',
      [receipt.operationId]);
    validateMaintenanceReceipt(saved);
    if (!sameMaintenanceReceipt(saved, receipt)) throw new Error('Maintenance receipt mismatch');
    return current;
  }
  if (current.generation !== expected.generation || receipt.generation !== expected.generation ||
      current.generation >= Number.MAX_SAFE_INTEGER) throw new Error('Stale maintenance generation');
  const stored = await session.first<MaintenanceReceipt>(
    'SELECT version,status,operationId,scope,kind,databaseId,generation,createdAt,sourceDigest,targetDigest,artifactId FROM reset_operation_receipts WHERE operationId=?',
    [receipt.operationId]);
  validateMaintenanceReceipt(stored);
  if (!sameMaintenanceReceipt(stored, receipt)) throw new Error('Maintenance receipt mismatch');
  if ((await session.run('UPDATE maintenance_identity SET generation=?,lastOperationId=? WHERE singleton=1 AND generation=? AND lastOperationId IS ?',
    [current.generation + 1, receipt.operationId, current.generation, current.lastOperationId])).changes !== 1) {
    throw new Error('Generation update unavailable');
  }
  return readV13Identity(session);
}
