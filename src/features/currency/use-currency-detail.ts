import { useLocalSearchParams } from 'expo-router';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { formatCurrencyReferencePreview } from '../../shared/currency/currency-formatter';
import { useCurrencySettings } from './use-currency-settings';
import { useReferenceRate } from './use-reference-rate';

export function useCurrencyDetail() {
  const { code } = useLocalSearchParams();
  const view = useCurrencySettings('detail', code);
  const { preferences } = useCurrencyPreferences();
  const { mainCode, mainDisplay } = preferences;
  const base = view.screenProps.isReady ? view.screenProps.detailCode : null;
  const quote = useReferenceRate(base, mainCode);
  const rate = quote?.status === 'ready' ? quote.rate : null;
  return {
    ...view,
    screenProps: {
      ...view.screenProps,
      mainCode,
      mainPreview: rate ? formatCurrencyReferencePreview(mainCode, mainDisplay, rate.rate) : null,
      referenceStatus: rate ? 'Reference rate · Frankfurter · ' + rate.date
        : quote?.status === 'unavailable' ? 'Rate unavailable. Reopen to retry.' : 'Loading reference rate…',
    },
  };
}
