import { I18nManager, Platform, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { useHapticFeedback } from '../../platform/haptic-feedback';
import { useAppTheme } from '../theme/theme-provider';
import { topBar, typographyTokens } from '../theme/tokens';
import { Button, type ButtonIcon } from './button';
import { MaterialSymbol } from './material-symbol';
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

type TopBarIcon = 'back' | 'close' | NonNullable<TopBarAction['icon']>;

function toolbarIcon(icon: TopBarIcon): ButtonIcon {
  if (icon === 'save') return ({ color, size }) => <MaterialSymbol name="save" size={size} color={color} />;
  if (icon === 'delete') return ({ color, size }) => <MaterialSymbol name="delete" size={size} color={color} />;
  return ({ color, size }) => <Svg accessible={false} width={size} height={size} viewBox="0 0 20 20">
    <Path
      d={icon === 'close' ? 'M4 4 L16 16 M16 4 L4 16'
        : icon === 'back' ? I18nManager.isRTL ? 'M6.5 1 L15.5 10 L6.5 19' : 'M13.5 1 L4.5 10 L13.5 19'
        : 'M10 2 L10 18 M2 10 L18 10'}
      fill="none" stroke={color} strokeWidth={2} strokeLinecap="square"
      strokeLinejoin={icon === 'back' || icon === 'close' ? 'miter' : undefined} />
  </Svg>;
}

export function TopBar({ title, onBack, backIcon = 'back', backAccessibilityLabel = 'Go back', rightAction }: TopBarProps) {
  const { colors, fontStyle } = useAppTheme();
  const { tap } = useHapticFeedback();
  const isIconAction = rightAction?.icon === 'add' || rightAction?.icon === 'delete' || rightAction?.icon === 'save';
  const hasTextAction = rightAction !== undefined && !isIconAction;
  const disabledSave = rightAction?.icon === 'save' && rightAction.disabled === true;

  return (
    <SafeAreaView edges={['top', 'left', 'right']}>
      <SurfaceBackground variant="bar" borderEdge="bottom" />
      <View style={styles.bar}>
        <View style={[styles.side, hasTextAction && styles.sideWithAction]}>
          {onBack && (
            <View style={styles.leadingAction}>
              <Button presentation="toolbar" variant="outline" tone="neutral" iconOnly
                icon={toolbarIcon(backIcon)} accessibilityLabel={backAccessibilityLabel}
                onPress={() => { tap(); onBack(); }} />
            </View>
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
          {rightAction && (rightAction.icon ? (
            <Button presentation="toolbar" variant="outline" iconOnly
              tone={rightAction.icon === 'delete' ? 'destructive' : 'neutral'}
              icon={toolbarIcon(rightAction.icon)} accessibilityLabel={rightAction.accessibilityLabel ?? rightAction.label}
              disabled={rightAction.disabled}
              keepDisabledVisible={disabledSave}
              accessibilityHint={disabledSave ? 'Saving is not available yet' : undefined}
              onPress={() => { if (rightAction.disabled) return; tap(); rightAction.onPress(); }} />
          ) : (
            <Button presentation="toolbar" variant="outline" tone="accent"
              label={rightAction.label} accessibilityLabel={rightAction.accessibilityLabel ?? rightAction.label}
              disabled={rightAction.disabled}
              onPress={() => { if (rightAction.disabled) return; tap(); rightAction.onPress(); }} />
          ))}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  bar: { height: topBar.height, flexDirection: 'row', alignItems: 'center' },
  side: { width: topBar.backButtonSize + topBar.sidePadding * 2, alignSelf: 'stretch' },
  sideWithAction: { width: topBar.textActionSideWidth },
  leadingAction: { width: topBar.backButtonSize + topBar.sidePadding * 2, height: '100%' },
  title: {
    flex: 1,
    textAlign: 'center',
    ...typographyTokens.screenTitle(Platform.OS === 'ios' ? 'ios' : 'android'),
  },
});
