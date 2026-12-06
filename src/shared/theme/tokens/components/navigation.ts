import { size } from '../primitive/values';
import { layout } from '../foundation/geometry';

export const bottomNavigation = {
  height: size.dp50,
  iconSize: size.dp24,
} as const;

export const topBar = {
  height: size.dp50,
  backButtonSize: size.dp36,
  backIconSize: size.dp20,
  textActionSideWidth: size.dp88,
  sidePadding: layout.screenHorizontalPadding,
} as const;
