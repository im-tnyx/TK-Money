import assert from 'node:assert/strict';
import test from 'node:test';
import type { DatabaseSnapshot, Cell } from '../../src/data/backup/snapshot';
import { projectStorageReport } from '../../src/data/maintenance/storage-report';
import { storageInformationModel, storageStatusLabel } from '../../src/features/settings/storage-information-model';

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
    assert.equal(model.measuredTotal, '-');
    assert.equal(model.localBytes, '-');
    assert.equal(model.backups, '-');
  }
});
test('observed empty inventory is zero; absent report is unavailable', () => {
  const model = storageInformationModel(projectStorageReport(database, []));
  assert.equal(model.measuredTotal, '2 KiB');
  assert.equal(model.localBytes, '0 B');
  assert.equal(model.backups, '0');
  assert.equal(storageInformationModel(null).databaseSize, '-');
  assert.equal(storageInformationModel(null).measuredTotal, '-');
});

test('first load and refresh placeholders cover every metric while preserving measured zero', () => {
  const placeholder = {
    measuredTotal: '-', databaseSize: '-', localBytes: '-', schemaVersion: '-',
    accounts: '-', archived: '-', transactions: '-', backups: '-',
  };
  assert.deepEqual(storageInformationModel(undefined), placeholder);
  assert.deepEqual(storageInformationModel(null), placeholder);
  assert.deepEqual(storageInformationModel({
    databaseBytes: 0, schemaVersion: 11, accounts: 0, archived: 0, transactions: 0,
    backupBytes: 0, backups: 0,
  }), {
    measuredTotal: '0 B', databaseSize: '0 B', localBytes: '0 B', schemaVersion: '11',
    accounts: '0', archived: '0', transactions: '0', backups: '0',
  });
});

test('storage status never claims an unmeasured total was measured', () => {
  assert.match(storageStatusLabel(null, true), /Reading/);
  assert.match(storageStatusLabel(null, false), /Refresh to retry/);
  const report = projectStorageReport(database, null);
  assert.match(storageStatusLabel(report, false), /Local backup storage not measured/);
  assert.equal(storageStatusLabel(projectStorageReport(database, []), false), 'Measured local storage');
});
