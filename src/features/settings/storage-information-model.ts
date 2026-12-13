import { humanBytes } from '../../shared/format/bytes';
import type { StorageReport } from '../../data/maintenance/storage-report';

const missingValue = '-';
const displayBytes = (value: number | null | undefined) =>
  value != null && Number.isSafeInteger(value) && value >= 0 ? humanBytes(value) : missingValue;

export function storageInformationModel(report: StorageReport | null | undefined) {
  const measuredBytes = report && report.backupBytes !== null
    ? report.databaseBytes + report.backupBytes : null;
  return {
    measuredTotal: displayBytes(measuredBytes),
    databaseSize: displayBytes(report?.databaseBytes),
    localBytes: displayBytes(report?.backupBytes),
    schemaVersion: report ? String(report.schemaVersion) : missingValue,
    accounts: report ? String(report.accounts) : missingValue,
    archived: report ? String(report.archived) : missingValue,
    transactions: report ? String(report.transactions) : missingValue,
    backups: report?.backups != null ? String(report.backups) : missingValue,
  };
}

export function storageStatusLabel(report: StorageReport | null | undefined, busy: boolean): string {
  if (busy) return 'Reading storage information…';
  if (report == null) return 'Storage not measured. Refresh to retry.';
  if (report.backupBytes === null) return 'Local backup storage not measured. Refresh to retry.';
  return 'Measured local storage';
}
