import { AppSettingsScreen } from '../../../features/settings/app-settings-screen';
import { AppearanceSheet } from '../../../features/settings/appearance-sheet';
import { useAppSettings } from '../../../features/settings/use-app-settings';

export default function AppSettingsRoute() {
  const { screenProps, sheetProps } = useAppSettings();
  return <AppSettingsScreen {...screenProps} overlay={<AppearanceSheet {...sheetProps} />} />;
}
