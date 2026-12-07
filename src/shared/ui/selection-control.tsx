import { useAppTheme } from '../theme/theme-provider';
import { MaterialSymbol } from './material-symbol';
import { iconTokens } from '../theme/tokens';

/** Decorative bottom-sheet radio glyph (weight 300); the parent owns role, checked state and interaction. */
export function SelectionControl({ selected }: { selected: boolean }) {
  const { colors } = useAppTheme();
  return <MaterialSymbol name={selected ? 'radio_button_checked' : 'radio_button_unchecked'} weight={300} size={iconTokens.sheetRadio}
    color={selected ? colors.accent : colors.textSecondary} />;
}
