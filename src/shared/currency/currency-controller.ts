import {
  applyCurrencyAction, copyCurrencyPreferences, defaultCurrencyPreferences, parseCurrencyPreferences,
  type CurrencyAction, type CurrencyPreferences,
} from './currency-preference';

type CurrencyState = Readonly<{
  preferences: CurrencyPreferences;
  isReady: boolean;
  isSaving: boolean;
  hasReadError: boolean;
  hasSaveError: boolean;
  recovered: boolean;
}>;
export type CurrencyStore = {
  read: () => Promise<string | null>;
  write: (preferences: CurrencyPreferences) => Promise<void>;
};

/** Single-flight writes, based on the latest committed snapshot. No optimistic mutations. */
export function createCurrencyController(store: CurrencyStore) {
  let state: CurrencyState = { preferences: defaultCurrencyPreferences(), isReady: false,
    isSaving: false, hasReadError: false, hasSaveError: false, recovered: false };
  let epoch = 0;
  let reading = false;
  let writing = false;
  const listeners = new Set<() => void>();
  function update(patch: Partial<CurrencyState>) {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  }
  async function reload(required: boolean) {
    if (writing) throw new Error('Preference write still pending');
    const stamp = ++epoch;
    reading = true;
    update({ isReady: false, hasReadError: false });
    try {
      const parsed = parseCurrencyPreferences(await store.read());
        if (stamp === epoch) update({ ...parsed, isReady: true });
    } catch (error) {
      if (stamp === epoch) update({ hasReadError: true, isReady: false });
      if (required) throw error;
    } finally { if (stamp === epoch) reading = false; }
  }
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    async hydrate() {
      if (reading || writing || state.isReady) return;
      await reload(false);
    },
    reloadAfterMaintenance: () => reload(true),
    async commit(action: CurrencyAction, expected: CurrencyPreferences): Promise<boolean> {
      if (!state.isReady || reading || writing || expected !== state.preferences) return false;
      const next = applyCurrencyAction(state.preferences, action);
      if (next === state.preferences) return false;
      const validated = copyCurrencyPreferences(next);
      writing = true;
      update({ isSaving: true, hasSaveError: false });
      try {
        await store.write(validated);
        update({ preferences: validated, recovered: false });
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
