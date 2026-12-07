import { toggleTokens } from '../theme/tokens/components/toggle';

/** The thumb starts at the logical leading inset in either layout direction. */
export function resolveToggleThumbOffset(value: boolean, isRTL: boolean): number {
  const travel = toggleTokens.trackWidth - 2 * toggleTokens.inset - toggleTokens.thumbSize;
  if (!value) return 0;
  return isRTL ? -travel : travel;
}
