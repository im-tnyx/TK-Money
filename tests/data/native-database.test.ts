import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createNativeSqliteDatabase } from '../../src/data/sqlite/native-database';

test('native factory construction and unopened close do not require the native runtime', async () => {
  const database = createNativeSqliteDatabase({ name: 'fixture.db', directory: '/fixture' });
  await database.close();
  await database.close();
});

test('native factory validates explicit location before any native open', () => {
  for (const name of ['', ' ', '..', '../fixture.db', ':memory:', 'a\\b', 'a\0b']) {
    assert.throws(() => createNativeSqliteDatabase({ name, directory: '/fixture' }), /Invalid SQLite location/);
  }
  assert.throws(() => createNativeSqliteDatabase({ name: 'fixture.db', directory: '' }), /Invalid SQLite location/);
});
