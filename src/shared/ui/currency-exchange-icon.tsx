import { StyleSheet, Text, View } from 'react-native';
import { currencyInfo, type CurrencyCode } from '../currency/currency-catalog';
import { useAppTheme } from '../theme/theme-provider';
import { typographyTokens } from '../theme/tokens';
import { MaterialGlyph } from './material-glyph';

// Adapted from Google Material Symbols Outlined currency_exchange (weight 300,
// opsz 24, FILL 0, GRAD 0). Original outer arrow contours are retained; the
// central dollar subpath is omitted and replaced by the selected catalog symbol.
// See ../assets/material-symbols/README.md for source revision and Apache-2.0 license.
const exchangeArrows = 'M480-60q-117 0-212.35-57.93-95.34-57.92-149.57-155.23v119.31h-60v-220h220v60H164.46q43.38 87.39 128.23 140.62Q377.54-120 480-120q73.46 0 137.81-27.15 64.34-27.16 112.65-74.12 48.31-46.96 77.58-110.92 29.27-63.96 31.58-137.81h59.99q-1.92 85.23-35.65 159.85-33.73 74.61-90.46 130.38Q716.77-124 641.19-92 565.61-60 480-60ZM60.39-490q2.69-87.15 36.8-161.96 34.12-74.81 91.23-130.19 57.12-55.39 132.12-86.62Q395.54-900 480-900q115.85 0 212.35 58.12 96.5 58.11 149.57 156.58v-120.85h60v220h-220v-60h113.62Q753.31-732 668.27-786 583.23-840 480-840q-71.92 0-136.08 26.77-64.15 26.77-112.84 73.34-48.69 46.58-78.54 110.54-29.85 63.96-32.16 139.35H60.39Z';

/** Decorative 20dp form glyph; its currency identity follows the controlled code. */
export function CurrencyExchangeIcon({ code, color, size }: { code: CurrencyCode; color: string; size: number }) {
  const { financialFontStyle } = useAppTheme();
  return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={{ width: size, height: size }}>
    <MaterialGlyph size={size} color={color} viewBox="0 -960 960 960" d={exchangeArrows} />
    <View style={styles.center}>
      <Text allowFontScaling={false} numberOfLines={1}
        style={[typographyTokens.currencyExchangeSymbol, financialFontStyle('500'), styles.symbol, { color }]}>{currencyInfo(code).symbol}</Text>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  symbol: { includeFontPadding: false, textAlign: 'center' },
});
