import { CASH_JOURNAL_MIGRATIONS } from './cash-journal-migrations';
import { createSqliteDatabase, type SqliteDriver } from './database';
import { createExpoSqliteOpener, type ExpoSqliteLocation, type ExpoSqliteOpen } from './expo-driver';

/** Actual package binding. The locked SDK declaration must satisfy our adapter contract. */
const openNativeDatabase: ExpoSqliteOpen = async (name, options, directory) => {
  const { openDatabaseAsync } = await import('expo-sqlite');
  return openDatabaseAsync(name, options, directory);
};

/** One composition owner supplies an approved private location and owns the manager.
 * Construction neither imports the native runtime nor opens a database. No default
 * location, backup policy, encryption or production activation is implied here.
 */
export function createNativeSqliteDatabase(location: ExpoSqliteLocation) {
  return createSqliteDatabase(createExpoSqliteOpener(openNativeDatabase, location));
}

/** Reserved, unencrypted development-only fixture. Never accept a production location. */
export const SYNTHETIC_CASH_DATABASE_NAME = 'tk-money-c1i-synthetic-cash-v2.db';
export function createSyntheticCashDatabase() {
  if (typeof __DEV__ === 'undefined' || !__DEV__) throw new Error('Synthetic storage is development only');
  return createSqliteDatabase(openSyntheticAccountsConnection, CASH_JOURNAL_MIGRATIONS);
}

/** Exact same reserved file for the exclusive version-aware synthetic owner. */
export async function openSyntheticAccountsConnection(): Promise<SqliteDriver> {
  if (typeof __DEV__ === 'undefined' || !__DEV__) throw new Error('Synthetic storage is development only');
  const { defaultDatabaseDirectory } = await import('expo-sqlite');
  if (typeof defaultDatabaseDirectory !== 'string' || !defaultDatabaseDirectory.trim()) throw new Error('Synthetic directory unavailable');
  return createExpoSqliteOpener(openNativeDatabase, { name: SYNTHETIC_CASH_DATABASE_NAME, directory: defaultDatabaseDirectory })();
}
