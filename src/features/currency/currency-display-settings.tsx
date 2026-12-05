import { CurrencyCard, CurrencyHeading, CurrencyRow } from './currency-ui';
export type CurrencyDisplayRow = {
  key: 'position' | 'decimals' | 'grouping';
  label: string;
  value: string;
  onPress: () => void;
};
export function CurrencyDisplaySettings({ rows, active, disabled }: {
  rows: readonly CurrencyDisplayRow[]; active: string | null; disabled: boolean;
}) {
  return <>
    <CurrencyHeading>Display Settings</CurrencyHeading>
    <CurrencyCard>
      {rows.map(({ key, label, value, onPress }, index) =>
        <CurrencyRow key={key} label={label} value={value} onPress={onPress}
          disabled={disabled} expanded={active === key} dropdown separator={index > 0} />)}
    </CurrencyCard>
  </>;
}
