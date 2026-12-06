import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, buttonTokens, selectionRowTokens, settingsRow, typographyTokens } from '../../shared/theme/tokens';
import { InputField } from '../../shared/ui/input-field';
import { Button } from '../../shared/ui/button';
import { MaterialSymbol } from '../../shared/ui/material-symbol';
import { BANK_MODE_NAME_MAX_LENGTH, type BankModeKind } from './bank-payment-mode-draft';
import type { useAddAccount } from './use-add-account';

type ViewModel = ReturnType<typeof useAddAccount>;
type ModeListProps = NonNullable<ViewModel['bankModes']>;
type ModeEditorProps = NonNullable<ViewModel['modeEditor']>;

const iconPaths: Record<Exclude<BankModeKind, 'upi' | 'debitCard' | 'internetBanking'> | 'edit' | 'remove', string> = {
  cheque: 'M3 6 H21 V18 H3 Z M6 10 H18 M6 14 H12 M15 14 H18',
  edit: 'M4 16 L3 21 L8 20 L21 7 L17 3 Z M14 6 L18 10',
  remove: 'M4 6 H20 M9 6 V3 H15 V6 M6 6 L7 21 H17 L18 6 M10 10 V17 M14 10 V17',
};

function ModeIcon({ name, size = 20, color }: { name: BankModeKind | 'link' | 'edit' | 'remove'; size?: number; color: string }) {
  if (name === 'upi') return <MaterialSymbol name="qr_code_2" size={accountFormTokens.leading.iconSize} color={color} />;
  if (name === 'internetBanking') return <MaterialSymbol name="public" size={accountFormTokens.leading.iconSize} color={color} />;
  if (name === 'debitCard') return <MaterialSymbol name="credit_card" size={accountFormTokens.leading.iconSize} color={color} />;
  if (name === 'link') return <MaterialSymbol name="add_link" size={size} color={color} />;
  return <Svg accessible={false} width={size} height={size} viewBox="0 0 24 24">
    <Path d={iconPaths[name]} fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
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
      <Button label="+ Add" accessibilityLabel="Add Payment Mode" variant="outline" size="sm" disabled={!canAdd} onPress={onAdd} />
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
      placeholder="Payment Mode Name" />
    <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>Use a nickname only. Do not enter card numbers, UPI IDs, PINs or credentials.</Text>
    <Text accessibilityRole="header" style={[typographyTokens.secondary, fontStyle('600'), { color: colors.textPrimary }]}>Payment Mode Type</Text>
    <View style={styles.choices}>
      {choices.map(({ kind, label, limit, selected, disabled: choiceDisabled, onSelect }) =>
        <Pressable key={kind} accessibilityRole="radio" accessibilityLabel={label + ', maximum ' + limit}
          accessibilityState={{ checked: selected, disabled: choiceDisabled }} disabled={choiceDisabled}
          onPress={onSelect} style={({ pressed }) => [styles.choiceTouch, (pressed || choiceDisabled) && styles.muted]}>
          <View style={[styles.choicePill, { borderColor: selected ? colors.accent : colors.surfaceBorder }]}>
            <Text style={[typographyTokens.secondary, fontStyle('400'), { color: selected ? colors.accent : colors.textPrimary }]}>{label}</Text>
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
  editor: { gap: accountFormTokens.sectionGap },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceTouch: { minHeight: accountFormTokens.touchSize, justifyContent: 'center' },
  choicePill: { minHeight: buttonTokens.sizes.sm.visualHeight, borderRadius: buttonTokens.radius, borderWidth: 1, paddingHorizontal: 10, justifyContent: 'center' },
  muted: { opacity: selectionRowTokens.dimOpacity },
});
