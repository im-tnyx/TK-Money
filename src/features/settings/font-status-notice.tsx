import { Pressable, StyleSheet, Text } from 'react-native';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { typographyTokens } from '../../shared/theme/tokens';
import { useFontStatusNotice } from './use-font-status-notice';

export function FontStatusNotice() {
  const { colors, fontStyle } = useAppTheme();
  const notice = useFontStatusNotice();
  if (!notice) return null;
  const { loading, message, onRetry } = notice;

  if (loading) {
    return <Text accessibilityLiveRegion="polite" style={[styles.notice, fontStyle('400'), { color: colors.textSecondary }]}>{message}</Text>;
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={message} onPress={onRetry}>
      <Text accessibilityLiveRegion="polite" style={[styles.notice, fontStyle('400'), { color: colors.textPrimary }]}>{message}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({ notice: { ...typographyTokens.secondary } });
