import { fitsUtf8, MAX_BACKUP_METADATA_BYTES } from '../../data/backup/byte-bounds';
import type { SQLiteDatabase } from 'expo-sqlite';
import type { AtomicBackupMetadata } from '../../data/backup/durable-cloud-journal';

/** A separate operational DB; never imports or opens the financial database/owner. */
export async function createNativeBackupMetadata(database: SQLiteDatabase): Promise<AtomicBackupMetadata> {
  await database.execAsync('PRAGMA busy_timeout = 5000; PRAGMA synchronous = FULL; CREATE TABLE IF NOT EXISTS backup_candidate_state (id INTEGER PRIMARY KEY CHECK (id = 1), value TEXT NOT NULL)');
  return Object.freeze({
    async transact<T>(work: (raw: string | null) => { next: string; result: T }): Promise<T> {
      let result: T;
      await database.withExclusiveTransactionAsync(async transaction => {
        await transaction.execAsync('PRAGMA busy_timeout = 5000');
        const durability = await transaction.getFirstAsync<{ synchronous: number }>('PRAGMA synchronous');
        if (!durability || durability.synchronous < 2) throw new Error('Backup metadata durability unavailable');
        // Expo begins a deferred transaction. Acquire its cross-connection write reservation BEFORE the read.
        await transaction.runAsync('UPDATE backup_candidate_state SET value = value WHERE id = 1');
        async function boundedRead() {
          const size = await transaction.getFirstAsync<{ bytes: number }>('SELECT length(CAST(value AS BLOB)) AS bytes FROM backup_candidate_state WHERE id = 1');
          if (size && (!Number.isSafeInteger(size.bytes) || size.bytes > MAX_BACKUP_METADATA_BYTES)) throw new Error('Backup metadata invalid');
          const row = await transaction.getFirstAsync<{ value: string }>('SELECT value FROM backup_candidate_state WHERE id = 1');
          if (row && (typeof row.value !== 'string' || !fitsUtf8(row.value, MAX_BACKUP_METADATA_BYTES))) throw new Error('Backup metadata invalid');
          return row;
        }
        const row = await boundedRead();
        const change = work(row?.value ?? null);
        if (typeof change.next !== 'string' || !fitsUtf8(change.next, MAX_BACKUP_METADATA_BYTES)) throw new Error('Backup metadata invalid');
        if (row) {
          const update = await transaction.runAsync('UPDATE backup_candidate_state SET value = ? WHERE id = 1 AND value = ?', change.next, row.value);
          if (update.changes !== 1) throw new Error('Backup metadata conflict');
        } else await transaction.runAsync('INSERT INTO backup_candidate_state (id, value) VALUES (1, ?)', change.next);
        const readback = await boundedRead();
        if (readback?.value !== change.next) throw new Error('Backup metadata readback failed');
        result = change.result;
      });
      return result!;
    },
  });
}
