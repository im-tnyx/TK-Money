import { resolveSheetHorizontalPadding, sheetTokens } from '../theme/tokens';

export function resolveBottomSheetInsets(insets: { top: number; bottom: number; left: number; right: number }) {
  return {
    marginTop: insets.top + sheetTokens.topClearance,
    ...resolveSheetHorizontalPadding(insets),
    paddingBottom: Math.max(sheetTokens.minimumBottomInset, insets.bottom),
  };
}

/** A hidden sheet or an in-flight write must not admit a dismissal callback. */
export function isSheetDismissBlocked(visible: boolean, dismissDisabled: boolean): boolean {
  return !visible || dismissDisabled;
}

export function dispatchSheetDismissal(visible: boolean, dismissDisabled: boolean, action?: () => void) {
  if (!isSheetDismissBlocked(visible, dismissDisabled)) action?.();
}
