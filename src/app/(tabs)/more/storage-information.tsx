import { StorageInformationScreen } from '../../../features/settings/storage-information-screen';
import { useStorageInformation } from '../../../features/settings/use-storage-information';
export default function Route() { return <StorageInformationScreen {...useStorageInformation()} />; }
