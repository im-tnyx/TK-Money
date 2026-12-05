import { I18nManager, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useAppTheme } from '../theme/theme-provider';
import { topBar, typographyTokens } from '../theme/tokens';
import { SurfaceBackground } from './surface-background';

type TopBarProps = {
  title: string;
  onBack?: () => void;
};

export function TopBar({ title, onBack }: TopBarProps) {
  const { colors, fontStyle } = useAppTheme();
  const { tap } = useHapticFeedback();

  return (
    <SafeAreaView edges={['top', 'left', 'right']}>
      <SurfaceBackground variant="bar" borderEdge="bottom" />
      <View style={styles.bar}>
        <View style={styles.side}>
          {onBack && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Go back"
              onPress={() => { tap(); onBack(); }}
              style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
            >
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: colors.backButtonSurface, borderColor: colors.backButtonBorder },
                ]}
              >
                <Svg accessible={false} width={topBar.backIconSize} height={topBar.backIconSize} viewBox="0 0 12 12">
                  <Path
                    d={I18nManager.isRTL ? 'M3.5 1 L8.5 6 L3.5 11' : 'M8.5 1 L3.5 6 L8.5 11'}
                    fill="none"
                    stroke={colors.textPrimary}
                    strokeWidth={2}
                    strokeLinecap="square"
                    strokeLinejoin="miter"
                  />
                </Svg>
              </View>
            </Pressable>
          )}
        </View>
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          style={[styles.title, fontStyle(Platform.OS === 'ios' ? '600' : '500'), { color: colors.textPrimary }]}
        >
          {title}
        </Text>
        <View style={styles.side} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bar: { height: topBar.height, flexDirection: 'row', alignItems: 'center' },
  side: { width: topBar.backButtonSize + topBar.sidePadding * 2, alignSelf: 'stretch' },
  title: {
    flex: 1,
    textAlign: 'center',
    ...typographyTokens.screenTitle(Platform.OS === 'ios' ? 'ios' : 'android'),
  },
  backButton: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  iconCircle: {
    width: topBar.backButtonSize,
    height: topBar.backButtonSize,
    borderRadius: topBar.backButtonSize / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.65 },
});
