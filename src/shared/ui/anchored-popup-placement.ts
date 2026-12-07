export type PopupRect = Readonly<{ x: number; y: number; width: number; height: number }>;
export type PopupInsets = Readonly<{ top: number; right: number; bottom: number; left: number }>;
export type PopupBounds = Readonly<{ left: number; top: number; right: number; bottom: number }>;

export function validPopupRect(rect: PopupRect): boolean {
  return [rect.x, rect.y, rect.width, rect.height].every(Number.isFinite) && rect.width > 0 && rect.height > 0;
}

export function popupBounds(frame: PopupRect, insets: PopupInsets, edge: number): PopupBounds {
  return { left: insets.left + edge, top: insets.top + edge,
    right: frame.width - insets.right - edge, bottom: frame.height - insets.bottom - edge };
}

/** Coordinates are relative to the overlay, not screen or scroll content. */
export function resolveAnchoredPopup(anchor: PopupRect, frame: PopupRect, bounds: PopupBounds, width: number, height: number, gap: number, rtl: boolean) {
  if (!validPopupRect(anchor) || !validPopupRect(frame) || !Number.isFinite(width) || !Number.isFinite(height) ||
      width <= 0 || height <= 0 || width > bounds.right - bounds.left || height > bounds.bottom - bounds.top) return null;
  const x = anchor.x - frame.x, y = anchor.y - frame.y;
  if (x + anchor.width <= bounds.left || x >= bounds.right || y + anchor.height <= bounds.top || y >= bounds.bottom) return null;
  const preferredLeft = rtl ? x : x + anchor.width - width;
  const left = Math.max(bounds.left, Math.min(preferredLeft, bounds.right - width));
  const below = y + anchor.height + gap;
  const above = y - gap - height;
  const top = below + height <= bounds.bottom ? below : above >= bounds.top ? above
    : Math.max(bounds.top, Math.min(below, bounds.bottom - height));
  return { left, top };
}
