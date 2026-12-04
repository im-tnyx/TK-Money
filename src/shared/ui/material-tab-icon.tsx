import type { ColorValue } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { bottomNavigation } from '../theme/tokens';

export type MaterialTabIconName = 'book_2' | 'finance' | 'account_balance_wallet' | 'more_horiz';
export type MaterialTabIconWeight = 200 | 300;

export function MaterialTabIcon({ name, weight, color }: {
  name: MaterialTabIconName;
  weight: MaterialTabIconWeight;
  color: ColorValue;
}) {
  const strokeWidth = weight === 300 ? 2 : 1.5;
  const dotRadius = weight === 300 ? 1.3 : 1;

  return (
    <Svg
      accessible={false}
      width={bottomNavigation.iconSize}
      height={bottomNavigation.iconSize}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {name === 'book_2' && (
        <>
          <Path d="M7 3h12v15H7c-1.7 0-3 1.3-3 3V6c0-1.7 1.3-3 3-3Z" />
          <Path d="M7 3v15M19 21H7c-1.7 0-3-1.3-3-3" />
        </>
      )}
      {name === 'finance' && (
        <>
          <Path d="M3 3v18h18M8 16v2M13 11v7M18 6v12" />
        </>
      )}
      {name === 'account_balance_wallet' && (
        <>
          <Path d="M20 9V6c0-1.7-1.3-3-3-3H5C3.9 3 3 3.9 3 5v14c0 1.1.9 2 2 2h12c1.7 0 3-1.3 3-3v-2" />
          <Path d="M20 9h-5a3 3 0 0 0 0 6h5V9Z" />
          <Circle cx="15.5" cy="12" r="0.65" fill={color} stroke="none" />
        </>
      )}
      {name === 'more_horiz' && (
        <>
          <Circle cx="5" cy="12" r={dotRadius} fill={color} stroke="none" />
          <Circle cx="12" cy="12" r={dotRadius} fill={color} stroke="none" />
          <Circle cx="19" cy="12" r={dotRadius} fill={color} stroke="none" />
        </>
      )}
    </Svg>
  );
}
