import type { PropsWithChildren, ReactNode } from 'react';
import type { GestureResponderEvent } from 'react-native';

import { ScreenScaffold } from '../../shared/ui/screen-scaffold';
import type { TopBarAction } from '../../shared/ui/top-bar';
import { useSettingsScaffold } from './use-settings-scaffold';

export function SettingsScaffold({ title, onBack, overlay, rightAction, elasticPullCaptureDistance, onContentTouchStart, onScrollBeginDrag, refresh, children }: PropsWithChildren<{
  title: string;
  onBack?: () => void;
  overlay?: ReactNode;
  rightAction?: TopBarAction;
  /** Optional Android-only drag threshold for tap-heavy screens. */
  elasticPullCaptureDistance?: number;
  onContentTouchStart?: (event: GestureResponderEvent) => void;
  onScrollBeginDrag?: () => void;
  refresh?: { refreshing: boolean; onRefresh: () => void };
}>) {
  const { reduceMotion, pullOffset, pullResponder, onScroll } = useSettingsScaffold(elasticPullCaptureDistance);
  return <ScreenScaffold profile="settings" toolbar={{ title, onBack, rightAction }} overlay={overlay} refresh={refresh}
    reduceMotion={reduceMotion} pullOffset={pullOffset} panHandlers={pullResponder.panHandlers}
    onScroll={onScroll} onScrollBeginDrag={onScrollBeginDrag} onContentTouchStart={onContentTouchStart}>
    {children}
  </ScreenScaffold>;
}
