import type { PropsWithChildren } from 'react';
import { Text } from 'react-native';

import { useAppTheme } from '../theme/theme-provider';
import { typographyTokens } from '../theme/tokens';

export function AppTitle({ children }: PropsWithChildren) {
  const { colors, fontStyle } = useAppTheme();
  return (
    <Text accessibilityRole="header" style={[typographyTokens.brandTitle, fontStyle('700'), { color: colors.textPrimary }]}>
      {children}
    </Text>
  );
}
