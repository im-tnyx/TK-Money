type RequestFrame = (callback: () => void) => number;
type CancelFrame = (id: number) => void;

/** Yield across the first layout frame before presenting a separate native window.
 * Frame callbacks are asynchronous. Cancellation also guards already queued callbacks.
 */
export function scheduleAfterSceneLayout(requestFrame: RequestFrame, cancelFrame: CancelFrame, onReady: () => void): () => void {
  let active = true;
  let frame = requestFrame(() => {
    if (!active) return;
    frame = requestFrame(() => {
      if (!active) return;
      active = false;
      onReady();
    });
  });
  return () => {
    if (!active) return;
    active = false;
    cancelFrame(frame);
  };
}

/** Fade is an Android Add Account route policy; preserve other platforms and Reduce Motion. */
export function accountEntryAnimation(platform: string, reduceMotion: boolean): 'fade' | 'none' {
  return platform === 'android' && !reduceMotion ? 'fade' : 'none';
}

export function recordSceneOpeningEnd(previous: string | null, key: string, closing: boolean): string | null {
  return closing ? previous : key;
}

/** A cold/direct first route has no predecessor to animate from. */
export function isSceneOpeningReady(animation: 'fade' | 'none', key: string, completedKey: string | null, initialRoute: boolean): boolean {
  return animation === 'none' || initialRoute || completedKey === key;
}
