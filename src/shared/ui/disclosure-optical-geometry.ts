/** Original horizontal path bounds in Google's pinned 960-unit SVG canvas.
 * Remove only unused horizontal canvas; retain the original vertical scale and position.
 */
const disclosureGlyphBounds = {
  arrow_right: { xMin: 404, xMax: 548.31 },
  arrow_drop_down: { xMin: 335.69, xMax: 624.31 },
} as const;

export type TightDisclosureSymbolName = keyof typeof disclosureGlyphBounds;

export function resolveDisclosureOpticalGeometry(name: TightDisclosureSymbolName, canvasSize: number) {
  const { xMin, xMax } = disclosureGlyphBounds[name];
  const extent = 960;
  const span = xMax - xMin;
  return { canvasWidth: span * canvasSize / extent, viewBox: [xMin, -extent, span, extent].join(' ') };
}
