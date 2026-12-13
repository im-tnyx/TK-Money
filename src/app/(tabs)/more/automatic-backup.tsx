import { AutomaticBackupScreen } from '../../../features/settings/automatic-backup-screen';
import { useAutomaticBackup } from '../../../features/settings/use-automatic-backup';
export default function Route() { return <AutomaticBackupScreen {...useAutomaticBackup()} />; }
