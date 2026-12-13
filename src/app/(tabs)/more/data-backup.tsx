import { DataBackupScreen } from '../../../features/settings/data-backup-screen';
import { useDataBackup } from '../../../features/settings/use-data-backup';
export default function DataBackupRoute() { return <DataBackupScreen {...useDataBackup('menu')} />; }
