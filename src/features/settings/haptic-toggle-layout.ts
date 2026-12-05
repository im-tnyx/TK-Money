/** The existing 42 dp track, 3 dp inset and 20 dp thumb leave 16 dp of travel. */
export function resolveHapticToggleThumbOffset(enabled: boolean, isRTL: boolean): number {
  if (!enabled) return 0;
  return isRTL ? -16 : 16;
}
