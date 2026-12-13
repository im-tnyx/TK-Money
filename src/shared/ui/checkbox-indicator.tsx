import { StyleSheet, View } from 'react-native';
import { useAppTheme } from '../theme/theme-provider';
import { size } from '../theme/primitives';
import { iconTokens } from '../theme/tokens';
import { MaterialSymbol } from './material-symbol';

/** Decorative multi-selection indicator; parent owns checkbox role and checked state. */
export function CheckboxIndicator({ selected }: { selected: boolean }) {
  const { colors } = useAppTheme();
  return <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={[styles.box, { borderColor: selected ? colors.accent : colors.textSecondary }]}>
    {selected && <MaterialSymbol name="check" size={iconTokens.swatchCheck} color={colors.accent} />}
  </View>;
}
const styles = StyleSheet.create({
  box: { width: size.dp22, height: size.dp22, borderRadius: size.dp4, borderWidth: size.dp1, alignItems: 'center', justifyContent: 'center' },
});
