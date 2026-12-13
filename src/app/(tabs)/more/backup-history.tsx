import { BackupHistoryScreen } from '../../../features/settings/backup-history-screen';
import { useDataBackup } from '../../../features/settings/use-data-backup';
export default function Route() { return <BackupHistoryScreen {...useDataBackup()} />; }
