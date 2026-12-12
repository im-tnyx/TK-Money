import { Pressable, StyleSheet, Text } from 'react-native';

import { FontRecoveryTypography, useAppTheme } from '../../shared/theme/theme-provider';
import { typographyTokens } from '../../shared/theme/tokens';
import { useFontStatusNotice } from './use-font-status-notice';

export function FontStatusNotice() {
  return <FontRecoveryTypography><FontStatusBody /></FontRecoveryTypography>;
}

function FontStatusBody() {
  const { colors, fontStyle } = useAppTheme();
  const notice = useFontStatusNotice();
  if (!notice) return null;
  const { busy, message, onRetry } = notice;

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={message} accessibilityState={{ busy, disabled: busy }} disabled={busy} onPress={onRetry}>
      <Text accessibilityLiveRegion="polite" style={[styles.notice, fontStyle('400'), { color: colors.textPrimary }]}>{message}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({ notice: { ...typographyTokens.secondary } });
