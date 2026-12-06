import { I18nManager } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../theme/theme-provider';
import { disclosureTokens } from '../theme/tokens';

/** One RTL-aware direction contract for navigation and actual dropdown state. */
export function DisclosureIndicator({ expanded = false, compact = false }: { expanded?: boolean; compact?: boolean }) {
  const { colors } = useAppTheme();
  const size = compact ? disclosureTokens.compactSize : disclosureTokens.size;
  return <Svg accessible={false} width={size} height={size} viewBox="0 0 20 20">
    <Path d={expanded ? 'M4 7 L10 13 L16 7' : I18nManager.isRTL ? 'M13 4 L7 10 L13 16' : 'M7 4 L13 10 L7 16'}
      fill="none" stroke={colors.textSecondary} strokeWidth={disclosureTokens.stroke} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}
