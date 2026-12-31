import { createSqliteDatabase, SqliteFoundationError, type ReadSession, type SqliteDriver, type WriteSession } from '../sqlite/database';
import { verifyMaintenanceV12Schema, verifyMaintenanceV13Schema } from '../sqlite/account-upgrade';
import { readV13Identity } from '../sqlite/maintenance-identity-v13';
import { ISOLATED_RECEIPT_MIGRATIONS } from '../sqlite/maintenance-receipt-migrations';
import { maintenanceReceipt, reconcileIsolatedMaintenanceReceipt, runIsolatedMaintenanceTransaction, sameMaintenanceReceipt,
  validateMaintenanceReceipt, type IsolatedMaintenancePort, type MaintenanceDatabaseIdentity,
  type MaintenanceReceipt, type MaintenanceTransactionResult } from './atomic-receipt';
import type { MaintenanceIntent } from './coordinator';

const columns = 'version,status,operationId,scope,kind,databaseId,generation,createdAt,sourceDigest,targetDigest,artifactId';
const insert = 'INSERT INTO reset_operation_receipts (' + columns + ') VALUES (?,?,?,?,?,?,?,?,?,?,?)';
type ReceiptDatabase = Readonly<{
  snapshot<T>(work: (session: ReadSession) => Promise<T>): Promise<T>;
  write<T>(work: (session: WriteSession) => Promise<T>): Promise<T>;
}>;
type ReceiptOperations = Readonly<{
  observe(session: ReadSession): Promise<MaintenanceDatabaseIdentity>;
  mutate(session: WriteSession, intent: MaintenanceIntent): Promise<void>;
  verifyPost(session: ReadSession, intent: MaintenanceIntent): Promise<boolean>;
  isCurrent(): boolean;
}>;

/** The existing V12 or V13 financial owner issues this scoped session. It is not a
 * second SQLite manager or an independent identity/authorization issuer. */
export type OwnedV12MaintenanceSession = Readonly<{
  isCurrent(): boolean;
  read<T>(work: (session: ReadSession) => Promise<T>): Promise<T>;
  write<T>(work: (session: WriteSession) => Promise<T>): Promise<T>;
}>;

export function createOwnedV12ReceiptAdapter(owner: OwnedV12MaintenanceSession,
    options: Omit<ReceiptOperations, 'isCurrent'>) {
  return receiptOperations({ snapshot: owner.read, write: owner.write }, { ...options, isCurrent: owner.isCurrent });
}

/** Isolated fixture only. The caller must hold the financial owner and supply
 * independent identity, generation, lease and postcondition observations.
 * These callbacks do not establish a native authority or authorize production.
 */
export function createIsolatedV12ReceiptAdapter(options: Readonly<{
  driver: SqliteDriver;
  observe(session: ReadSession): Promise<MaintenanceDatabaseIdentity>;
  mutate(session: WriteSession, intent: MaintenanceIntent): Promise<void>;
  verifyPost(session: ReadSession, intent: MaintenanceIntent): Promise<boolean>;
  isCurrent(): boolean;
}>) {
  const database = createSqliteDatabase(async () => options.driver, ISOLATED_RECEIPT_MIGRATIONS, {
    async beforeMigrations(session, version) {
      if (version !== 12) throw new SqliteFoundationError('unsupported-schema');
      await verifyMaintenanceV12Schema(session);
    },
    async afterMigrations(session, version) {
      if (version !== 12) throw new SqliteFoundationError('unsupported-schema');
      await verifyMaintenanceV12Schema(session);
    },
  });
  return Object.freeze({ initialize: database.initialize, close: database.close,
    ...receiptOperations(database, options) });
}

