import { accountFormTokens, typographyTokens } from '../../shared/theme/tokens';

const { date } = accountFormTokens;

/** Plan explicit rows from measured content width. Budget for two tabular
 * digits plus padding and borders, rather than scaling the entire cell.
 * The em allowance is a layout estimate, not a native glyph measurement.
 * Font size and font scaling are never changed by this policy.
 */
export function resolveDateChoiceGridLayout(contentWidth: number, fontScale: number, period = false) {
  const width = Number.isFinite(contentWidth) && contentWidth > 0 ? Math.floor(contentWidth) : 0;
  const scale = Number.isFinite(fontScale) && fontScale > 1 ? fontScale : 1;
  const labelWidth = typographyTokens.financialAmount.fontSize * scale * (period ? date.periodLabelWidthEm : date.dayLabelWidthEm);
  const minimum = period ? date.periodMinWidth : date.dayMinWidth;
  const maximumColumns = period ? date.periodColumns : date.maxColumns;
  const scaledMinimum = Math.max(minimum, Math.ceil(labelWidth + 2 * (date.dayPadding + date.selectedDayBorderWidth)));
  const minWidth = width > 0 ? Math.max(minimum, Math.min(width, scaledMinimum)) : scaledMinimum;
  const columns = width === 0 ? maximumColumns
    : Math.max(1, Math.min(maximumColumns, Math.floor((width + date.gridGap) / (minWidth + date.gridGap))));
  return { columns, minWidth };
}

/** Reserve the same row budget in every civil mode and on every swipe page.
 * A shorter month or final year page never clips the longer adjacent page.
 * The height estimate is a minimum; native large-text layout may still grow.
 * Recurring billing day grids keep their existing independent layout.
 */
export function resolveCivilCalendarGridLayout(contentWidth: number, fontScale: number) {
  const dayColumns = resolveDateChoiceGridLayout(contentWidth, fontScale).columns;
  const periodColumns = resolveDateChoiceGridLayout(contentWidth, fontScale, true).columns;
  const rows = Math.max(Math.ceil(31 / dayColumns), Math.ceil(date.yearPageSize / periodColumns));
  const scale = Number.isFinite(fontScale) && fontScale > 1 ? fontScale : 1;
  const minRowHeight = Math.max(date.dayMinHeight,
    Math.ceil(typographyTokens.financialAmount.fontSize * scale * date.rowLabelHeightEm + 2 * date.selectedDayBorderWidth));
  return { rows, minRowHeight };
}

/** Native layout fills each row; it must not choose when a date wraps. */
export function splitDateChoiceRows<T>(choices: readonly T[], columns: number, minRows = 0): T[][] {
  const count = Number.isFinite(columns) ? Math.max(1, Math.min(date.maxColumns, Math.floor(columns))) : date.maxColumns;
  const rows: T[][] = [];
  for (let start = 0; start < choices.length; start += count) rows.push(choices.slice(start, start + count));
  while (rows.length < minRows) rows.push([]);
  return rows;
}
