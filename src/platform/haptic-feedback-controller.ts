export type HapticFeedbackState = {
  enabled: boolean;
  isReady: boolean;
  isSaving: boolean;
  hasReadError: boolean;
};

type HapticFeedbackDependencies = {
  read: () => Promise<boolean>;
  write: (enabled: boolean) => Promise<void>;
  playTap: () => void;
  playSoft?: () => void;
};

export function createHapticFeedbackController({ read, write, playTap, playSoft }: HapticFeedbackDependencies) {
  let state: HapticFeedbackState = {
    enabled: true, isReady: false, isSaving: false, hasReadError: false,
  };
  let readPending = false;
  let writePending = false;
  const listeners = new Set<() => void>();

  function update(next: HapticFeedbackState) {
    state = next;
    listeners.forEach((listener) => listener());
  }

  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    async hydrate() {
      if (readPending || writePending) return;
      readPending = true;
      update({ ...state, isReady: false, hasReadError: false });
      try {
        const enabled = await read();
        update({ ...state, enabled, isReady: true });
      } catch {
        update({ ...state, enabled: false, isReady: false, hasReadError: true });
      } finally {
        readPending = false;
      }
    },
    tap() {
      if (state.isReady && !state.hasReadError && state.enabled) playTap();
    },
    soft() {
      if (state.isReady && !state.hasReadError && state.enabled) {
        try { playSoft?.(); } catch { /* Presentation never controls admission. */ }
      }
    },
    async setEnabled(next: boolean) {
      if (!state.isReady || state.hasReadError || readPending || writePending || next === state.enabled) return;
      const wasEnabled = state.enabled;
      writePending = true;
      update({ ...state, isSaving: true });
      if (wasEnabled) playTap();
      try {
        await write(next);
        update({ ...state, enabled: next });
        if (next && !wasEnabled) playTap();
      } finally {
        writePending = false;
        update({ ...state, isSaving: false });
      }
    },
  };
}
