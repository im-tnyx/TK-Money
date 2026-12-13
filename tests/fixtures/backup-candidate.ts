import { DatabaseSync } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { randomBytes } from 'node:crypto';
import { admitBackupDevelopment } from '../../src/data/backup/development-admission';
import type { ProtectedStore } from '../../src/data/backup/protected-custody';

export const candidateAdmission = () => admitBackupDevelopment({ development: true, dataset: 'synthetic', runtimeId: '1'.repeat(32) });
export const candidateRandom = async (size: number) => new Uint8Array(randomBytes(size));
export function protectedFixture() {
  const records = new Map<string, string>(); let count = 0, fault = -1, after = false, locked = false;
  const generated: Uint8Array[] = [];
  let tail: Promise<unknown> = Promise.resolve();
  const events: string[] = [];
  async function operation<T>(name: string, work: () => T): Promise<T> {
    events.push(name); const current = ++count;
    if (fault === current && !after) throw new Error('synthetic interruption');
    const value = work(); if (fault === current && after) throw new Error('synthetic lost response'); return value;
  }
  const store: ProtectedStore = {
    assertWindow() { if (locked) throw new Error('synthetic lock'); },
    exclusive<T>(work: () => Promise<T>) { const run = tail.then(work, work); tail = run.catch(() => {}); return run; },
    read: name => operation('read:' + name, () => records.get(name) ?? null),
    write: (name, value) => operation('write:' + name, () => { records.set(name, value); }),
  };
  return { store, records, events, generated,
    random: async (size: number) => { const bytes = await candidateRandom(size); generated.push(bytes); return bytes; },
    fault(n: number, lost = false) { count = 0; fault = n; after = lost; }, clearFault() { fault = -1; },
    setLocked(value: boolean) { locked = value; }, get count() { return count; } };
}
/** Native-shaped async facade over actual host SQLite; never presented as native acceptance. */
export function hostSqlite(path: string) {
  const db = new DatabaseSync(path, { timeout: 5000 });
  const connection = {
    execAsync: async (sql: string) => { db.exec(sql); },
    runAsync: async (sql: string, ...parameters: Array<string | number>) => ({ changes: Number(db.prepare(sql).run(...parameters).changes) }),
    getFirstAsync: async (sql: string, ...parameters: Array<string | number>) => db.prepare(sql).get(...parameters) ?? null,
    withExclusiveTransactionAsync: async (work: (transaction: unknown) => Promise<void>) => {
      db.exec('BEGIN');
      try { await work(connection); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    closeAsync: async () => { db.close(); },
  };
  return connection as unknown as SQLiteDatabase;
}
