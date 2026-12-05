import { useLocalSearchParams } from 'expo-router';
import { useCurrencySettings } from './use-currency-settings';
export function useCurrencyDetail() {
  const { code } = useLocalSearchParams();
  return useCurrencySettings('detail', code);
}
