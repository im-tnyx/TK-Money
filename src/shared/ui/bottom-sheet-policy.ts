import { resolveSheetHorizontalPadding, sheetTokens } from '../theme/tokens';

export function resolveBottomSheetInsets(insets: { top: number; bottom: number; left: number; right: number }, keyboardOpen = false) {
  return {
    marginTop: insets.top + sheetTokens.topClearance,
    ...resolveSheetHorizontalPadding(insets),
    // The device safe area and content gutter are additive. A docked keyboard
    // covers the device bottom safe area, so retain only the content gutter then.
    paddingBottom: keyboardOpen ? sheetTokens.bottomContentGap : insets.bottom + sheetTokens.bottomContentGap,
  };
}

/** A hidden sheet or an in-flight write must not admit a dismissal callback. */
export function isSheetDismissBlocked(visible: boolean, dismissDisabled: boolean): boolean {
  return !visible || dismissDisabled;
}

export function dispatchSheetDismissal(visible: boolean, dismissDisabled: boolean, action?: () => void) {
  if (!isSheetDismissBlocked(visible, dismissDisabled)) action?.();
}

// Preserve the BottomSheet API while sharing the pure viewport geometry.
export { dockedKeyboardOverlap, resolveKeyboardHostOverlap as resolveAndroidKeyboardHostOverlap } from './keyboard-viewport-policy';

/** Core Android events can report duration zero; this is a short local settle,
 * not a claim of frame-by-frame native keyboard synchronization.
 */
export function resolveAndroidKeyboardAnimationDuration(eventDuration: number, reduceMotion: boolean): number {
  if (reduceMotion) return 0;
  return Number.isFinite(eventDuration) && eventDuration > 0 ? eventDuration : 180;
}
