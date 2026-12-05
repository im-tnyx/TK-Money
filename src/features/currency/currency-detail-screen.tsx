import type { ReactNode } from 'react';
import { SettingsScaffold } from '../settings/settings-scaffold';
import { CurrencyDisplaySettings } from './currency-display-settings';
import { CurrencyMessage, CurrencyPreview, CurrencyStatus } from './currency-ui';
import type { useCurrencyDetail } from './use-currency-detail';

export function CurrencyDetailScreen({ title, goBack, isReady, disabled, status, detailCode, label, preview, rows, active, onRemove, overlay }: ReturnType<typeof useCurrencyDetail>['screenProps'] & { overlay: ReactNode }) {
  return <SettingsScaffold title={title} onBack={goBack} overlay={overlay}
    rightAction={isReady && detailCode ? {
      label: 'Remove Currency', icon: 'delete', accessibilityLabel: 'Remove ' + detailCode + ' currency',
      disabled, onPress: onRemove,
    } : undefined}>
    {isReady && (detailCode ? <>
      <CurrencyPreview label={label} preview={preview} />
      <CurrencyDisplaySettings rows={rows} active={active} disabled={disabled} />
    </> : <CurrencyMessage message="This Sub Currency is not saved or the route is invalid." action="Go back" onPress={goBack} />)}
    <CurrencyStatus {...status} />
  </SettingsScaffold>;
}
