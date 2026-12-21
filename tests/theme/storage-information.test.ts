import assert from 'node:assert/strict';
import test from 'node:test';
import type { DatabaseSnapshot, Cell } from '../../src/data/backup/snapshot';
import { projectStorageReport, type StorageReport } from '../../src/data/maintenance/storage-report';
import { storageInformationModel, storageStatusLabel } from '../../src/features/settings/storage-information-model';

const cell = (value: string): Cell => ({ type: 'text', value });
const database = {
  schemaVersion: 11, databaseBytes: 2048, accountCount: 2,
  tables: [
    { name: 'accounts', columns: ['id', 'name', 'type', 'currency', 'status'], rows: [['a','','','','active'], ['b','','','','archived']].map(row => row.map(cell)) },
    { name: 'ledger_events', columns: ['id', 'kind'], rows: [['a','opening'], ['b','expense']].map(row => row.map(cell)) },
  ],
} as unknown as DatabaseSnapshot;

test('storage report uses measured database bytes and includes all observed backup bytes', () => {
  const report = projectStorageReport(database, [{ bytes: 1024, status: 'not-rechecked' }, { bytes: 1024, status: 'incomplete' }]);
  assert.deepEqual(report, { databaseBytes: 2048, schemaVersion: 11, accounts: 2, active: 1, archived: 1, transactions: 1, backupBytes: 2048, backups: 1 });
  const model = storageInformationModel(report);
  assert.equal(model.measuredTotal, '4 KiB');
  assert.equal(model.databaseSize, '2 KiB');
  assert.equal(model.localBytes, '2 KiB');
  assert.equal(model.accounts, '2');
  assert.equal(model.active, '1');
  assert.equal(model.archived, '1');
  assert.equal(model.transactions, '1');
  assert.equal(model.backups, '1');
  assert.equal(model.cloud, null);
  assert.equal('schemaVersion' in model, false);
});
test('unobserved or invalid backup storage does not become zero or a complete measured total', () => {
  for (const files of [null, [{ bytes: -1, status: 'not-rechecked' }], [{ bytes: NaN, status: 'not-rechecked' }],
    [{ bytes: Number.MAX_SAFE_INTEGER, status: 'not-rechecked' }, { bytes: 1, status: 'incomplete' }]]) {
    const report = projectStorageReport(database, files);
    assert.equal(report.backupBytes, null);
    assert.equal(report.backups, null);
    const model = storageInformationModel(report);
    assert.equal(model.databaseSize, '2 KiB');
    assert.equal(model.measuredTotal, '-');
    assert.equal(model.localBytes, '-');
    assert.equal(model.backups, '-');
    assert.equal(model.accounts, '2');
    assert.equal(model.active, '1');
    assert.equal(model.archived, '1');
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
    measuredTotal: '-', databaseSize: '-', localBytes: '-',
    accounts: '-', active: '-', archived: '-', transactions: '-', backups: '-', cloud: null,
  };
  assert.deepEqual(storageInformationModel(undefined), placeholder);
  assert.deepEqual(storageInformationModel(null), placeholder);
  assert.deepEqual(storageInformationModel({
    databaseBytes: 0, schemaVersion: 11, accounts: 0, active: 0, archived: 0, transactions: 0,
    backupBytes: 0, backups: 0,
  }), {
    measuredTotal: '0 B', databaseSize: '0 B', localBytes: '0 B',
    accounts: '0', active: '0', archived: '0', transactions: '0', backups: '0', cloud: null,
  });
});

test('storage status never claims an unmeasured total was measured', () => {
  assert.match(storageStatusLabel(null, true), /Reading/);
  assert.match(storageStatusLabel(null, false), /Refresh to retry/);
  const report = projectStorageReport(database, null);
  assert.match(storageStatusLabel(report, false), /Local backup storage not measured/);
  assert.equal(storageStatusLabel(projectStorageReport(database, []), false), 'Measured local storage');
  const overflow = { ...projectStorageReport(database, []), databaseBytes: Number.MAX_SAFE_INTEGER, backupBytes: 1 };
  assert.equal(storageInformationModel(overflow).measuredTotal, '-');
  assert.match(storageStatusLabel(overflow, false), /Storage not measured/);
  const invalid = { ...overflow, databaseBytes: -1, backupBytes: 1024 };
  assert.equal(storageInformationModel(invalid).measuredTotal, '-');
  assert.match(storageStatusLabel(invalid, false), /Storage not measured/);
});

test('account counts are classified from the verified inventory and unknown status is not active', () => {
  const accountTable = database.tables[0];
  const reordered = { ...database, tables: [
    { ...accountTable, columns: ['status', 'id', 'name', 'type', 'currency'],
      rows: accountTable.rows.map(row => [row[4], ...row.slice(0, 4)]) },
    database.tables[1],
  ] };
  const report = projectStorageReport(reordered, []);
  assert.equal(report.accounts, report.active + report.archived);
  assert.equal(report.active, 1);
  assert.equal(report.archived, 1);
  assert.throws(() => projectStorageReport({ ...database, accountCount: 3 }, []), /Database metrics unavailable/);
  const malformed = { ...database, tables: [
    { ...accountTable, rows: [[...accountTable.rows[0].slice(0, 4), cell('unknown')], accountTable.rows[1]] },
    database.tables[1],
  ] };
  assert.throws(() => projectStorageReport(malformed, []), /Account inventory unavailable/);
  const model = storageInformationModel({ ...report, active: 2 });
  assert.deepEqual([model.accounts, model.active, model.archived], ['-', '-', '-']);
});

test('incomplete local backups consume bytes but are not counted as saved', () => {
  const incomplete = projectStorageReport(database, [{ bytes: 512, status: 'incomplete' }]);
  assert.equal(incomplete.backupBytes, 512);
  assert.equal(incomplete.backups, 0);
  const unknown = projectStorageReport(database, [{ bytes: 512, status: 'unknown' }]);
  assert.equal(unknown.backupBytes, 512);
  assert.equal(unknown.backups, null);
  assert.equal(storageInformationModel(unknown).backups, '-');
});

test('cloud is hidden without verified connection and inventory; cloud bytes never enter the local total', () => {
  const report = projectStorageReport(database, []);
  assert.equal(storageInformationModel(report).cloud, null);
  const cloud = { provider: 'google-drive', connectionVerified: true, inventoryVerified: true, savedBackups: 2, bytes: 8192 } as const;
  const model = storageInformationModel({ ...report, cloud });
  assert.deepEqual(model.cloud, { location: 'Google Drive', backups: '2', bytes: '8 KiB' });
  assert.equal(model.measuredTotal, '2 KiB');
  assert.deepEqual(storageInformationModel({ ...report, cloud: { ...cloud, provider: 'icloud', savedBackups: 0, bytes: 0 } }).cloud,
    { location: 'iCloud', backups: '0', bytes: '0 B' });
  for (const unverified of [
    { ...cloud, connectionVerified: false }, { ...cloud, inventoryVerified: false },
    { ...cloud, provider: 'unknown' }, { ...cloud, bytes: -1 }, { ...cloud, savedBackups: NaN },
  ]) assert.equal(storageInformationModel({ ...report, cloud: unverified } as unknown as StorageReport).cloud, null);
  assert.equal(storageInformationModel({ ...report, backupBytes: null, cloud }).measuredTotal, '-');
});
