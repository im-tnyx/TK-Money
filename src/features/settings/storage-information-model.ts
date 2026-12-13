import { humanBytes } from '../../shared/format/bytes';
import type { StorageReport } from '../../data/maintenance/storage-report';

const missingValue = '-';
const measured = (value: number | null | undefined): value is number =>
  value != null && Number.isSafeInteger(value) && value >= 0;
const displayBytes = (value: number | null | undefined) => measured(value) ? humanBytes(value) : missingValue;
const displayCount = (value: number | null | undefined) => measured(value) ? String(value) : missingValue;

function measuredLocalBytes(report: StorageReport | null | undefined): number | null {
  if (!report || !measured(report.databaseBytes) || !measured(report.backupBytes)) return null;
  const total = report.databaseBytes + report.backupBytes;
  return measured(total) ? total : null;
}

export function storageInformationModel(report: StorageReport | null | undefined) {
  const countsMeasured = report != null && measured(report.accounts) && measured(report.active) && measured(report.archived)
    && report.active + report.archived === report.accounts;
  const cloud = report?.cloud;
  const verifiedCloud = cloud?.connectionVerified === true && cloud.inventoryVerified === true
    && (cloud.provider === 'icloud' || cloud.provider === 'google-drive')
    && measured(cloud.savedBackups) && measured(cloud.bytes);
  return {
    measuredTotal: displayBytes(measuredLocalBytes(report)),
    databaseSize: displayBytes(report?.databaseBytes),
    localBytes: displayBytes(report?.backupBytes),
    accounts: displayCount(countsMeasured ? report.accounts : null),
    active: displayCount(countsMeasured ? report.active : null),
    archived: displayCount(countsMeasured ? report.archived : null),
    transactions: displayCount(report?.transactions),
    backups: displayCount(report?.backups),
    cloud: verifiedCloud ? {
      location: cloud.provider === 'icloud' ? 'iCloud' : 'Google Drive',
      backups: displayCount(cloud.savedBackups),
      bytes: displayBytes(cloud.bytes),
    } : null,
  };
}

export function storageStatusLabel(report: StorageReport | null | undefined, busy: boolean): string {
  if (busy) return 'Reading storage information…';
  if (report == null || !measured(report.databaseBytes)) return 'Storage not measured. Refresh to retry.';
  if (!measured(report.backupBytes)) return 'Local backup storage not measured. Refresh to retry.';
  if (measuredLocalBytes(report) === null) return 'Storage not measured. Refresh to retry.';
  return 'Measured local storage';
}
