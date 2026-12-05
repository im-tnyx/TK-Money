import type { ReactNode } from 'react';
import { SETTINGS_ELASTIC_PULL_CAPTURE_DISTANCE } from '../settings/android-elastic-pull';
import { SettingsScaffold } from '../settings/settings-scaffold';
import { CurrencyDisplaySettings } from './currency-display-settings';
import { CurrencyPreview, CurrencyStatus } from './currency-ui';
import type { useMainCurrency } from './use-main-currency';

export function MainCurrencyScreen({ title, goBack, onChange, disabled, isReady, status, label, preview, rows, active, overlay }: ReturnType<typeof useMainCurrency>['screenProps'] & { overlay: ReactNode }) {
  return <SettingsScaffold title={title} onBack={goBack} overlay={overlay} elasticPullCaptureDistance={SETTINGS_ELASTIC_PULL_CAPTURE_DISTANCE.currency}
    rightAction={{ label: 'Change', accessibilityLabel: 'Change Main Currency', disabled, onPress: onChange }}>
    {isReady && <>
      <CurrencyPreview label={label} preview={preview} />
      <CurrencyDisplaySettings rows={rows} active={active} disabled={disabled} />
    </>}
    <CurrencyStatus {...status} />
  </SettingsScaffold>;
}
