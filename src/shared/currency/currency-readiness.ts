import { copyCurrencyPreferences, parseCurrencyPreferences, type CurrencyPreferences } from './currency-preference';
import type { CurrencyCode } from './currency-catalog';

type RawPreferenceStore = Readonly<{ read(): Promise<string | null>; write(raw: string): Promise<void> }>;

/** One process-local lane shared by CurrencyProvider and fresh Account
 * bootstrap. A committed preference write precedes the next snapshot; a
 * concurrent write waits for bootstrap completion. SQLite remains the only
 * financial store and exact V10 reopen never needs this lane. */
export function createCurrencyReadinessLane(raw: RawPreferenceStore) {
  let tail: Promise<void> = Promise.resolve();
  function serialize<T>(work: () => Promise<T>): Promise<T> {
    const result = tail.then(work);
    tail = result.then(() => undefined, () => undefined);
    return result;
  }
  return Object.freeze({
    store: Object.freeze({
      read: () => serialize(raw.read),
      write: (preferences: CurrencyPreferences) => serialize(() => raw.write(JSON.stringify(copyCurrencyPreferences(preferences)))),
    }),
    withVerifiedInitialMainCurrency<T>(work: (currency: CurrencyCode) => Promise<T>): Promise<T> {
      return serialize(async () => {
        const parsed = parseCurrencyPreferences(await raw.read());
        if (parsed.recovered) throw new Error('Initial currency preference requires explicit recovery');
        return work(parsed.preferences.mainCode);
      });
    },
  });
}
