import { buttonTokens } from '../theme/tokens';

/** Bounds in the original pinned Google SVG coordinate system, not dp tokens.
 * All five glyphs are taller than or as tall as they are wide.
 * Both chevrons share the same true bounds and center.
 */
const toolbarGlyphBounds = {
  chevron_left: { centerX: 468, centerY: -480, height: 424.62 },
  chevron_right: { centerX: 468, centerY: -480, height: 424.62 },
  add: { centerX: 480, centerY: -480, height: 480 },
  close: { centerX: 480, centerY: -480, height: 504.62 },
  save: { centerX: 480, centerY: -480, height: 640 },
} as const;

export type ToolbarOpticalSymbolName = keyof typeof toolbarGlyphBounds;

/** Keep layout and source outline unchanged; normalize the visible vertical span. */
export function resolveToolbarOpticalViewBox(name: ToolbarOpticalSymbolName, canvasSize: number): string {
  const visibleSize = name === 'close' || name === 'save'
    ? buttonTokens.toolbar.compactVisibleIconSize : buttonTokens.toolbar.visibleIconSize;
  const { centerX, centerY, height } = toolbarGlyphBounds[name];
  const extent = height * canvasSize / visibleSize;
  return [centerX - extent / 2, centerY - extent / 2, extent, extent].join(' ');
}
