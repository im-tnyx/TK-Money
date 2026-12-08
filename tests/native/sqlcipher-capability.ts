import type { ExpoSqliteConnection } from '../../src/data/sqlite/expo-driver';

/** Test-only build capability check. This is not a keyed opener or proof of file encryption. */
type MemoryConnection = Pick<ExpoSqliteConnection, 'getFirstAsync' | 'closeAsync'> & { readonly databasePath: string };
type OpenMemory = (name: ':memory:', options: { useNewConnection: true; enableChangeListener: false }) => Promise<MemoryConnection>;
export type SqlCipherCapability = Readonly<
  { status: 'available'; version: string } |
  { status: 'unavailable' } |
  { status: 'blocked'; stage: 'runtime' | 'open' | 'path' | 'probe' | 'close' }
>;

export async function probeSqlCipherCapability(openMemory: OpenMemory): Promise<SqlCipherCapability> {
  let connection: MemoryConnection;
  try {
    connection = await openMemory(':memory:', { useNewConnection: true, enableChangeListener: false });
  } catch {
    return { status: 'blocked', stage: 'open' };
  }
  let result: SqlCipherCapability = { status: 'blocked', stage: 'probe' };
  try {
    if (connection.databasePath !== ':memory:') {
      result = { status: 'blocked', stage: 'path' };
    } else {
      const row = await connection.getFirstAsync<{ cipher_version?: unknown }>('PRAGMA cipher_version', []);
      if (row === null) {
        result = { status: 'unavailable' };
      } else {
        const match = typeof row.cipher_version === 'string'
          ? /^(\d{1,3}\.\d{1,3}\.\d{1,3})(?: [A-Za-z][A-Za-z0-9 -]{0,31})?$/.exec(row.cipher_version)
          : null;
        if (match && match[0] === row.cipher_version && Number(match[1].split('.')[0]) > 0) result = { status: 'available', version: match[1] };
      }
    }
  } catch {
    result = { status: 'blocked', stage: 'probe' };
  }
  try { await connection.closeAsync(); }
  catch { return { status: 'blocked', stage: 'close' }; }
  return result;
}

/** Manual native diagnostic only; never import from the application root.
 * No file path, key, schema, data, migration, logging, or production admission.
 */
export async function runNativeSqlCipherCapabilityProbe(): Promise<SqlCipherCapability> {
  if (typeof __DEV__ === 'undefined' || !__DEV__) return { status: 'blocked', stage: 'runtime' };
  try {
    const { Platform } = await import('react-native');
    if (Platform.OS !== 'android' && Platform.OS !== 'ios') return { status: 'blocked', stage: 'runtime' };
    const { openDatabaseAsync } = await import('expo-sqlite');
    return await probeSqlCipherCapability((name, options) => openDatabaseAsync(name, options));
  } catch {
    return { status: 'blocked', stage: 'runtime' };
  }
}
