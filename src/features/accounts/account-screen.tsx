import { ScreenScaffold } from '../../shared/ui/screen-scaffold';
import { accountAddAction } from './account-entry-navigation';

export function AccountScreen({ onAdd }: { onAdd: () => void }) {
  return <ScreenScaffold profile="tab" toolbar={{ title: 'Account', rightAction: accountAddAction(onAdd) }} />;
}
