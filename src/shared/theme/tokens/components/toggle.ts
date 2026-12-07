import { opacity, size } from '../primitive/values';

/** Preserve the approved Haptic Feedback design across both native platforms. */
export const toggleTokens = {
  trackWidth: size.dp42,
  trackHeight: size.dp26,
  trackRadius: size.dp13,
  inset: size.dp3,
  thumbSize: size.dp20,
  thumbRadius: size.dp10,
  checkSize: size.dp16,
  touchSize: size.dp44,
  pressedOpacity: opacity.opacity75,
} as const;
