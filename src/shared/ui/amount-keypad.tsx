import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { CalculatorKey } from '../../domain/money/calculator';
import { useAppTheme } from '../theme/theme-provider';
import { amountKeypadTokens, buttonTokens, typographyTokens } from '../theme/tokens';
import { resolveButtonAppearance } from './button-appearance';
import { MaterialSymbol } from './material-symbol';
import { SurfaceBackground } from './surface-background';

const rows: readonly (readonly CalculatorKey[])[] = [
  ['+', '-', '×', '÷'],
  ['7', '8', '9', '='],
  ['4', '5', '6', '.'],
  ['1', '2', '3', '⌫'],
  ['00', '0', '000', 'OK'],
];
const labels: Partial<Record<CalculatorKey, string>> = {
  '+': 'Add', '-': 'Subtract or negative sign', '×': 'Multiply', '÷': 'Divide',
  '=': 'Calculate result', '.': 'Decimal point', '⌫': 'Backspace', 'OK': 'Apply amount',
  '00': 'Double zero', '000': 'Triple zero',
};

/** No input/display, modal, native extension or financial admission here.
 * The editor's one native Amount Field displays the current expression. */
export function AmountKeypad({ label, error, onKey, onClose }: {
  label: string; error: string | null; onKey: (key: CalculatorKey) => void; onClose: () => void;
}) {
  const { colors, isDark, resolvedSurfaceStyle, fontStyle, financialFontStyle } = useAppTheme();
  const { height } = useWindowDimensions();
  const action = resolveButtonAppearance(colors, isDark, 'filled', 'accent');
  const keyColor = resolvedSurfaceStyle === 'glass' ? colors.surfaceGlassCard : colors.surface;
  return <View style={[styles.dock, { maxHeight: height * amountKeypadTokens.maxViewportFraction }]}>
    <SurfaceBackground variant="sheet" borderEdge="top" />
    <View style={styles.header}>
      <Text style={[styles.label, typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }]}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Cancel amount entry" onPress={onClose}
        style={({ pressed }) => [styles.close, pressed && styles.muted]}>
        <MaterialSymbol name="close" size={amountKeypadTokens.iconSize} color={colors.textPrimary} />
      </Pressable>
    </View>
    {error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
      style={[styles.error, typographyTokens.caption, fontStyle('400'), { color: colors.destructive }]}>{error}</Text>}
    <ScrollView style={styles.keysViewport} contentContainerStyle={styles.keys}
      keyboardShouldPersistTaps="always" nestedScrollEnabled bounces={false} showsVerticalScrollIndicator={false}>
      {rows.map((row, index) => <View key={index} style={styles.row}>
        {row.map(key => <Pressable key={key} accessibilityRole="button" accessibilityLabel={labels[key] ?? key}
          accessibilityHint={key === '⌫' ? 'Long press to clear' : undefined}
          onPress={() => onKey(key)} onLongPress={key === '⌫' ? () => onKey('Clear') : undefined}
          style={({ pressed }) => [styles.key, { backgroundColor: key === 'OK' ? action.backgroundColor : keyColor }, pressed && styles.muted]}>
          <Text style={[typographyTokens.compactBalance, financialFontStyle('600'),
            { color: key === 'OK' ? action.foreground : colors.textPrimary }]}>{key === '-' ? '−' : key}</Text>
        </Pressable>)}
      </View>)}
    </ScrollView>
  </View>;
}
const styles = StyleSheet.create({
  dock: { flexShrink: 0, overflow: 'hidden' },
  header: { minHeight: amountKeypadTokens.headerHeight, paddingHorizontal: amountKeypadTokens.headerPadding,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: amountKeypadTokens.gap },
  label: { flex: 1, minWidth: 0 },
  close: { minWidth: amountKeypadTokens.headerHeight, minHeight: amountKeypadTokens.headerHeight, alignItems: 'center', justifyContent: 'center' },
  error: { paddingHorizontal: amountKeypadTokens.headerPadding, paddingBottom: amountKeypadTokens.gap },
  keysViewport: { flexGrow: 0, flexShrink: 1 },
  keys: { padding: amountKeypadTokens.padding, gap: amountKeypadTokens.gap },
  row: { flexDirection: 'row', gap: amountKeypadTokens.gap },
  key: { flex: 1, minWidth: 0, minHeight: amountKeypadTokens.keyHeight, borderRadius: amountKeypadTokens.keyRadius,
    alignItems: 'center', justifyContent: 'center' },
  muted: { opacity: buttonTokens.mutedOpacity },
});
