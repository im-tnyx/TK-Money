import type { ColorValue } from 'react-native';
import { MaterialSymbol } from './material-symbol';

/** Preserve the More settings icon size while sharing the original Google light glyph. */
export function SettingsIcon({ color }: { color: ColorValue }) {
  return <MaterialSymbol name="settings" size={24} color={color} />;
}
