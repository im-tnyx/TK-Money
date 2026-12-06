import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, buttonTokens, selectionRowTokens, settingsRow, typographyTokens } from '../../shared/theme/tokens';
import { InputField } from '../../shared/ui/input-field';
import { Button } from '../../shared/ui/button';
import { MaterialSymbol, type LightMaterialSymbolName } from '../../shared/ui/material-symbol';
import { BANK_MODE_NAME_MAX_LENGTH, type BankModeKind } from './bank-payment-mode-draft';
import type { useAddAccount } from './use-add-account';

type ViewModel = ReturnType<typeof useAddAccount>;
type ModeListProps = NonNullable<ViewModel['bankModes']>;
type ModeEditorProps = NonNullable<ViewModel['modeEditor']>;

// Exhaustive kind mapping: a new payment mode must choose a weight-200 glyph.
const paymentModeSymbols = {
  upi: 'qr_code_2', internetBanking: 'public', debitCard: 'credit_card', cheque: 'checkbook',
} as const satisfies Record<BankModeKind, LightMaterialSymbolName>;
// Compact visual labels; the full catalog name remains in accessibility and saved rows.
const compactModeLabels = { debitCard: 'Debit Card', upi: 'UPI', cheque: 'Cheque', internetBanking: 'Net Banking' } as const satisfies Record<BankModeKind, string>;
const actionSymbols = { link: 'add_link', edit: 'edit', remove: 'delete' } as const satisfies Record<'link' | 'edit' | 'remove', LightMaterialSymbolName>;

function ModeIcon({ name, size = accountFormTokens.leading.iconSize, color }: { name: BankModeKind | 'link' | 'edit' | 'remove'; size?: number; color: string }) {
  const symbol = name === 'link' || name === 'edit' || name === 'remove' ? actionSymbols[name] : paymentModeSymbols[name];
  return <MaterialSymbol name={symbol} size={size} color={color} />;
}

function RowAction({ icon, label, disabled, onPress }: { icon: 'edit' | 'remove'; label: string; disabled: boolean; onPress: () => void }) {
  return <Button iconOnly icon={({ color, size }) => <ModeIcon name={icon} color={color} size={size} />}
    accessibilityLabel={label} variant="outline" tone={icon === 'remove' ? 'destructive' : 'neutral'} size="sm" disabled={disabled} onPress={onPress} />;
}

export function BankPaymentModes({ canAdd, limitReached, disabled, onAdd, rows }: ModeListProps) {
  const { colors, fontStyle } = useAppTheme();
  return <View style={styles.section}>
    <View style={styles.header}>
      <Text accessibilityRole="header" style={[styles.headerLabel, typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }]}>Linked Payment Modes</Text>
      <Button label="Add" icon={({ color, size }) => <MaterialSymbol name="add" size={size} color={color} />} accessibilityLabel="Add Payment Mode" variant="outline" size="xs" disabled={!canAdd} onPress={onAdd} />
    </View>
    {limitReached && <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>Payment mode limit reached.</Text>}
    {rows.length === 0 ? <View style={styles.empty}>
      <ModeIcon name="link" size={48} color={colors.textSecondary} />
      <Text style={[typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textSecondary, textAlign: 'center' }]}>No linked payment modes</Text>
      <Text style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary, textAlign: 'center' }]}>Add a named payment mode for this bank account.</Text>
    </View> : rows.map(({ id, name, kind, label, onEdit, onRemove }) =>
      <View key={id} style={styles.row}>
        <View accessible accessibilityLabel={name + ', ' + label} style={styles.rowIdentity}>
          <ModeIcon name={kind} color={colors.textPrimary} />
          <View style={styles.rowText}>
            <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>{name}</Text>
            <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>{label}</Text>
          </View>
        </View>
        <RowAction icon="edit" label={'Edit ' + name} disabled={disabled} onPress={onEdit} />
        <RowAction icon="remove" label={'Remove ' + name} disabled={disabled} onPress={onRemove} />
      </View>)}
  </View>;
}

export function BankModeEditor({ name, disabled, choices, onName }: ModeEditorProps) {
  const { colors, fontStyle } = useAppTheme();
  return <View style={styles.editor}>
    <InputField accessibilityLabel="Payment Mode Name" disabled={disabled} variant="outline" padding="inset"
      value={name} onChangeText={onName} maxLength={BANK_MODE_NAME_MAX_LENGTH}
      placeholder="Nickname only (no credentials)"
      accessibilityHint="Do not enter card numbers, UPI IDs, PINs or credentials." />
    <View style={styles.choices}>
      {choices.map(({ kind, label, limit, selected, disabled: choiceDisabled, onSelect }) =>
        <Pressable key={kind} accessibilityRole="radio" accessibilityLabel={label + ', maximum ' + limit}
          accessibilityState={{ checked: selected, disabled: choiceDisabled }} disabled={choiceDisabled}
          onPress={onSelect} style={({ pressed }) => [styles.choiceTouch, { flexGrow: accountFormTokens.paymentMode.choiceFlex[kind] }, (pressed || choiceDisabled) && styles.muted]}>
          <View style={[styles.choicePill, { borderColor: selected ? colors.accent : colors.surfaceBorder }]}>
            <ModeIcon name={kind} size={accountFormTokens.paymentMode.choiceIconSize} color={selected ? colors.accent : colors.textPrimary} />
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={accountFormTokens.paymentMode.choiceLabelMinimumFontScale}
              style={[styles.choiceLabel, typographyTokens.caption, fontStyle('400'), { color: selected ? colors.accent : colors.textPrimary }]}>{compactModeLabels[kind]}</Text>
          </View>
        </Pressable>)}
    </View>
  </View>;
}

export function BankModeFooter({ canApply, onApply }: Pick<ModeEditorProps, 'canApply' | 'onApply'>) {
  return <Button label="Apply" accessibilityLabel="Apply Payment Mode" variant="filled" size="lg" width="full" disabled={!canApply} onPress={onApply} />;
}

const styles = StyleSheet.create({
  section: { gap: 8, paddingTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: settingsRow.columnGap },
  headerLabel: { flex: 1 },
  empty: { paddingVertical: 24, alignItems: 'center', gap: 8 },
  row: { minHeight: settingsRow.minHeight, flexDirection: 'row', alignItems: 'center' },
  rowIdentity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: settingsRow.columnGap },
  rowText: { flex: 1, gap: settingsRow.compactLabelGap },
  editor: { gap: accountFormTokens.paymentMode.editorGap },
  choices: { flexDirection: 'row', alignItems: 'stretch', gap: accountFormTokens.paymentMode.choiceGap },
  choiceTouch: { minHeight: accountFormTokens.touchSize, minWidth: accountFormTokens.touchSize, flexBasis: 0, flexShrink: 1, justifyContent: 'center' },
  choicePill: { flexDirection: 'row', alignItems: 'center', gap: accountFormTokens.paymentMode.choiceContentGap, minHeight: accountFormTokens.touchSize, borderRadius: buttonTokens.radius, borderWidth: 1, padding: accountFormTokens.paymentMode.choicePadding, justifyContent: 'center' },
  choiceLabel: { flex: 1, minWidth: 0, textAlign: 'center', includeFontPadding: false },
  muted: { opacity: selectionRowTokens.dimOpacity },
});
