import { accountFormTokens } from '../../shared/theme/tokens';

const { touchSize, date } = accountFormTokens;

/** Use the actual content width, not the screen width. Keep the existing
 * minimum target and conservatively reserve more width for enlarged text.
 * Until the first measurement, retain the old safe wrapping basis.
 */
export function resolveDateChoiceGridLayout(contentWidth: number, fontScale: number) {
  const width = Number.isFinite(contentWidth) && contentWidth > 0 ? Math.floor(contentWidth) : 0;
  const scale = Number.isFinite(fontScale) && fontScale > 1 ? fontScale : 1;
  const scaledMinimum = Math.ceil(touchSize * scale);
  const minWidth = width > 0 ? Math.max(touchSize, Math.min(width, scaledMinimum)) : scaledMinimum;
  if (width === 0) return { columns: null, minWidth, cellBasis: date.unmeasuredDayBasis };
  const columns = Math.max(1, Math.min(date.maxColumns, Math.floor((width + date.gridGap) / (minWidth + date.gridGap))));
  const cellBasis = Math.max(minWidth, Math.floor((width - (columns - 1) * date.gridGap) / columns));
  return { columns, minWidth, cellBasis };
}
