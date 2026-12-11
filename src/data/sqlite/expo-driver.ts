import type { SqliteDriver, SqliteValue } from './database';

/** Narrow, injected SDK boundary. Verified native package binding is a separate gate. */
export type ExpoSqliteConnection = Readonly<{
  execAsync(sql: string): Promise<void>;
  getFirstAsync<T>(sql: string, params: SqliteValue[]): Promise<T | null>;
  getAllAsync<T>(sql: string, params: SqliteValue[]): Promise<T[]>;
  runAsync(sql: string, params: SqliteValue[]): Promise<{ changes: number }>;
  closeAsync(): Promise<void>;
}>;
export type ExpoSqliteOpen = (name: string, options: { useNewConnection: true; enableChangeListener: false }, directory: string) => Promise<ExpoSqliteConnection>;
export type ExpoSqliteLocation = Readonly<{ name: string; directory: string }>;

/** No default directory, import, initialization or production activation here.
 * One composition owner must supply an approved local location and keep all access
 * to that database behind a single createSqliteDatabase manager.
 */
export function createExpoSqliteOpener(openDatabaseAsync: ExpoSqliteOpen, location: ExpoSqliteLocation): () => Promise<SqliteDriver> {
  const { name, directory } = location;
  if (typeof name !== 'string' || !name.trim() || name === '.' || name === '..' || name === ':memory:' ||
    /[/\\\u0000-\u001f\u007f]/u.test(name) || typeof directory !== 'string' || !directory.trim() || /\u0000/u.test(directory)) {
    throw new Error('Invalid SQLite location');
  }
  return async () => {
    const native = await openDatabaseAsync(name, { useNewConnection: true, enableChangeListener: false }, directory);
    const driver: SqliteDriver = {
      exec: sql => native.execAsync(sql),
      first: <T>(sql: string, params: readonly SqliteValue[]) => native.getFirstAsync<T>(sql, [...params]),
      all: <T>(sql: string, params: readonly SqliteValue[]) => native.getAllAsync<T>(sql, [...params]),
      run: async (sql, params) => ({ changes: (await native.runAsync(sql, [...params])).changes }),
      close: () => native.closeAsync(),
    };
    return Object.freeze(driver);
  };
}
