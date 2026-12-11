import { Pressable, ScrollView, StyleSheet, Text, View, useColorScheme, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { CalculatorKey } from '../../domain/money/calculator';
import { useAppTheme } from '../theme/theme-provider';
import { amountKeypadTokens, buttonTokens, resolveThemeColors, typographyTokens } from '../theme/tokens';
import { resolveButtonAppearance } from './button-appearance';
import { MaterialSymbol } from './material-symbol';

const rows: readonly (readonly CalculatorKey[])[] = [
  ['+', '-', '×', '÷'],
  ['7', '8', '9', '%'],
  ['4', '5', '6', '.'],
  ['1', '2', '3', '⌫'],
  ['00', '0', '=', 'OK'],
];
const labels: Partial<Record<CalculatorKey, string>> = {
  '+': 'Add', '-': 'Subtract or negative sign', '×': 'Multiply', '÷': 'Divide',
  '=': 'Calculate result', '%': 'Percentage', '.': 'Decimal point', '⌫': 'Backspace', 'OK': 'Apply amount',
  '00': 'Double zero', '000': 'Triple zero',
};
const operators = new Set<CalculatorKey>(['+', '-', '×', '÷', '%', '=', '.', '⌫']);

/** Headerless dock, independent of app canvas/font preferences. There is still
 * only one visible amount field. Ordinary input geometry is untouched. */
export function AmountKeypad({ error, onKey, onDismiss }: {
  error: string | null; onKey: (key: CalculatorKey) => void; onDismiss: () => void;
}) {
  const { accentColor, isDark } = useAppTheme();
  const scheme = useColorScheme() ?? (isDark ? 'dark' : 'light');
  const appearance = amountKeypadTokens.appearance[scheme];
  const action = resolveButtonAppearance(resolveThemeColors(scheme, accentColor), scheme === 'dark', 'filled', 'accent');
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  return <View onAccessibilityEscape={onDismiss} style={[styles.dock, {
    backgroundColor: appearance.dock, borderColor: appearance.border,
    maxHeight: height * amountKeypadTokens.maxViewportFraction, paddingBottom: insets.bottom,
  }]}>
    {error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
      style={[styles.error, typographyTokens.caption, { color: appearance.error }]}>{error}</Text>}
    <ScrollView style={styles.keysViewport} contentContainerStyle={styles.keys}
      keyboardShouldPersistTaps="always" nestedScrollEnabled bounces={false} showsVerticalScrollIndicator={false}>
      {rows.map((row, index) => <View key={index} style={styles.row}>
        {row.map(key => <Pressable key={key} accessibilityRole="button" accessibilityLabel={labels[key] ?? key}
          accessibilityHint={key === '⌫' ? 'Long press to clear' : key === '00' ? 'Long press for triple zero' : undefined}
          accessibilityActions={key === '00' ? [{ name: 'tripleZero', label: 'Triple zero' }] : undefined}
          onAccessibilityAction={key === '00' ? event => { if (event.nativeEvent.actionName === 'tripleZero') onKey('000'); } : undefined}
          onPress={() => onKey(key)}
          onLongPress={key === '⌫' ? () => onKey('Clear') : key === '00' ? () => onKey('000') : undefined}
          style={({ pressed }) => [styles.key, { backgroundColor: key === 'OK' ? action.backgroundColor : operators.has(key) ? appearance.operator : appearance.key }, pressed && styles.muted]}>
          {key === '⌫' ? <MaterialSymbol name="backspace" size={amountKeypadTokens.iconSize} color={appearance.foreground} />
            : <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={buttonTokens.toolbar.minimumFontScale}
              style={[styles.keyLabel, { color: key === 'OK' ? action.foreground : appearance.foreground }]}>{key === '-' ? '−' : key}</Text>}
        </Pressable>)}
      </View>)}
    </ScrollView>
  </View>;
}

const styles = StyleSheet.create({
  dock: { flexShrink: 0, overflow: 'hidden', borderTopLeftRadius: amountKeypadTokens.dockRadius,
    borderTopRightRadius: amountKeypadTokens.dockRadius, borderTopWidth: StyleSheet.hairlineWidth },
  error: { paddingHorizontal: amountKeypadTokens.horizontalPadding, paddingTop: amountKeypadTokens.bottomPadding },
  keysViewport: { flexGrow: 0, flexShrink: 1 },
  keys: { paddingHorizontal: amountKeypadTokens.horizontalPadding, paddingTop: amountKeypadTokens.topPadding,
    paddingBottom: amountKeypadTokens.bottomPadding, gap: amountKeypadTokens.gap },
  row: { flexDirection: 'row', gap: amountKeypadTokens.gap },
  key: { flex: 1, minWidth: 0, minHeight: amountKeypadTokens.keyHeight, borderRadius: amountKeypadTokens.keyRadius,
    alignItems: 'center', justifyContent: 'center' },
  keyLabel: { ...amountKeypadTokens.keyLabel, includeFontPadding: false, textAlign: 'center', fontVariant: ['tabular-nums'] },
  muted: { opacity: buttonTokens.mutedOpacity },
});
