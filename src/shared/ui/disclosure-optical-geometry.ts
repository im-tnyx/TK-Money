/** Original horizontal path bounds in Google's pinned 960-unit SVG canvas.
 * Both states share the smallest canvas that fits the wider glyph.
 * Center each original path horizontally without changing its scale or vertical position.
 */
const disclosureGlyphBounds = {
  arrow_right: { xMin: 404, xMax: 548.31 },
  arrow_drop_down: { xMin: 335.69, xMax: 624.31 },
} as const;

export type TightDisclosureSymbolName = keyof typeof disclosureGlyphBounds;

export function resolveDisclosureOpticalGeometry(name: TightDisclosureSymbolName, canvasSize: number) {
  const { xMin, xMax } = disclosureGlyphBounds[name];
  const extent = 960;
  const span = Math.max(...Object.values(disclosureGlyphBounds).map(bounds => bounds.xMax - bounds.xMin));
  const centerX = (xMin + xMax) / 2;
  return { canvasWidth: span * canvasSize / extent, viewBox: [centerX - span / 2, -extent, span, extent].join(' ') };
}
