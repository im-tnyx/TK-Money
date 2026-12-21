/** UI-only reset countdown. There is deliberately no deletion or persistence port. */
export const RESET_PREVIEW_SECONDS = 5;
export type ResetPreviewState = Readonly<{ stage: 'confirm' | 'countdown' | 'complete'; seconds: number }>;
const initial: ResetPreviewState = Object.freeze({ stage: 'confirm', seconds: RESET_PREVIEW_SECONDS });

export function createResetPreview(ports: {
  now(): number;
  schedule(callback: () => void, delayMs: number): () => void;
}) {
  let state = initial;
  let generation = 0;
  let cancelPending: (() => void) | undefined;
  const listeners = new Set<() => void>();
  const publish = (next: ResetPreviewState) => {
    state = Object.freeze(next);
    for (const listener of [...listeners]) listener();
  };
  const cancel = () => {
    generation++;
    cancelPending?.(); cancelPending = undefined;
    if (state !== initial) publish(initial);
  };
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    cancel,
    start(canContinue: () => boolean) {
      if (state.stage !== 'confirm' || !canContinue()) return false;
      const issued = ++generation;
      const deadline = ports.now() + RESET_PREVIEW_SECONDS * 1000;
      const tick = () => {
        if (generation !== issued) return;
        cancelPending = undefined;
        if (!canContinue()) { cancel(); return; }
        const remaining = Math.max(0, deadline - ports.now());
        if (remaining === 0) { publish({ stage: 'complete', seconds: 0 }); return; }
        const seconds = Math.min(RESET_PREVIEW_SECONDS, Math.ceil(remaining / 1000));
        if (state.seconds !== seconds) publish({ stage: 'countdown', seconds });
        if (generation === issued) cancelPending = ports.schedule(tick, remaining - (seconds - 1) * 1000);
      };
      publish({ stage: 'countdown', seconds: RESET_PREVIEW_SECONDS });
      if (generation === issued) cancelPending = ports.schedule(tick, 1000);
      return true;
    },
  };
}
