import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type TextStyle } from 'react-native';
import { useAppTheme } from '../theme/theme-provider';
import { layout, selectionRowTokens, settingsLayoutTokens, settingsRow, surfaceShape, typographyTokens } from '../theme/tokens';
import { SelectionControl } from './selection-control';
import { SurfaceBackground } from './surface-background';

export type OptionRowProps = {
  profile: 'plain' | 'emphasis' | 'preview';
  label: string;
  leading?: ReactNode;
  selected?: boolean;
  disabled?: boolean;
  busy?: boolean;
  action?: boolean;
  accessibilityLabel?: string;
  fontPreview?: Pick<TextStyle, 'fontFamily' | 'fontWeight'>;
  onPress: () => void;
};

/** Shared sheet choice. Profiles preserve existing typography and feedback;
 * the feature owns all selection/write admission and haptic behavior. */
export function OptionRow({ profile, label, selected = false, disabled = false, busy, action = false,
  accessibilityLabel, fontPreview, leading, onPress }: OptionRowProps) {
  const { colors, fontStyle } = useAppTheme();
  const preview = profile === 'preview';
  const plain = profile === 'plain';
  const labelFont = preview && fontPreview
    ? { fontFamily: fontPreview.fontFamily, fontWeight: fontPreview.fontWeight }
    : fontStyle(plain ? '400' : '600');
  const color = action ? colors.accent : colors.textPrimary;

  return <Pressable accessibilityRole={action ? 'button' : 'radio'} accessibilityLabel={accessibilityLabel}
    accessibilityState={action ? { disabled, busy } : { checked: selected, disabled, busy }}
    disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.row, preview && styles.previewRow,
      plain ? (pressed || disabled) && styles.plainMuted : pressed && (preview ? styles.previewPressed : styles.emphasisPressed)]}>
    <SurfaceBackground />
    {leading}
    {plain ? <View style={styles.labelGroup}>
      <Text style={[typographyTokens.body, labelFont, { color }]}>{label}</Text>
    </View> : <Text style={[preview ? styles.previewLabel : styles.emphasisLabel, labelFont, { color }]}>{label}</Text>}
    {!action && <SelectionControl selected={selected} />}
  </Pressable>;
}

const styles = StyleSheet.create({
  row: { minHeight: settingsRow.minHeight, paddingHorizontal: layout.cardHorizontalPadding,
    paddingVertical: settingsRow.selectionPaddingVertical, flexDirection: 'row', alignItems: 'center',
    gap: settingsRow.columnGap, borderRadius: surfaceShape.cornerRadius, overflow: 'hidden' },
  previewRow: { justifyContent: 'space-between', columnGap: settingsRow.columnGap },
  labelGroup: { flex: 1 },
  emphasisLabel: { flex: 1, ...typographyTokens.bodyEmphasis },
  previewLabel: { flexShrink: 1, ...typographyTokens.bodyEmphasis },
  plainMuted: { opacity: settingsLayoutTokens.optionMutedOpacity },
  emphasisPressed: { opacity: selectionRowTokens.dimOpacity },
  previewPressed: { opacity: selectionRowTokens.pressedOpacity },
});
