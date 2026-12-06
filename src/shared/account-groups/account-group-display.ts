/** One non-sensitive, versioned local display setting; never an account or ledger record. */
export type AccountGroupDisplayState = Readonly<{
  showDescriptions: boolean;
  isReady: boolean;
  isSaving: boolean;
  hasReadError: boolean;
  hasSaveError: boolean;
}>;

export type AccountGroupDisplayStore = {
  read: () => Promise<string | null>;
  write: (showDescriptions: boolean) => Promise<void>;
};

export function parseAccountGroupDescriptions(raw: string | null): boolean {
  if (raw === null || raw === 'off') return false;
  if (raw === 'on') return true;
  throw new Error('Invalid account group description preference');
}

/** Lazy hydration; committed snapshots only. Reject overlapping or stale writes. */
export function createAccountGroupDisplayController(store: AccountGroupDisplayStore) {
  let state: AccountGroupDisplayState = { showDescriptions: false, isReady: false, isSaving: false, hasReadError: false, hasSaveError: false };
  let reading = false;
  let writing = false;
  const listeners = new Set<() => void>();

  function update(patch: Partial<AccountGroupDisplayState>) {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  }

  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    async hydrate(): Promise<void> {
      if (reading || writing || state.isReady) return;
      reading = true;
      update({ hasReadError: false });
      try {
        const showDescriptions = parseAccountGroupDescriptions(await store.read());
        update({ showDescriptions, isReady: true });
      } catch {
        // Do not overwrite unreadable or unsupported saved data.
        update({ isReady: false, hasReadError: true });
      } finally {
        reading = false;
      }
    },
    async commit(showDescriptions: boolean, expected: AccountGroupDisplayState): Promise<boolean> {
      if (!state.isReady || reading || writing || state !== expected ||
          typeof showDescriptions !== 'boolean' || state.showDescriptions === showDescriptions) return false;
      writing = true;
      update({ isSaving: true, hasSaveError: false });
      try {
        await store.write(showDescriptions);
        update({ showDescriptions });
        return true;
      } catch {
        update({ hasSaveError: true });
        return false;
      } finally {
        writing = false;
        update({ isSaving: false });
      }
    },
  };
}
