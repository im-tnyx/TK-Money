import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readBackupOwnerInventory, sqliteInventoryUri } from '../../src/platform/backup/native-lifecycle-status';
import { createBackupOwnerLifecycle } from '../../src/data/backup/owner-lifecycle';
import { completeResetStatusEligible } from '../../src/data/maintenance/backup-lifecycle-status';
import { createFreshEnrollment, withBackupGenesis } from '../../src/platform/accounts/native-installation-identity';
import { createV11DevelopmentAccountComposition } from '../../src/platform/accounts/isolated-account-upgrade-orchestrator';
import { driver, fixture } from '../fixtures/data-backup-financial';
const raw = '/data/data/com.tanik/files/SQLite';
test('installed Android SQLite and FileSystem contracts reproduce raw path rejection', () => {
  const sqlite = readFileSync('node_modules/expo-sqlite/android/src/main/java/expo/modules/sqlite/SQLiteModule.kt', 'utf8');
  const file = readFileSync('node_modules/expo-file-system/android/src/main/java/expo/modules/filesystem/unifiedfile/JavaFile.kt', 'utf8');
  assert.match(sqlite, /androidContext.filesDir.canonicalPath/);
  assert.match(file, /File\(URI.create\(uri.toString\(\)\)\)/);
  assert.throws(() => new URL(raw));
  assert.equal(sqliteInventoryUri(raw), 'file://' + raw);
  assert.equal(sqliteInventoryUri('file://' + raw), 'file://' + raw);
});
for (const path of ['https://example.test/SQLite', 'file://remote/SQLite', '/a/../SQLite', '/a/Other', 'file:///a/SQLite?x=1']) {
  test('invalid inventory scope rejected: ' + path, () => assert.throws(() => sqliteInventoryUri(path)));
}
for (const mode of ['fresh', 'retained', 'unknown', 'interrupted'] as const) {
  test('selected fresh V13 startup with actual inventory composition: ' + mode, () => fixture(async path => {
    const values = new Map<string, string>(), secure = new Map<string, string>();
    let fail = mode === 'interrupted', inventoryCalls = 0;
    const storage = { getAllKeys: async () => [...values.keys()], getItem: async (key: string) => values.get(key) ?? null,
      async setItem(key: string, value: string) { if (fail) throw Error('synthetic persistence interruption'); values.set(key, value); } };
    const inventory = () => readBackupOwnerInventory({ storage, document: { exists: true, list: () => [] }, databaseDirectory: raw,
      credentials: () => mode === 'unknown' ? 'UNKNOWN' : 'VERIFIED_ABSENT',
      directory(...parts) {
        inventoryCalls++;
        if (typeof parts[0] === 'string') assert.equal(new URL(parts[0]).protocol, 'file:');
        return { exists: true, list: () => mode === 'retained' ? [{ name: 'retained-backup' }] : [] };
      } });
    const lifecycle = () => createBackupOwnerLifecycle(storage, inventory);
    const enrollment = createFreshEnrollment({ read: async key => secure.get(key) ?? null,
      async write(key, value) { secure.set(key, value); }, random: async size => new Uint8Array(size).fill(secure.size + 1) });
    let genesisCalls = 0;
    const wrapped = withBackupGenesis(enrollment, async identity => { genesisCalls++; await lifecycle().initializeFresh(identity, true); });
    const scheduler = () => ({ reconcile: async (accountId: string) => ({ status: 'retry-required' as const, accountId, reason: 'observation' as const, scheduled: 0, cancelled: 0 }),
      requestPermission: async () => ({ status: 'retry-required' as const }) });
    const compose = () => createV11DevelopmentAccountComposition(async () => driver(path), work => work('INR'), scheduler,
      () => new Date('2026-12-13T00:00:00.000Z'), async () => wrapped, async () => null);
    let owner = compose();
    try {
      assert.equal(await owner.initialize(), mode !== 'interrupted');
      fail = false; await owner.close(); owner = compose();
      assert.equal(await owner.initialize(), true);
      const identity = (await owner.inspectMaintenanceIdentity())!;
      assert.equal(completeResetStatusEligible(await lifecycle().status(identity)), mode === 'fresh');
      assert.equal(genesisCalls, 1); // restart never promotes an interrupted or old enrollment.
      assert.ok(inventoryCalls > 0 || mode === 'unknown');
      assert.equal(identity.generation, 0);
    } finally { await owner.close(); }
  }, false));
}
