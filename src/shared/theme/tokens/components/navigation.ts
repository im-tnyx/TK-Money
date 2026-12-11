import { size } from '../primitive/values';
import { layout } from '../foundation/geometry';
import { buttonTokens } from './button';

export const bottomNavigation = {
  height: size.dp50,
  iconSize: size.dp24,
  labelMinimumFontScale: 0.75,
} as const;

export const topBar = {
  height: size.dp50,
  backButtonSize: buttonTokens.toolbar.visualSize,
  backIconSize: buttonTokens.toolbar.iconSize,
  textActionSideWidth: size.dp88,
  trailingIconActionSideWidth: size.dp88 + size.dp16,
  sidePadding: layout.screenHorizontalPadding,
} as const;
