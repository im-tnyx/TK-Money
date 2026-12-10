import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, spacing, typographyTokens } from '../../shared/theme/tokens';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { Button } from '../../shared/ui/button';
import { Card } from '../../shared/ui/card';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import { SelectionRow } from '../../shared/ui/selection-row';
import { CALENDAR_MONTHS } from './calendar-date-draft';
import type { AccountDetailModel, CreditCardCycleActivity } from './account-detail-model';

function cycleLabel(cycle: CreditCardCycleActivity): string {
  const label = (date: string) => String(Number(date.slice(8))) + ' ' + CALENDAR_MONTHS[Number(date.slice(5, 7)) - 1].slice(0, 3);
  return label(cycle.start) + (cycle.start.slice(0, 4) === cycle.end.slice(0, 4) ? '' : ' ' + cycle.start.slice(0, 4)) +
    ' – ' + label(cycle.end) + ' ' + cycle.end.slice(0, 4);
}

/** Local read-only selection, scoped by stable account and admitted cycle end. */
export function useCardBillingSelection(model: AccountDetailModel | null) {
  const [selection, setSelection] = useState<{ accountId: string; end: string } | null>(null);
  const cycles = model?.cardBillingCycles;
  const cycle = (selection && selection.accountId === model?.accountId ? cycles?.find(item => item.end === selection.end) : undefined) ?? cycles?.[0];
  return { cycle, select: (end: string) => {
    if (model && cycles?.some(item => item.end === end)) setSelection({ accountId: model.accountId, end });
  } };
}

export function CreditCardBillingSelector({ cycles, selected, onSelect, reduceMotion }: {
  cycles?: readonly CreditCardCycleActivity[]; selected?: CreditCardCycleActivity; onSelect: (end: string) => void; reduceMotion: boolean;
}) {
  const { colors, fontStyle } = useAppTheme();
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(0);
  const pageSize = 12;
  const currentEnd = cycles?.[0]?.end ?? '';
  const pageCount = Math.max(1, Math.ceil((cycles?.length ?? 0) / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const caption = [typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }];
  return <>
    <View style={styles.row}>
      <Text accessibilityRole="header" style={[typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }, styles.label]}>Billing Cycle</Text>
      <Button label={selected ? cycleLabel(selected) : 'Unavailable'} variant="ghost" size="xs" disabled={!selected}
        iconPosition="end" icon={({ color, size }) => <MaterialSymbol name="arrow_drop_down" color={color} size={size} />}
        onPress={() => { setPage(0); setOpen(true); }} />
    </View>
    {!selected && <Text style={caption}>Billing cycle unavailable. Showing all recorded movements.</Text>}
    <BottomSheet visible={open && !!selected} contentMounted={open && !!selected} title="Billing Cycle" backdropLabel="Close billing cycle selector"
      dismissAccessibilityLabel="Close billing cycle selector" onDismiss={() => setOpen(false)} reduceMotion={reduceMotion}>
      <Text style={caption}>Configured date ranges for recorded activity, not verified issuer statements.</Text>
      {cycles?.slice(currentPage * pageSize, (currentPage + 1) * pageSize).map(item => <Card key={item.end} border="outline">
        <SelectionRow label={cycleLabel(item)} subtitle={item.current ? 'Current Cycle' : item.end < currentEnd ? 'Previous Cycle' : 'Recorded Cycle'}
          accessibilityLabel={cycleLabel(item) + (item.end === selected?.end ? ', selected' : '')}
          showChevron={false} onPress={() => { onSelect(item.end); setOpen(false); }}
          trailing={<MaterialSymbol name={item.end === selected?.end ? 'radio_button_checked' : 'radio_button_unchecked'}
            size={accountFormTokens.leading.iconSize} color={item.end === selected?.end ? colors.accent : colors.textSecondary} />} />
      </Card>)}
      {pageCount > 1 && <View style={styles.row}>
        <Button label="Previous" variant="outline" size="sm" disabled={currentPage === 0} onPress={() => setPage(currentPage - 1)} />
        <Text style={caption}>{'Page ' + (currentPage + 1) + ' of ' + pageCount}</Text>
        <Button label="Next" variant="outline" size="sm" disabled={currentPage + 1 >= pageCount} onPress={() => setPage(currentPage + 1)} />
      </View>}
    </BottomSheet>
  </>;
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  label: { flex: 1, minWidth: 0 },
});
