import { useAccountEntryNavigation } from './use-account-entry-navigation';

export function useAccountTab() {
  const { onAdd } = useAccountEntryNavigation();
  return { onAdd };
}
