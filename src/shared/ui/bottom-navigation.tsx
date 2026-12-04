import { Tabs, type JSTabsProps, type TabsScreenOptions } from 'expo-router/js-tabs';
import { Image, Pressable, StyleSheet, Text, type ImageSourcePropType } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import { useAppTheme } from '../theme/theme-provider';
import { bottomNavigation } from '../theme/tokens';
import { SurfaceBackground } from './surface-background';

type BottomNavigationProps = Pick<JSTabsProps, 'children'> & {
  screenOptions: TabsScreenOptions;
};

type TabIcons = { idle: ImageSourcePropType; selected: ImageSourcePropType };

const tabIcons: Partial<Record<string, TabIcons>> = {
  transactions: {
    idle: require('../assets/material-symbols/book_2-200.png'),
    selected: require('../assets/material-symbols/book_2-300.png'),
  },
  stats: {
    idle: require('../assets/material-symbols/finance-200.png'),
    selected: require('../assets/material-symbols/finance-300.png'),
  },
  account: {
    idle: require('../assets/material-symbols/account_balance_wallet-200.png'),
    selected: require('../assets/material-symbols/account_balance_wallet-300.png'),
  },
  more: {
    idle: require('../assets/material-symbols/more_horiz-200.png'),
    selected: require('../assets/material-symbols/more_horiz-300.png'),
  },
};

export function BottomNavigation({ children, screenOptions }: BottomNavigationProps) {
  const { colors, resolvedSurfaceStyle } = useAppTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const { tap } = useHapticFeedback();

  return (
    <Tabs
      screenListeners={{ tabPress: tap }}
      screenOptions={({ route }) => {
        const icons = tabIcons[route.name];
        return {
          ...screenOptions,
          animation: reduceMotion ? 'none' : 'fade',
          sceneStyle: { backgroundColor: colors.canvas },
          tabBarPosition: 'bottom',
          tabBarStyle: {
            height: bottomNavigation.height + insets.bottom,
            borderTopWidth: 0,
            ...(resolvedSurfaceStyle === 'glass' && {
              position: 'absolute' as const,
              // Placeholder tabs have no scene content beneath the translucent bar.
              backgroundColor: route.name === 'more' ? 'transparent' : colors.canvas,
            }),
          },
          tabBarBackground: () => <SurfaceBackground variant="bar" borderEdge="top" />,
          tabBarActiveBackgroundColor: 'transparent',
          tabBarButton: ({ android_ripple: _ripple, href: _href, ref: _ref, ...props }) => (
            <Pressable {...props} android_ripple={{ color: 'transparent' }} />
          ),
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.textSecondary,
          tabBarLabelPosition: 'below-icon',
          tabBarLabel: ({ focused, color, children: label }) => (
            <Text
              numberOfLines={1}
              maxFontSizeMultiplier={1.1}
              style={[styles.label, { color, fontWeight: focused ? '300' : '200' }]}
            >
              {label}
            </Text>
          ),
          tabBarIcon: ({ focused, color }) => icons ? (
            <Image
              accessible={false}
              source={focused ? icons.selected : icons.idle}
              style={[styles.icon, { tintColor: color }]}
            />
          ) : null,
          tabBarIconStyle: styles.icon,
        };
      }}
    >
      {children}
    </Tabs>
  );
}

const styles = StyleSheet.create({
  icon: { width: bottomNavigation.iconSize, height: bottomNavigation.iconSize },
  label: { fontSize: 11, lineHeight: 14, includeFontPadding: false },
});
