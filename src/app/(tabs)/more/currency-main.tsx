import { MainCurrencyScreen } from '../../../features/currency/main-currency-screen';
import { useMainCurrency } from '../../../features/currency/use-main-currency';
import { CurrencyOptionSheet } from '../../../features/currency/currency-option-sheet';

export default function MainCurrencyRoute() {
  const { screenProps, sheet } = useMainCurrency();
  return <MainCurrencyScreen {...screenProps} overlay={<CurrencyOptionSheet sheet={sheet} />} />;
}
