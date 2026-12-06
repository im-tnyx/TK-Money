import { I18nManager } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useAppTheme } from '../../shared/theme/theme-provider';

/** Stateless indicator: the owning controller supplies the actual expanded state. */
export function AccountDisclosureChevron({ expanded }: { expanded: boolean }) {
  const { colors } = useAppTheme();
  return <Svg accessible={false} width={16} height={16} viewBox="0 0 20 20">
    <Path d={expanded ? 'M4 7 L10 13 L16 7' : I18nManager.isRTL ? 'M13 4 L7 10 L13 16' : 'M7 4 L13 10 L7 16'}
      fill="none" stroke={colors.textSecondary} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}
