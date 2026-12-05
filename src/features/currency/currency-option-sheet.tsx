import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { layout, resolveSheetHorizontalPadding, settingsRow, surfaceShape, typographyTokens } from '../../shared/theme/tokens';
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
  const { colors, resolvedSurfaceStyle, fontStyle } = useAppTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const glass = resolvedSurfaceStyle === 'glass';
  const visible = sheet?.visible === true;
  const { title, description, options, confirmation, isSaving, error } = sheet ?? EMPTY_SHEET;
  const interactionDisabled = !visible || isSaving;
  const onDismiss = visible ? sheet?.onDismiss : undefined;
  const onPressDismiss = visible ? sheet?.onPressDismiss : undefined;
  return <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'fade'} onRequestClose={onDismiss}
    statusBarTranslucent navigationBarTranslucent>
    {sheet && <View style={[styles.overlay, { backgroundColor: glass ? colors.sheetBackdropLiquid : colors.sheetBackdropSolid }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Close currency options" accessibilityState={{ disabled: interactionDisabled }}
        disabled={interactionDisabled} onPress={onPressDismiss} style={StyleSheet.absoluteFill} />
      <View accessibilityViewIsModal onAccessibilityEscape={onDismiss} style={[styles.sheet, {
        backgroundColor: glass ? 'transparent' : colors.canvas,
        marginTop: insets.top + 16, ...resolveSheetHorizontalPadding(insets), paddingBottom: Math.max(20, insets.bottom),
      }]}>
        {glass && <SurfaceBackground variant="sheet" />}
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[styles.title, fontStyle('600'), { color: colors.textPrimary }]}>{title}</Text>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: interactionDisabled }} disabled={interactionDisabled}
            onPress={onPressDismiss} style={({ pressed }) => [styles.done, pressed && styles.pressed]}>
            <Text style={[typographyTokens.button, fontStyle('600'), { color: colors.accent }]}>{confirmation ? 'Cancel' : 'Done'}</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content} bounces={false}>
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
        </ScrollView>
      </View>
    </View>}
  </Modal>;
}
const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: { maxHeight: '85%', borderTopLeftRadius: surfaceShape.cornerRadius, borderTopRightRadius: surfaceShape.cornerRadius, overflow: 'hidden' },
  header: { minHeight: settingsRow.minHeight, flexDirection: 'row', alignItems: 'center', columnGap: 16 },
  title: { flex: 1, ...typographyTokens.sheetTitle },
  done: { minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'flex-end' },
  content: { gap: 8, paddingBottom: 8 },
  row: { minHeight: settingsRow.minHeight, borderRadius: surfaceShape.cornerRadius, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: settingsRow.columnGap, paddingVertical: settingsRow.selectionPaddingVertical, paddingHorizontal: layout.cardHorizontalPadding },
  label: { flex: 1, ...typographyTokens.bodyEmphasis },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  pressed: { opacity: 0.65 },
});
