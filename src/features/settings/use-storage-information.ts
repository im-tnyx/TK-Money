import { useCallback, useSyncExternalStore } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { useV10AccountsSelection } from '../../platform/accounts/accounts-provider';
import { humanBytes } from '../../shared/format/bytes';
import type { ManagementState } from '../../data/maintenance/management-session';
const unavailable: ManagementState = { busy: false, error: null, preview: null, phase: '', maintenanceUnavailable: '' };
const idle = () => unavailable, noSubscribe = () => () => {};
export function useStorageInformation() {
  const selected = useV10AccountsSelection(), router = useRouter(), session = selected.status === 'selected' ? selected.management : null;
  const state = useSyncExternalStore(session?.subscribe ?? noSubscribe, session?.getSnapshot ?? idle, session?.getSnapshot ?? idle);
  useFocusEffect(useCallback(() => { if (session) void session.inspectStorage(); }, [session]));
  const report = state.storageReport;
  return { back: () => { if (!state.busy) router.back(); }, refresh: () => { if (session) void session.inspectStorage(); }, busy: state.busy, localBytes: humanBytes(report?.backupBytes),
    accounts: report ? String(report.accounts) : 'Unavailable', archived: report ? String(report.archived) : 'Unavailable', transactions: report ? String(report.transactions) : 'Unavailable',
    backups: report?.backups !== undefined && report.backups !== null ? String(report.backups) : 'Unavailable' };
}
