import { View } from 'react-native';
import { TopBar } from '../../shared/ui/top-bar';
import { accountAddAction } from './account-entry-navigation';

export function AccountScreen({ onAdd }: { onAdd: () => void }) {
  return <View style={{ flex: 1 }}>
    <TopBar title="Account" rightAction={accountAddAction(onAdd)} />
  </View>;
}
