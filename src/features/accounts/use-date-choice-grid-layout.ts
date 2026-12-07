import { useCallback, useState } from 'react';
import { useWindowDimensions, type LayoutChangeEvent } from 'react-native';
import { resolveCivilCalendarGridLayout, resolveDateChoiceGridLayout } from './date-choice-grid-layout';

/** Local presentation measurement only. Civil calendar pages share one
 * measured viewport width; the recurring-day picker measures its own grid.
 */
export function useDateChoiceGridLayout(viewportWidth?: number, period = false) {
  const { fontScale } = useWindowDimensions();
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const hasViewport = viewportWidth !== undefined && Number.isFinite(viewportWidth) && viewportWidth > 0;
  const onGridLayout = useCallback(({ nativeEvent: { layout } }: LayoutChangeEvent) => {
    if (!hasViewport && Number.isFinite(layout.width) && layout.width > 0) setMeasuredWidth(layout.width);
  }, [hasViewport]);
  return {
    ...resolveDateChoiceGridLayout(hasViewport ? viewportWidth : measuredWidth, fontScale, period),
    calendarLayout: viewportWidth === undefined ? undefined : resolveCivilCalendarGridLayout(hasViewport ? viewportWidth : measuredWidth, fontScale),
    onGridLayout,
  };
}
