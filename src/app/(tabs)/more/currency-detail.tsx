import { CurrencyDetailScreen } from '../../../features/currency/currency-detail-screen';
import { useCurrencyDetail } from '../../../features/currency/use-currency-detail';
import { CurrencyOptionSheet } from '../../../features/currency/currency-option-sheet';

export default function CurrencyDetailRoute() {
  const { screenProps, sheet } = useCurrencyDetail();
  return <CurrencyDetailScreen {...screenProps} overlay={<CurrencyOptionSheet sheet={sheet} />} />;
}
