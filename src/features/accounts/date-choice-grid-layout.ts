import { accountFormTokens } from '../../shared/theme/tokens';

const { date } = accountFormTokens;

/** Use actual content width, not screen width. The compact calendar has a
 * 36dp minimum width, separate from its unchanged 44dp minimum height.
 * Reserve more width for enlarged text rather than reducing font size.
 * Until the first measurement, retain the old safe wrapping basis.
 */
export function resolveDateChoiceGridLayout(contentWidth: number, fontScale: number) {
  const width = Number.isFinite(contentWidth) && contentWidth > 0 ? Math.floor(contentWidth) : 0;
  const scale = Number.isFinite(fontScale) && fontScale > 1 ? fontScale : 1;
  const scaledMinimum = Math.ceil(date.dayMinWidth * scale);
  const minWidth = width > 0 ? Math.max(date.dayMinWidth, Math.min(width, scaledMinimum)) : scaledMinimum;
  if (width === 0) return { columns: null, minWidth, cellBasis: date.unmeasuredDayBasis };
  const columns = Math.max(1, Math.min(date.maxColumns, Math.floor((width + date.gridGap) / (minWidth + date.gridGap))));
  const cellBasis = Math.max(minWidth, Math.floor((width - (columns - 1) * date.gridGap) / columns));
  return { columns, minWidth, cellBasis };
}