function receiptOperations(database: ReceiptDatabase, options: ReceiptOperations) {
  const requireCurrent = () => {
    if (!options.isCurrent()) throw new Error('Maintenance ownership changed');
  };
  const port: IsolatedMaintenancePort = {
    write: work => database.write(async session => {
      requireCurrent();
      return work(session);
    }),
    read: work => database.snapshot(work),
    async observe(session) {
      const observed = await options.observe(session);
      const version = (await session.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version;
      if (version === 13) {
        const actual = await readV13Identity(session);
        if (actual.databaseId !== observed.databaseId || actual.generation !== observed.generation) {
          throw new Error('V13 receipt identity changed');
        }
      } else if (version !== 12) throw new Error('Unsupported receipt schema');
      return observed;
    },
    async receipt(session, operationId) {
      return session.first<MaintenanceReceipt>('SELECT ' + columns +
        ' FROM reset_operation_receipts WHERE operationId=?', [operationId]);
    },
    async applySynthetic(session, intent) {
      requireCurrent();
      await options.mutate(session, intent);
      requireCurrent();
      if (!await options.verifyPost(session, intent)) throw new Error('Financial postcondition unavailable');
    },
    async persistReceipt(session, receipt) {
      requireCurrent();
      validateMaintenanceReceipt(receipt);
      const current = await port.observe(session);
      if (current.databaseId !== receipt.databaseId || current.generation !== receipt.generation ||
          current.sourceDigest !== receipt.targetDigest) throw new Error('Maintenance generation changed');
      const values = [receipt.version, receipt.status, receipt.operationId, receipt.scope, receipt.kind,
        receipt.databaseId, receipt.generation, receipt.createdAt, receipt.sourceDigest, receipt.targetDigest,
        receipt.artifactId];
      if ((await session.run(insert, values)).changes !== 1) throw new Error('Receipt insertion unavailable');
      requireCurrent();
    },
  };
  return Object.freeze({
    async run(intent: MaintenanceIntent, identity: MaintenanceDatabaseIdentity): Promise<MaintenanceTransactionResult> {
      if (!options.isCurrent()) return 'rejected';
      const result = await runIsolatedMaintenanceTransaction(port, intent, identity);
      if (result !== 'already-committed') return result;
      return await this.reconcile(intent, identity) === 'committed' ? result : 'unknown';
    },
    async reconcile(intent: MaintenanceIntent, identity: MaintenanceDatabaseIdentity):
        Promise<'committed' | 'conflict' | 'unknown'> {
      if (!options.isCurrent()) return 'unknown';
      let expected: MaintenanceReceipt;
      try { expected = maintenanceReceipt(intent, identity); } catch { return 'unknown'; }
      try {
        const version = await database.snapshot(async session =>
          (await session.first<{ user_version: number }>('PRAGMA user_version', []))?.user_version);
        if (version === 13) {
          const verified = await database.snapshot(async session => {
            await verifyMaintenanceV13Schema(session);
            const actual = await readV13Identity(session);
            if (actual.databaseId !== expected.databaseId ||
                !((actual.generation === expected.generation && actual.lastOperationId !== expected.operationId) ||
                  (actual.generation === expected.generation + 1 && actual.lastOperationId === expected.operationId))) return false;
            const saved = await session.first<MaintenanceReceipt>('SELECT ' + columns +
              ' FROM reset_operation_receipts WHERE operationId=?', [expected.operationId]);
            validateMaintenanceReceipt(saved);
            if (!sameMaintenanceReceipt(saved, expected)) return false;
            const current = await options.observe(session);
            return current.databaseId === expected.databaseId && current.generation === expected.generation &&
              current.sourceDigest === expected.targetDigest && await options.verifyPost(session, intent);
          });
          return verified && options.isCurrent() ? 'committed' : 'unknown';
        }
        if (version !== 12) return 'unknown';
      } catch { return 'unknown'; }
      const result = await reconcileIsolatedMaintenanceReceipt(port, expected);
      if (result !== 'committed') return result;
      try {
        const valid = await database.snapshot(async session => {
          await verifyMaintenanceV12Schema(session);
          const current = await options.observe(session);
          return current.databaseId === expected.databaseId && current.generation === expected.generation &&
            current.sourceDigest === expected.targetDigest && await options.verifyPost(session, intent);
        });
        return valid && options.isCurrent() ? 'committed' : 'unknown';
      } catch { return 'unknown'; }
    },
  });
}
