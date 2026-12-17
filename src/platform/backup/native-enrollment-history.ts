import type { SQLiteDatabase } from 'expo-sqlite';
import { createEnrollmentHistory, type GenesisEvidence, type EnrollmentInventory, type RemoteEnrollmentEvidence } from '../../data/backup/enrollment-history';

/** Separate nonsecret SQLite history survives SecureStore's shared passcode/Keystore invalidation domain. */
export async function openNativeEnrollmentHistory(database: SQLiteDatabase, input: {
  installation: GenesisEvidence['installation'];
  localInventory(): Promise<EnrollmentInventory>;
  remoteInventory(): Promise<RemoteEnrollmentEvidence>;
}) {
  const marker = 'tkmoney-backup-enrollment-started-v1';
  await database.execAsync('CREATE TABLE IF NOT EXISTS backup_enrollment_history (id INTEGER PRIMARY KEY CHECK (id = 1), value TEXT NOT NULL)');
  return createEnrollmentHistory({
    async read() {
      const value = await database.getFirstAsync<{ value: string }>('SELECT value FROM backup_enrollment_history WHERE id = 1');
      if (value && value.value !== marker) throw new Error('Enrollment history invalid');
      return value ? 'started' : 'absent';
    },
    async mark(kind) {
      await database.withExclusiveTransactionAsync(async transaction => {
        await transaction.execAsync('PRAGMA busy_timeout = 5000');
        const durability = await transaction.getFirstAsync<{ synchronous: number }>('PRAGMA synchronous');
        if (!durability || durability.synchronous < 2) throw new Error('Enrollment history durability unavailable');
        if (kind === 'genesis') {
          const prior = await transaction.getFirstAsync('SELECT value FROM backup_enrollment_history WHERE id = 1');
          const journal = await transaction.getFirstAsync('SELECT 1 FROM backup_candidate_state WHERE id = 1');
          if (prior || journal || await input.localInventory() !== 'verified-empty') throw new Error('Enrollment history changed');
        }
        await transaction.runAsync('INSERT OR IGNORE INTO backup_enrollment_history (id, value) VALUES (1, ?)', marker);
        const row = await transaction.getFirstAsync<{ value: string }>('SELECT value FROM backup_enrollment_history WHERE id = 1');
        if (row?.value !== marker) throw new Error('Enrollment history readback failed');
      });
    },
  }, async () => {
    const [local, remote] = await Promise.all([input.localInventory(), input.remoteInventory()]);
    // Presence is evidence even when custody loss makes the HMAC unreadable. Never initialize/rewrite it here.
    const journal = await database.getFirstAsync<{ present: number }>('SELECT 1 AS present FROM backup_candidate_state WHERE id = 1');
    return { installation: input.installation, local, remote: remote.inventory, current: remote.isCurrent, journal: journal ? 'retained' : 'verified-empty' };
  });
}
