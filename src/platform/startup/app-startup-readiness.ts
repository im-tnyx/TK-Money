import { createContext, useContext } from 'react';

/** Root-owned bounded readiness, shared by native and in-app Splash screens. */
export const AppStartupReadyContext = createContext(false);
export const useAppStartupReady = () => useContext(AppStartupReadyContext);

export function appStartupReady(theme: boolean, fonts: boolean, currency: boolean, accounts: boolean, elapsed: boolean): boolean {
  return elapsed || (theme && fonts && currency && accounts);
}
