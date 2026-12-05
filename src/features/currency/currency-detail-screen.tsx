import type { ReactNode } from 'react';
import { SETTINGS_ELASTIC_PULL_CAPTURE_DISTANCE } from '../settings/android-elastic-pull';
import { SettingsScaffold } from '../settings/settings-scaffold';
import { CurrencyDisplaySettings } from './currency-display-settings';
import { CurrencyMessage, CurrencyReferencePreview, CurrencyStatus } from './currency-ui';
import type { useCurrencyDetail } from './use-currency-detail';

export function CurrencyDetailScreen({ title, goBack, isReady, disabled, status, detailCode, label, preview, mainCode, mainPreview, referenceStatus, rows, active, onRemove, overlay }: ReturnType<typeof useCurrencyDetail>['screenProps'] & { overlay: ReactNode }) {
  return <SettingsScaffold title={title} onBack={goBack} overlay={overlay} elasticPullCaptureDistance={SETTINGS_ELASTIC_PULL_CAPTURE_DISTANCE.currency}
    rightAction={isReady && detailCode ? {
      label: 'Remove Currency', icon: 'delete', accessibilityLabel: 'Remove ' + detailCode + ' currency',
      disabled, onPress: onRemove,
    } : undefined}>
    {isReady && (detailCode ? <>
      <CurrencyReferencePreview label={label} preview={preview} mainCode={mainCode} mainPreview={mainPreview} referenceStatus={referenceStatus} />
      <CurrencyDisplaySettings rows={rows} active={active} disabled={disabled} />
    </> : <CurrencyMessage message="This Sub Currency is not saved or the route is invalid." action="Go back" onPress={goBack} />)}
    <CurrencyStatus {...status} />
  </SettingsScaffold>;
}
