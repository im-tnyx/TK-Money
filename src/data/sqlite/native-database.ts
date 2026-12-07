import { createSqliteDatabase } from './database';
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
