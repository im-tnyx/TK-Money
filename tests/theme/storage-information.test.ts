import assert from 'node:assert/strict';
import test from 'node:test';
import type { DatabaseSnapshot, Cell } from '../../src/data/backup/snapshot';
import { projectStorageReport } from '../../src/data/maintenance/storage-report';
import { storageInformationModel } from '../../src/features/settings/storage-information-model';

const cell = (value: string): Cell => ({ type: 'text', value });
const database = {
  schemaVersion: 11, databaseBytes: 2048, accountCount: 2,
  tables: [
    { name: 'accounts', columns: [], rows: [['a','','','','active'], ['b','','','','archived']].map(row => row.map(cell)) },
    { name: 'ledger_events', columns: [], rows: [['a','opening'], ['b','expense']].map(row => row.map(cell)) },
  ],
} as unknown as DatabaseSnapshot;

test('storage report uses measured database bytes and includes all observed backup bytes', () => {
  const report = projectStorageReport(database, [{ bytes: 1024, status: 'verified' }, { bytes: 1024, status: 'incomplete' }]);
  assert.deepEqual(report, { databaseBytes: 2048, schemaVersion: 11, accounts: 2, archived: 1, transactions: 1, backupBytes: 2048, backups: 1 });
  const model = storageInformationModel(report);
  assert.equal(model.measuredTotal, '4 KiB');
  assert.equal(model.databaseSize, '2 KiB');
  assert.equal(model.localBytes, '2 KiB');
  assert.equal(model.schemaVersion, '11');
});
test('unobserved or invalid backup storage does not become zero or a complete measured total', () => {
  for (const files of [null, [{ bytes: -1, status: 'verified' }], [{ bytes: NaN, status: 'verified' }]]) {
    const report = projectStorageReport(database, files);
    assert.equal(report.backupBytes, null);
    assert.equal(report.backups, null);
    const model = storageInformationModel(report);
    assert.equal(model.databaseSize, '2 KiB');
    assert.equal(model.measuredTotal, 'Unavailable');
    assert.equal(model.localBytes, 'Unavailable');
    assert.equal(model.backups, 'Unavailable');
  }
});
test('observed empty inventory is zero; absent report is unavailable', () => {
  const model = storageInformationModel(projectStorageReport(database, []));
  assert.equal(model.measuredTotal, '2 KiB');
  assert.equal(model.localBytes, '0 B');
  assert.equal(model.backups, '0');
  assert.equal(storageInformationModel(null).databaseSize, 'Unavailable');
  assert.equal(storageInformationModel(null).measuredTotal, 'Unavailable');
});
