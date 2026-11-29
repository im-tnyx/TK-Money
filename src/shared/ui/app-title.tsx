import type { PropsWithChildren } from 'react';
import { Text } from 'react-native';

import { useAppTheme } from '../theme/theme-provider';
import { typography } from '../theme/typography';

export function AppTitle({ children }: PropsWithChildren) {
  const { colors } = useAppTheme();
  return (
    <Text accessibilityRole="header" style={[typography.brandTitle, { color: colors.textPrimary }]}>
      {children}
    </Text>
  );
}
