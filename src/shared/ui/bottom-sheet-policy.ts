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

/** Only a full-width, bottom-docked keyboard covers the sheet's bottom safe area. */
export function dockedKeyboardOverlap(screen: { width: number; height: number }, frame: { screenX: number; screenY: number; width: number; height: number }): number {
  if (frame.height <= 0 || frame.screenX > 2 || frame.width < screen.width - 2 ||
    frame.screenY + frame.height < screen.height - 2 || frame.screenY >= screen.height) return 0;
  return Math.max(0, Math.min(frame.height, screen.height - frame.screenY));
}
