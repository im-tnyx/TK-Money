import type { ColorValue } from 'react-native';
import { MaterialSymbol } from './material-symbol';
import { iconTokens } from '../theme/tokens';

/** Preserve the More settings icon size while sharing the original Google light glyph. */
export function SettingsIcon({ color }: { color: ColorValue }) {
  return <MaterialSymbol name="settings" size={iconTokens.settingsRow} color={color} />;
}
