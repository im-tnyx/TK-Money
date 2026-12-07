import { useAppTheme } from '../theme/theme-provider';
import { MaterialSymbol } from './material-symbol';

/** Decorative bottom-sheet radio glyph (weight 300); the parent owns role, checked state and interaction. */
export function SelectionControl({ selected, size }: { selected: boolean; size: number }) {
  const { colors } = useAppTheme();
  return <MaterialSymbol name={selected ? 'radio_button_checked' : 'radio_button_unchecked'} weight={300} size={size}
    color={selected ? colors.accent : colors.textSecondary} />;
}
