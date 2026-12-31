import { createContext, useContext, useEffect, useMemo, useSyncExternalStore, type PropsWithChildren } from 'react';
import { currencyPreferenceStore } from '../../data/preferences/currency-preference';
import { createCurrencyController } from './currency-controller';

type CurrencyContextValue = ReturnType<ReturnType<typeof createCurrencyController>['getSnapshot']> & {
  getSnapshot: ReturnType<typeof createCurrencyController>['getSnapshot'];
  commit: ReturnType<typeof createCurrencyController>['commit'];
  reloadAfterMaintenance: ReturnType<typeof createCurrencyController>['reloadAfterMaintenance'];
  retryRead: ReturnType<typeof createCurrencyController>['hydrate'];
};
const CurrencyContext = createContext<CurrencyContextValue | null>(null);
export function CurrencyProvider({ children }: PropsWithChildren) {
  const controller = useMemo(() => createCurrencyController(currencyPreferenceStore), []);
  const state = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  useEffect(() => { void controller.hydrate(); }, [controller]);
  return <CurrencyContext.Provider value={{ ...state, getSnapshot: controller.getSnapshot, commit: controller.commit, reloadAfterMaintenance: controller.reloadAfterMaintenance, retryRead: controller.hydrate }}>{children}</CurrencyContext.Provider>;
}
export function useCurrencyPreferences() {
  const value = useContext(CurrencyContext);
  if (!value) throw new Error('CurrencyProvider is required');
  return value;
}
