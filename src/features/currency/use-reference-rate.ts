import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { getReferenceRate, type ReferenceRate } from '../../data/market/fx-reference-rates';
import type { CurrencyCode } from '../../shared/currency/currency-catalog';

type QuoteState = { base: CurrencyCode; quote: CurrencyCode; status: 'loading' | 'unavailable'; rate: null } |
  { base: CurrencyCode; quote: CurrencyCode; status: 'ready'; rate: ReferenceRate };

/** Fetch once per valid focused pair. Abort on blur/change; no polling or persistent cache. */
export function useReferenceRate(base: CurrencyCode | null, quote: CurrencyCode) {
  const [state, setState] = useState<QuoteState | null>(null);
  useFocusEffect(useCallback(() => {
    if (!base || base === quote) { setState(null); return; }
    const controller = new AbortController();
    setState({ base, quote, status: 'loading', rate: null });
    void getReferenceRate(base, quote, controller.signal).then((rate) => {
      if (!controller.signal.aborted) setState({ base, quote, status: 'ready', rate });
    }, () => {
      if (!controller.signal.aborted) setState({ base, quote, status: 'unavailable', rate: null });
    });
    return () => { controller.abort(); };
  }, [base, quote]));
  return state && state.base === base && state.quote === quote ? state : null;
}
