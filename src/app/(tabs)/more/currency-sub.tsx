import { SubCurrencyScreen } from '../../../features/currency/sub-currency-screen';
import { useSubCurrency } from '../../../features/currency/use-sub-currency';
import { CurrencyOptionSheet } from '../../../features/currency/currency-option-sheet';

export default function SubCurrencyRoute() {
  const { screenProps, sheet } = useSubCurrency();
  return <SubCurrencyScreen {...screenProps} overlay={<CurrencyOptionSheet sheet={sheet} />} />;
}
