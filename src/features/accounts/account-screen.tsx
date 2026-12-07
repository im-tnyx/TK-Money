import { View } from 'react-native';
import { TopBar } from '../../shared/ui/top-bar';

export function AccountScreen({ onAdd }: { onAdd: () => void }) {
  return <View style={{ flex: 1 }}>
    <TopBar title="Account" rightAction={{ label: '+', icon: 'add', accessibilityLabel: 'Add Account', largeAddIcon: true, onPress: onAdd }} />
  </View>;
}
