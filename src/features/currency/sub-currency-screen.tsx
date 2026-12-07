import type { ReactNode } from 'react';
import { View } from 'react-native';
import { swipeAction } from '../../shared/theme/tokens';
import { SwipeDeleteRow } from '../../shared/ui/swipe-delete-row';
import { SETTINGS_ELASTIC_PULL_CAPTURE_DISTANCE } from '../settings/android-elastic-pull';
import { SettingsScaffold } from '../settings/settings-scaffold';
import { Card } from '../../shared/ui/card';
import { SelectionRow } from '../../shared/ui/selection-row';
import { CurrencyHeading, CurrencyMessage, CurrencyStatus } from './currency-ui';
import type { useSubCurrency } from './use-sub-currency';

export function SubCurrencyScreen({ title, goBack, onAdd, canAdd, subCurrencyLimitMessage, isReady, disabled, status, removeError, currentMain, subCurrencies, hasReferenceRates, onOutsideTouch, onScrollBeginDrag, overlay }: ReturnType<typeof useSubCurrency>['screenProps'] & { overlay: ReactNode }) {
  return <SettingsScaffold title={title} onBack={goBack} overlay={overlay} elasticPullCaptureDistance={SETTINGS_ELASTIC_PULL_CAPTURE_DISTANCE.currency}
    onContentTouchStart={onOutsideTouch} onScrollBeginDrag={onScrollBeginDrag}
    rightAction={{ label: '+', icon: 'add', accessibilityLabel: 'Add Sub Currency', disabled: !canAdd, onPress: onAdd }}>
    {isReady && <>
      <CurrencyHeading>Main Currency</CurrencyHeading>
      <Card><SelectionRow compact symbol={currentMain.symbol} label={currentMain.code} subtitle={currentMain.name} /></Card>
      {subCurrencies.length > 0 && <>
        <CurrencyHeading>Sub Currencies</CurrencyHeading>
        <View style={{ gap: swipeAction.cardGap }}>{subCurrencies.map(({ code, referenceLabel, referenceSubtitle, onPress, swipeOpen, swipeDisabled, actionPending, onRevealStart, onActionThreshold, onRevealEnd, onRowTouchStart, deleteLabel, onDelete }) =>
          <SwipeDeleteRow key={code} open={swipeOpen} disabled={swipeDisabled} completeActionOnRelease actionPending={actionPending} onRevealStart={onRevealStart} onActionThreshold={onActionThreshold} onRevealEnd={onRevealEnd}
            onRowTouchStart={onRowTouchStart} deleteLabel={deleteLabel} onDelete={onDelete}>
            <Card><SelectionRow label={referenceLabel} subtitle={referenceSubtitle}
              financialLabel compact onPress={onPress} disabled={swipeDisabled} onDelete={onDelete} deleteLabel={deleteLabel} /></Card>
          </SwipeDeleteRow>)}</View>
        {hasReferenceRates && <CurrencyMessage message="Reference rates · Frankfurter" />}
      </>}
      {!canAdd && !disabled && <CurrencyMessage message={subCurrencyLimitMessage} />}
    </>}
    {removeError && <CurrencyMessage message={removeError} />}
    <CurrencyStatus {...status} />
  </SettingsScaffold>;
}
