import { Pressable, StyleSheet, Text } from 'react-native';

import { useAppTheme } from '../../shared/theme/theme-provider';
import { typographyTokens } from '../../shared/theme/tokens';
import { appFontLabels } from './appearance-labels';

export function FontStatusNotice() {
  const { colors, font, fontLoadStatus, fontStyle, retryFontLoad } = useAppTheme();
  if (font === 'system' || fontLoadStatus === 'ready') return null;
  const label = appFontLabels[font];
  const message = fontLoadStatus === 'loading'
    ? `Loading ${label}. Showing System for now.`
    : `${label} couldn’t load. Showing System. Tap to retry.`;

  if (fontLoadStatus === 'loading') {
    return <Text accessibilityLiveRegion="polite" style={[styles.notice, fontStyle('400'), { color: colors.textSecondary }]}>{message}</Text>;
  }
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={message} onPress={retryFontLoad}>
      <Text accessibilityLiveRegion="polite" style={[styles.notice, fontStyle('400'), { color: colors.textPrimary }]}>{message}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({ notice: { ...typographyTokens.secondary } });
