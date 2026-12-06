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
  let reading = false;
  let writing = false;
  const listeners = new Set<() => void>();
  function update(patch: Partial<CurrencyState>) {
    state = { ...state, ...patch };
    listeners.forEach((listener) => listener());
  }
  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    async hydrate() {
      if (reading || writing || state.isReady) return;
      reading = true;
      update({ hasReadError: false });
      try {
        const parsed = parseCurrencyPreferences(await store.read());
        update({ ...parsed, isReady: true });
      } catch {
        update({ hasReadError: true, isReady: false });
      } finally { reading = false; }
    },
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
