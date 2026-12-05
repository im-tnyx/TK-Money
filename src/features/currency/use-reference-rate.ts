import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { getReferenceRate, type ReferenceRate } from '../../data/market/fx-reference-rates';
import { isCurrencyCode, type CurrencyCode } from '../../shared/currency/currency-catalog';

type QuoteState = { base: CurrencyCode; quote: CurrencyCode; status: 'loading' | 'unavailable'; rate: null } |
  { base: CurrencyCode; quote: CurrencyCode; status: 'ready'; rate: ReferenceRate };
type QuoteMap = Partial<Record<CurrencyCode, QuoteState>>;
type RequestState = { key: string; results: QuoteMap };

/** Shared focus-scoped lookup for a saved list or a single detail. No polling or persistent cache. */
export function useReferenceRates(bases: readonly CurrencyCode[], quote: CurrencyCode): QuoteMap {
  const [state, setState] = useState<RequestState | null>(null);
  const baseKey = [...new Set(bases)].filter((base) => isCurrencyCode(base) && base !== quote).join(',');
  const key = quote + '/' + baseKey;
  useFocusEffect(useCallback(() => {
    const selected = baseKey.split(',').filter(isCurrencyCode);
    if (!selected.length) { setState(null); return; }
    const controller = new AbortController();
    const initial: QuoteMap = {};
    for (const base of selected) initial[base] = { base, quote, status: 'loading', rate: null };
    setState({ key, results: initial });

    function publish(result: QuoteState) {
      if (controller.signal.aborted) return;
      setState((current) => !controller.signal.aborted && current?.key === key
        ? { key, results: { ...current.results, [result.base]: result } } : current);
    }

    for (const base of selected) {
      void getReferenceRate(base, quote, controller.signal).then(
        (rate) => publish({ base, quote, status: 'ready', rate }),
        () => publish({ base, quote, status: 'unavailable', rate: null }),
      );
    }
    return () => { controller.abort(); };
  }, [baseKey, key, quote]));
  return state?.key === key ? state.results : {};
}

export function useReferenceRate(base: CurrencyCode | null, quote: CurrencyCode) {
  const results = useReferenceRates(base ? [base] : [], quote);
  return base ? results[base] ?? null : null;
}
