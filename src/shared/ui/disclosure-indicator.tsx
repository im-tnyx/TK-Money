import { I18nManager } from 'react-native';
import { MaterialSymbol } from './material-symbol';
import { useAppTheme } from '../theme/theme-provider';
import { accountFormTokens, disclosureTokens } from '../theme/tokens';

/** One RTL-aware direction contract for navigation and actual dropdown state. */
export function DisclosureIndicator({ expanded = false, compact = false, presentation = 'default' }: { expanded?: boolean; compact?: boolean; presentation?: 'default' | 'form' | 'account-list' }) {
  const { colors } = useAppTheme();
  const name = expanded ? 'keyboard_arrow_down' : I18nManager.isRTL ? 'chevron_left' : 'chevron_right';
  if (presentation === 'form') return <MaterialSymbol name={name} weight={300} size={accountFormTokens.leading.iconSize} color={colors.textSecondary} />;
  if (presentation === 'account-list') return <MaterialSymbol name={name} weight={200} size={accountFormTokens.leading.iconSize} color={colors.textSecondary} />;
  const size = compact ? disclosureTokens.compactSize : disclosureTokens.size;
  return <MaterialSymbol name={name} size={size} color={colors.textSecondary} />;
}
