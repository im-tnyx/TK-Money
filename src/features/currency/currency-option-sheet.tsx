import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { layout, settingsRow, surfaceShape, typographyTokens } from '../../shared/theme/tokens';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { SurfaceBackground } from '../../shared/ui/surface-background';

export type CurrencySheetOption = { key: string; label: string; selected?: boolean; onPress: () => void };
export type CurrencySheetProps = {
  visible: boolean;
  title: string; description?: string; options: CurrencySheetOption[];
  confirmation?: boolean; isSaving: boolean; error: string | null;
  onDismiss: () => void; onPressDismiss: () => void;
};
const EMPTY_SHEET: CurrencySheetProps = {
  visible: false, title: '', options: [], isSaving: false, error: null,
  onDismiss: () => {}, onPressDismiss: () => {},
};
/** Keep the native Modal host mounted; visibility and actions follow the controller. */
export function CurrencyOptionSheet({ sheet }: { sheet: CurrencySheetProps | null }) {
  const { colors, fontStyle } = useAppTheme();
  const reduceMotion = useReduceMotion();
  const visible = sheet?.visible === true;
  const { title, description, options, confirmation, isSaving, error } = sheet ?? EMPTY_SHEET;
  const interactionDisabled = !visible || isSaving;
  const onDismiss = visible ? sheet?.onDismiss : undefined;
  const onPressDismiss = visible ? sheet?.onPressDismiss : undefined;
  return <BottomSheet visible={visible} contentMounted={sheet !== null} title={title}
    backdropLabel="Close currency options" dismissLabel={confirmation ? 'Cancel' : 'Done'}
    dismissDisabled={interactionDisabled} onDismiss={onDismiss} onPressDismiss={onPressDismiss}
    reduceMotion={reduceMotion}>
    {description && <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>{description}</Text>}
    {options.map(({ key, label, selected, onPress }) =>
      <Pressable key={key} accessibilityRole={confirmation ? 'button' : 'radio'}
        accessibilityState={confirmation ? { disabled: interactionDisabled, busy: isSaving } : { checked: selected === true, disabled: interactionDisabled, busy: isSaving }}
        disabled={interactionDisabled} onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <SurfaceBackground />
        <Text style={[styles.label, fontStyle('600'), { color: confirmation ? colors.accent : colors.textPrimary }]}>{label}</Text>
        {!confirmation && <View style={[styles.radio, { borderColor: selected ? colors.accent : colors.textSecondary }]}>
          {selected && <View style={[styles.dot, { backgroundColor: colors.accent }]} />}
        </View>}
      </Pressable>)}
    {isSaving && <Text accessibilityLiveRegion="polite" style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }]}>Saving…</Text>}
    {error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textPrimary }]}>{error}</Text>}
  </BottomSheet>;
}
const styles = StyleSheet.create({
  row: { minHeight: settingsRow.minHeight, borderRadius: surfaceShape.cornerRadius, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: settingsRow.columnGap, paddingVertical: settingsRow.selectionPaddingVertical, paddingHorizontal: layout.cardHorizontalPadding },
  label: { flex: 1, ...typographyTokens.bodyEmphasis },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  pressed: { opacity: 0.65 },
});
