import { useCallback, useRef } from 'react';
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { Text } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { typographyTokens } from '../../shared/theme/tokens';
import { ScreenScaffold } from '../../shared/ui/screen-scaffold';
import { SettingsScaffold } from '../settings/settings-scaffold';
import { createSettingsNavigationGate } from '../settings/settings-navigation';

type EntryKind = 'add' | 'detail' | 'manage';
const title = { add: 'Add Account', detail: 'Account', manage: 'Manage Accounts' } as const;

/** Missing, stale, unsupported or replayed native entry. No old controller,
 * sample account, editor, data access or native owner is mounted here. */
export function AccountEntryUnavailable({ kind }: { kind: EntryKind }) {
  const navigation = useNavigation(), router = useRouter();
  const gate = useRef(createSettingsNavigationGate());
  const { colors, fontStyle } = useAppTheme();
  useFocusEffect(useCallback(() => { gate.current.reset(); }, []));
  function onBack() {
    if (!navigation.isFocused()) return;
    gate.current.open(() => {
      if (router.canGoBack()) router.back();
      else if (kind === 'manage') router.replace('/(tabs)/more');
      else router.replace('/(tabs)/account');
    }, () => {});
  }
  const message = <Text accessibilityLiveRegion="polite"
    style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }]}>
    Account entry is unavailable. Return to Account, initialize or resolve storage if needed, and select again.
  </Text>;
  if (kind === 'manage') return <SettingsScaffold title={title[kind]} onBack={onBack}>{message}</SettingsScaffold>;
  return <ScreenScaffold profile="detail" toolbar={{ title: title[kind], onBack,
    ...(kind === 'add' ? { backIcon: 'close' as const, backAccessibilityLabel: 'Close Add Account' } : {}) }}>{message}</ScreenScaffold>;
}
