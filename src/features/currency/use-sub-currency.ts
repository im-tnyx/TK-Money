import { currencyReferenceSymbol } from '../../shared/currency/currency-catalog';
import { useCurrencyPreferences } from '../../shared/currency/currency-provider';
import { formatCurrencyReferenceRow } from '../../shared/currency/currency-formatter';
import { useCurrencySettings } from './use-currency-settings';
import { useReferenceRates } from './use-reference-rate';

export function useSubCurrency() {
  const view = useCurrencySettings('sub');
  const { preferences } = useCurrencyPreferences();
  const { mainCode, mainDisplay, subCodes } = preferences;
  const quotes = useReferenceRates(view.screenProps.isReady ? subCodes : [], mainCode);
  const subCurrencies = view.screenProps.subCurrencies.map((item) => {
    const result = quotes[item.code];
    const rate = result?.status === 'ready' ? result.rate : null;
    const caption = item.code + ' · ' + item.name + ' (' + currencyReferenceSymbol(item.code) + ')';
    return {
      ...item,
      referenceLabel: formatCurrencyReferenceRow(item.code, mainCode, mainDisplay, rate?.rate ?? null, result?.status !== 'unavailable'),
      referenceSubtitle: caption + (rate ? ' · ' + rate.date : result?.status === 'unavailable' ? ' · Rate unavailable' : ' · Loading rate…'),
    };
  });
  return {
    ...view,
    screenProps: {
      ...view.screenProps,
      subCurrencies,
      hasReferenceRates: subCurrencies.some(({ code }) => quotes[code]?.status === 'ready'),
    },
  };
}
