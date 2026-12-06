import { I18nManager } from 'react-native';
import { MaterialSymbol } from './material-symbol';
import { useAppTheme } from '../theme/theme-provider';
import { disclosureTokens } from '../theme/tokens';

/** One RTL-aware direction contract for navigation and actual dropdown state. */
export function DisclosureIndicator({ expanded = false, compact = false }: { expanded?: boolean; compact?: boolean }) {
  const { colors } = useAppTheme();
  const size = compact ? disclosureTokens.compactSize : disclosureTokens.size;
  return <MaterialSymbol name={expanded ? 'keyboard_arrow_down' : I18nManager.isRTL ? 'chevron_left' : 'chevron_right'} size={size} color={colors.textSecondary} />;
}
