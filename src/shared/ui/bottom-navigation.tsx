import { Tabs, type JSTabsProps, type TabsScreenOptions } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import { useAppTheme } from '../theme/theme-provider';
import { bottomNavigation, typographyTokens } from '../theme/tokens';
import { MaterialTabIcon, type MaterialTabIconName } from './material-tab-icon';
import { MaterialSymbol } from './material-symbol';
import { SurfaceBackground } from './surface-background';

type BottomNavigationProps = Pick<JSTabsProps, 'children'> & {
  screenOptions: TabsScreenOptions;
};

const tabIcons: Partial<Record<string, MaterialTabIconName | 'database'>> = {
  transactions: 'book_2',
  stats: 'finance',
  account: 'database',
  more: 'more_horiz',
};

export function BottomNavigation({ children, screenOptions }: BottomNavigationProps) {
  const { colors, resolvedSurfaceStyle, fontStyle } = useAppTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const { tap } = useHapticFeedback();

  return (
    <Tabs
      screenListeners={{ tabPress: tap }}
      screenOptions={({ route }) => {
        const icon = tabIcons[route.name];
        return {
          ...screenOptions,
          animation: reduceMotion ? 'none' : 'fade',
          sceneStyle: { backgroundColor: colors.canvas },
          tabBarPosition: 'bottom',
          tabBarStyle: {
            height: bottomNavigation.height + insets.bottom,
            borderTopWidth: 0,
            // The shared material owns the only bar surface; suppress navigator shadows.
            elevation: 0,
            shadowOpacity: 0,
            // SurfaceBackground is the sole material layer; the scene supplies the canvas.
            backgroundColor: 'transparent',
            ...(resolvedSurfaceStyle === 'glass' && { position: 'absolute' as const }),
          },
          tabBarBackground: () => <SurfaceBackground variant="bar" borderEdge="top" />,
          tabBarActiveBackgroundColor: 'transparent',
          tabBarInactiveBackgroundColor: 'transparent',
          tabBarButton: ({ android_ripple: _ripple, href: _href, ref: _ref, ...props }) => (
            <Pressable {...props} android_ripple={{ color: 'transparent' }} />
          ),
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.textSecondary,
          tabBarLabelPosition: 'below-icon',
          tabBarItemStyle: styles.item,
          tabBarLabel: ({ focused, color, children: label }) => (
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit minimumFontScale={bottomNavigation.labelMinimumFontScale}
              maxFontSizeMultiplier={1.1}
              style={[styles.label, focused ? typographyTokens.navigationLabelActive : typographyTokens.navigationLabel, fontStyle(focused ? '300' : '200'), { color }]}
            >
              {label}
            </Text>
          ),
          tabBarIcon: ({ focused, color }) => icon === 'database' ? (
            <MaterialSymbol name="database" weight={400} size={bottomNavigation.iconSize} color={color} />
          ) : icon ? (
            <MaterialTabIcon name={icon} weight={focused ? 300 : 200} color={color} />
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
  item: { flex: 1, minWidth: 0 },
  label: { includeFontPadding: false, width: '100%', textAlign: 'center', flexShrink: 1 },
});
