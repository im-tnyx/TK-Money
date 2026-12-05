import type { ReactNode } from 'react';
import { SettingsScaffold } from '../settings/settings-scaffold';
import { CurrencyCard, CurrencyHeading, CurrencyMessage, CurrencyRow, CurrencyStatus } from './currency-ui';
import type { useSubCurrency } from './use-sub-currency';

export function SubCurrencyScreen({ title, goBack, onAdd, canAdd, isReady, disabled, status, currentMain, subCurrencies, overlay }: ReturnType<typeof useSubCurrency>['screenProps'] & { overlay: ReactNode }) {
  return <SettingsScaffold title={title} onBack={goBack} overlay={overlay}
    rightAction={{ label: '+', accessibilityLabel: 'Add Sub Currency', disabled: !canAdd, onPress: onAdd }}>
    {isReady && <>
      <CurrencyHeading>Main Currency</CurrencyHeading>
      <CurrencyCard><CurrencyRow symbol={currentMain.symbol} label={currentMain.code} subtitle={currentMain.name} /></CurrencyCard>
      <CurrencyHeading>Sub Currencies</CurrencyHeading>
      {subCurrencies.length === 0 ? <CurrencyCard><CurrencyRow label="None" subtitle="Use Add to select an optional Sub Currency." /></CurrencyCard> :
        <CurrencyCard>{subCurrencies.map(({ code, name, symbol, onPress }, index) => <CurrencyRow key={code} label={code} subtitle={name} symbol={symbol}
          onPress={onPress} disabled={disabled} separator={index > 0} />)}</CurrencyCard>}
      {!canAdd && !disabled && <CurrencyMessage message="All available Sub Currencies have been added." />}
    </>}
    <CurrencyStatus {...status} />
  </SettingsScaffold>;
}
