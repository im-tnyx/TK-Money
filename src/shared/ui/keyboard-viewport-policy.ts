/** Only a full-width, bottom-docked keyboard covers the device bottom safe area. */
export function dockedKeyboardOverlap(screen: { width: number; height: number }, frame: { screenX: number; screenY: number; width: number; height: number }): number {
  if (frame.height <= 0 || frame.screenX > 2 || frame.width < screen.width - 2 ||
    frame.screenY + frame.height < screen.height - 2 || frame.screenY >= screen.height) return 0;
  return Math.max(0, Math.min(frame.height, screen.height - frame.screenY));
}

/** Measure the actual host bottom; native resizing may have removed some or
 * all of the overlap. Never apply the full IME height a second time. */
export function resolveKeyboardHostOverlap(viewportBottom: number | null, keyboardTop: number | null): number {
  if (viewportBottom === null || keyboardTop === null ||
      !Number.isFinite(viewportBottom) || !Number.isFinite(keyboardTop)) return 0;
  return Math.max(0, viewportBottom - Math.max(0, keyboardTop));
}

type KeyboardFrame = { screenX: number; screenY: number; width: number; height: number };

export function resolveEditorKeyboardTop(platform: string, screen: { width: number; height: number }, frame?: KeyboardFrame): number | null {
  if (!frame || !Number.isFinite(frame.screenY) || !Number.isFinite(frame.height) ||
      frame.screenY <= 0 || frame.height <= 0 || frame.screenY >= screen.height) return null;
  // The iOS floating/split keyboard does not cover the device bottom safe area.
  if (platform === 'ios' && dockedKeyboardOverlap(screen, frame) === 0) return null;
  return frame.screenY;
}

/** null means the ordinary safe-area inset owns the bottom; zero means a
 * docked keyboard is open but native resize already removed its overlap. */
export function resolveEditorKeyboardInset(hostTop: number, hostHeight: number, keyboardTop: number | null): number | null {
  if (keyboardTop === null || !Number.isFinite(keyboardTop) ||
      !Number.isFinite(hostTop) || !Number.isFinite(hostHeight) || hostHeight <= 0) return null;
  return Math.min(hostHeight, resolveKeyboardHostOverlap(hostTop + hostHeight, keyboardTop));
}

type FocusScrollGeometry = {
  offset: number;
  viewportHeight: number;
  contentHeight: number;
  fieldTop: number;
  fieldHeight: number;
  topClearance: number;
  bottomClearance: number;
};

/** All field coordinates are relative to the native scroll content. Return
 * only the smallest bounded correction; a visible field never jumps. */
export function resolveFocusedScrollOffset(g: FocusScrollGeometry): number | null {
  if (Object.values(g).some(value => !Number.isFinite(value)) ||
      g.viewportHeight <= 0 || g.contentHeight <= 0 || g.fieldHeight <= 0 ||
      g.fieldTop < 0 || g.topClearance < 0 || g.bottomClearance < 0) return null;
  const available = g.viewportHeight - g.topClearance - g.bottomClearance;
  if (available <= 0) return null;
  const maxOffset = Math.max(0, g.contentHeight - g.viewportHeight);
  const current = Math.max(0, Math.min(maxOffset, g.offset));
  let desired = current;
  if (g.fieldHeight > available || g.fieldTop < current + g.topClearance) {
    desired = g.fieldTop - g.topClearance;
  } else if (g.fieldTop + g.fieldHeight > current + g.viewportHeight - g.bottomClearance) {
    desired = g.fieldTop + g.fieldHeight - g.viewportHeight + g.bottomClearance;
  }
  const target = Math.max(0, Math.min(maxOffset, desired));
  return Math.abs(target - current) < 1 ? null : target;
}
