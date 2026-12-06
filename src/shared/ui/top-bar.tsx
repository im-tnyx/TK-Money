import { I18nManager, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useAppTheme } from '../theme/theme-provider';
import { topBar, typographyTokens } from '../theme/tokens';
import { SurfaceBackground } from './surface-background';

export type TopBarAction = {
  label: string;
  icon?: 'add' | 'delete' | 'save';
  accessibilityLabel?: string;
  disabled?: boolean;
  onPress: () => void;
};

type TopBarProps = {
  title: string;
  onBack?: () => void;
  backIcon?: 'back' | 'close';
  backAccessibilityLabel?: string;
  rightAction?: TopBarAction;
};

export function TopBar({ title, onBack, backIcon = 'back', backAccessibilityLabel = 'Go back', rightAction }: TopBarProps) {
  const { colors, fontStyle } = useAppTheme();
  const { tap } = useHapticFeedback();
  const isIconAction = rightAction?.icon === 'add' || rightAction?.icon === 'delete' || rightAction?.icon === 'save';
  const hasTextAction = rightAction !== undefined && !isIconAction;
  // Keep the preview Save affordance readable even when financial saving is unavailable.
  const disabledSave = rightAction?.icon === 'save' && rightAction.disabled === true;

  return (
    <SafeAreaView edges={['top', 'left', 'right']}>
      <SurfaceBackground variant="bar" borderEdge="bottom" />
      <View style={styles.bar}>
        <View style={[styles.side, hasTextAction && styles.sideWithAction]}>
          {onBack && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={backAccessibilityLabel}
              onPress={() => { tap(); onBack(); }}
              style={({ pressed }) => [styles.backButton, hasTextAction && styles.backButtonWithAction, pressed && styles.pressed]}
            >
              <View
                style={[
                  styles.iconCircle,
                  { borderColor: colors.backButtonBorder },
                ]}
              >
                <SurfaceBackground />
                <Svg accessible={false} width={topBar.backIconSize} height={topBar.backIconSize} viewBox="0 0 20 20">
                  <Path
                    d={backIcon === 'close' ? 'M4 4 L16 16 M16 4 L4 16' : I18nManager.isRTL ? 'M6.5 1 L15.5 10 L6.5 19' : 'M13.5 1 L4.5 10 L13.5 19'}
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
        <View style={[styles.side, hasTextAction && styles.sideWithAction]}>
          {rightAction && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={rightAction.accessibilityLabel ?? rightAction.label}
              accessibilityState={{ disabled: rightAction.disabled ?? false }}
              accessibilityHint={disabledSave ? 'Saving is not available yet' : undefined}
              disabled={rightAction.disabled}
              onPress={() => { if (rightAction.disabled) return; tap(); rightAction.onPress(); }}
              style={({ pressed }) => [isIconAction ? styles.backButton : styles.rightButton, (pressed || (rightAction.disabled && !disabledSave)) && styles.pressed]}
            >
              {isIconAction ? (
                <View style={[styles.iconCircle, { borderColor: colors.backButtonBorder }]}>
                  <SurfaceBackground />
                  <Svg accessible={false} width={topBar.backIconSize} height={topBar.backIconSize} viewBox="0 0 20 20">
                    <Path
                      d={rightAction.icon === 'delete'
                        ? 'M3 5 H17 M8 5 V2 H12 V5 M5 5 L6 18 H14 L15 5 M8.5 8 V15 M11.5 8 V15'
                        : rightAction.icon === 'save' ? 'M3 10 L8 15 L17 5' : 'M10 2 L10 18 M2 10 L18 10'}
                      fill="none" stroke={rightAction.icon === 'delete' ? colors.destructive : disabledSave ? colors.textSecondary : colors.textPrimary} strokeWidth={2} strokeLinecap="square" />
                  </Svg>
                </View>
              ) : (
                <View style={[styles.textPill, { borderColor: colors.backButtonBorder }]}>
                  <SurfaceBackground />
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}
                    style={[typographyTokens.button, fontStyle('600'), styles.actionLabel, { color: colors.accent }]}>{rightAction.label}</Text>
                </View>
              )}
            </Pressable>
          )}
        </View>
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
  sideWithAction: { width: topBar.textActionSideWidth },
  backButtonWithAction: { width: topBar.backButtonSize + topBar.sidePadding * 2, flex: 0, height: '100%' },
  rightButton: { flex: 1, justifyContent: 'center', alignItems: 'flex-end', paddingEnd: topBar.sidePadding },
  textPill: {
    width: '100%',
    height: topBar.backButtonSize,
    borderRadius: topBar.backButtonSize / 2,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  actionLabel: { maxWidth: '100%', textAlign: 'center' },
  iconCircle: {
    width: topBar.backButtonSize,
    height: topBar.backButtonSize,
    borderRadius: topBar.backButtonSize / 2,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.65 },
});
