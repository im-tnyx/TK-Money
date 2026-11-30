import { Tabs, type JSTabsProps } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useReduceMotion } from '../../platform/use-reduce-motion';
import { useAppTheme } from '../theme/theme-provider';
import { bottomNavigation } from '../theme/tokens';

export function BottomNavigation({ children }: Pick<JSTabsProps, 'children'>) {
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();

  return (
    <Tabs
      screenOptions={{
        animation: reduceMotion ? 'none' : 'fade',
        headerShown: false,
        sceneStyle: { backgroundColor: colors.canvas },
        tabBarPosition: 'bottom',
        tabBarStyle: {
          height: bottomNavigation.height + insets.bottom,
          backgroundColor: colors.surface,
          borderTopWidth: 0,
        },
        tabBarActiveBackgroundColor: colors.textPrimary,
        tabBarActiveTintColor: colors.canvas,
        tabBarInactiveTintColor: colors.textPrimary,
        tabBarLabelPosition: 'beside-icon',
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600', marginStart: 0, marginEnd: 0 },
        // Suppress the navigator's fallback icon for the text-only tabs.
        tabBarIcon: () => null,
        tabBarIconStyle: { display: 'none' },
      }}
    >
      {children}
    </Tabs>
  );
}
