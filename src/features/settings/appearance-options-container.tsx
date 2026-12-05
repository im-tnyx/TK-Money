import { AppearanceOptions } from './appearance-options';
import type { PreferenceGroupName } from './settings-types';
import { useAppearanceOptions } from './use-appearance-options';

export function AppearanceOptionsContainer({ group }: { group: PreferenceGroupName }) {
  const view = useAppearanceOptions(group);
  return <AppearanceOptions {...view} />;
}
