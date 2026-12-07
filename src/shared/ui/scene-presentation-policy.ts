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
