import { Text } from 'react-native';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { typographyTokens } from '../../shared/theme/tokens';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { OptionRow } from '../../shared/ui/option-row';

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
      <OptionRow key={key} profile="emphasis" label={label} action={confirmation} selected={selected === true}
        disabled={interactionDisabled} busy={isSaving} onPress={onPress} />)}
    {isSaving && <Text accessibilityLiveRegion="polite" style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }]}>Saving…</Text>}
    {error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textPrimary }]}>{error}</Text>}
  </BottomSheet>;
}
