import { humanBytes } from '../../shared/format/bytes';
import type { StorageReport } from '../../data/maintenance/storage-report';

export function storageInformationModel(report: StorageReport | null | undefined) {
  const measuredBytes = report && report.backupBytes !== null
    ? report.databaseBytes + report.backupBytes : null;
  return {
    measuredTotal: humanBytes(measuredBytes),
    databaseSize: humanBytes(report?.databaseBytes),
    localBytes: humanBytes(report?.backupBytes),
    schemaVersion: report ? String(report.schemaVersion) : 'Unavailable',
    accounts: report ? String(report.accounts) : 'Unavailable',
    archived: report ? String(report.archived) : 'Unavailable',
    transactions: report ? String(report.transactions) : 'Unavailable',
    backups: report?.backups != null ? String(report.backups) : 'Unavailable',
  };
}
