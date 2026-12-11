import type { ColorValue } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/** One native SVG rendering boundary for all pinned Material glyph families. */
export function MaterialGlyph({ size, color, viewBox, d, canvasWidth = size }: { size: number; color: ColorValue; viewBox: string; d: string; canvasWidth?: number }) {
  return <Svg accessible={false} width={canvasWidth} height={size} viewBox={viewBox}>
    <Path d={d} fill={color} />
  </Svg>;
}
