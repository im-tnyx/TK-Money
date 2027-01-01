import { ManageBackupScreen } from '../../../features/settings/automatic-backup-screen';
import { useDataBackup } from '../../../features/settings/use-data-backup';
export default function Route() { return <ManageBackupScreen {...useDataBackup('manage')} />; }
