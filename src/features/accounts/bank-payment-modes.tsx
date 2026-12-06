import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { settingsRow, surfaceShape, topBar, typographyTokens } from '../../shared/theme/tokens';
import { SurfaceBackground } from '../../shared/ui/surface-background';
import { BANK_MODE_NAME_MAX_LENGTH, type BankModeKind } from './bank-payment-mode-draft';
import type { useAddAccount } from './use-add-account';

type ViewModel = ReturnType<typeof useAddAccount>;
type ModeListProps = NonNullable<ViewModel['bankModes']>;
type ModeEditorProps = NonNullable<ViewModel['modeEditor']>;

const iconPaths: Record<BankModeKind | 'link' | 'edit' | 'remove', string> = {
  debitCard: 'M3 5 H21 V19 H3 Z M3 10 H21 M6 15 H11',
  upi: 'M7 3 H17 V21 H7 Z M10 17 H14 M10 7 L14 10 L10 13',
  cheque: 'M3 6 H21 V18 H3 Z M6 10 H18 M6 14 H12 M15 14 H18',
  internetBanking: 'M3 10 L12 3 L21 10 Z M5 11 V19 M10 11 V19 M14 11 V19 M19 11 V19 M3 21 H21',
  link: 'M10 7 H7 A5 5 0 0 0 7 17 H10 M14 7 H17 A5 5 0 0 1 17 17 H14 M8 12 H16',
  edit: 'M4 16 L3 21 L8 20 L21 7 L17 3 Z M14 6 L18 10',
  remove: 'M4 6 H20 M9 6 V3 H15 V6 M6 6 L7 21 H17 L18 6 M10 10 V17 M14 10 V17',
};

function ModeIcon({ name, size = 20, color }: { name: keyof typeof iconPaths; size?: number; color: string }) {
  return <Svg accessible={false} width={size} height={size} viewBox="0 0 24 24">
    <Path d={iconPaths[name]} fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}

function RowAction({ icon, label, disabled, onPress }: { icon: 'edit' | 'remove'; label: string; disabled: boolean; onPress: () => void }) {
  const { colors } = useAppTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
    disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.actionTouch, (pressed || disabled) && styles.muted]}>
    <View style={[styles.actionCircle, { borderColor: colors.backButtonBorder }]}>
      <SurfaceBackground />
      <ModeIcon name={icon} color={icon === 'remove' ? colors.destructive : colors.textPrimary} size={18} />
    </View>
  </Pressable>;
}

export function BankPaymentModes({ canAdd, limitReached, disabled, onAdd, rows }: ModeListProps) {
  const { colors, fontStyle } = useAppTheme();
  return <View style={styles.section}>
    <View style={styles.header}>
      <Text accessibilityRole="header" style={[styles.headerLabel, typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }]}>Linked Payment Modes</Text>
      <Pressable accessibilityRole="button" accessibilityLabel="Add Payment Mode" accessibilityState={{ disabled: !canAdd }}
        disabled={!canAdd} onPress={onAdd} style={({ pressed }) => [styles.addTouch, (pressed || !canAdd) && styles.muted]}>
        <View style={[styles.addPill, { borderColor: colors.backButtonBorder }]}>
          <SurfaceBackground />
          <Text style={[typographyTokens.secondary, fontStyle('600'), { color: colors.accent }]}>+ Add</Text>
        </View>
      </Pressable>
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

export function BankModeEditor({ name, disabled, canApply, choices, onName, onApply }: ModeEditorProps) {
  const { colors, fontStyle } = useAppTheme();
  return <View style={styles.editor}>
    <TextInput accessibilityLabel="Payment Mode Name" accessibilityState={{ disabled }} editable={!disabled}
      value={name} onChangeText={onName} maxLength={BANK_MODE_NAME_MAX_LENGTH}
      placeholder="Payment Mode Name" placeholderTextColor={colors.textSecondary}
      style={[styles.nameInput, typographyTokens.body, fontStyle('400'), { color: colors.textPrimary, borderColor: colors.surfaceBorder }]} />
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
    <Pressable accessibilityRole="button" accessibilityLabel="Apply Payment Mode" accessibilityState={{ disabled: !canApply }}
      disabled={!canApply} onPress={onApply} style={({ pressed }) => [styles.apply, { borderColor: colors.backButtonBorder }, (pressed || !canApply) && styles.muted]}>
      <SurfaceBackground />
      <Text style={[typographyTokens.button, fontStyle('600'), { color: colors.accent }]}>Apply</Text>
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: 8, paddingTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: settingsRow.columnGap },
  headerLabel: { flex: 1 },
  addTouch: { minHeight: 44, justifyContent: 'center' },
  addPill: { minHeight: 32, paddingHorizontal: 12, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', justifyContent: 'center' },
  empty: { paddingVertical: 24, alignItems: 'center', gap: 8 },
  row: { minHeight: settingsRow.minHeight, flexDirection: 'row', alignItems: 'center' },
  rowIdentity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: settingsRow.columnGap },
  rowText: { flex: 1, gap: settingsRow.compactLabelGap },
  actionTouch: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  actionCircle: { width: topBar.backButtonSize, height: topBar.backButtonSize, borderRadius: topBar.backButtonSize / 2, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  editor: { gap: 12, paddingBottom: 8 },
  nameInput: { minHeight: 48, paddingHorizontal: 12, borderWidth: 1, borderRadius: 12 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choiceTouch: { minHeight: 44, justifyContent: 'center' },
  choicePill: { minHeight: 32, borderRadius: 16, borderWidth: 1, paddingHorizontal: 10, justifyContent: 'center' },
  apply: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: surfaceShape.cornerRadius, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  muted: { opacity: 0.55 },
});
