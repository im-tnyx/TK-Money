import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { accountFormTokens, buttonTokens, iconTokens, selectionBorder, selectionRowTokens, settingsRow, surfaceShape, typographyTokens } from '../../shared/theme/tokens';
import { InputField } from '../../shared/ui/input-field';
import { Button } from '../../shared/ui/button';
import { MaterialSymbol, type LightMaterialSymbolName } from '../../shared/ui/material-symbol';
import { MaterialTabIcon } from '../../shared/ui/material-tab-icon';
import { SurfaceBackground } from '../../shared/ui/surface-background';
import { useAnchoredPopup } from '../../shared/ui/use-anchored-popup';
import { BANK_MODE_NAME_MAX_LENGTH, type BankModeKind } from './bank-payment-mode-draft';
import type { useAddAccount } from './use-add-account';

type ViewModel = ReturnType<typeof useAddAccount>;
type ModeListProps = NonNullable<ViewModel['bankModes']>;
type ModeEditorProps = NonNullable<ViewModel['modeEditor']>;

// Exhaustive kind mapping: a new payment mode must choose a weight-200 glyph.
const paymentModeSymbols = {
  upi: 'qr_code_2', internetBanking: 'public', debitCard: 'credit_card', cheque: 'checkbook',
} as const satisfies Record<BankModeKind, LightMaterialSymbolName>;
// Compact editor labels; the full catalog name remains in accessibility and draft metadata.
const compactModeLabels = { debitCard: 'Debit Card', upi: 'UPI', cheque: 'Cheque', internetBanking: 'Net Banking' } as const satisfies Record<BankModeKind, string>;
const actionSymbols = { link: 'add_link', edit: 'edit', remove: 'delete' } as const satisfies Record<'link' | 'edit' | 'remove', LightMaterialSymbolName>;

function ModeIcon({ name, size = accountFormTokens.leading.iconSize, color }: { name: BankModeKind | 'link' | 'edit' | 'remove'; size?: number; color: string }) {
  const symbol = name === 'link' || name === 'edit' || name === 'remove' ? actionSymbols[name] : paymentModeSymbols[name];
  return <MaterialSymbol name={symbol} size={size} color={color} />;
}

type ModeMenuProps = NonNullable<ViewModel['paymentMenu']>;

/** Screen-local popup layer, not a second native modal. Edit can open the existing editor atomically. */
export function BankPaymentModeMenu({ name, anchor, disabled, onDismiss, onEdit, onRemove }: ModeMenuProps) {
  const { colors, fontStyle, resolvedSurfaceStyle } = useAppTheme();
  const glass = resolvedSurfaceStyle === 'glass';
  const { overlayRef, onOverlayLayout, onCardLayout, cardStyle, ready } = useAnchoredPopup({
    anchor, maxWidth: accountFormTokens.paymentMode.menuCardMaxWidth,
    gap: accountFormTokens.paymentMode.menuAnchorGap, edge: accountFormTokens.paymentMode.menuEdgeGap, onDismiss,
  });
  return <View ref={overlayRef} collapsable={false} onLayout={onOverlayLayout} style={StyleSheet.absoluteFill} accessibilityViewIsModal onAccessibilityEscape={onDismiss}>
    <Pressable accessibilityRole="button" accessibilityLabel="Dismiss payment mode actions" onPress={onDismiss}
      style={[StyleSheet.absoluteFill, { backgroundColor: glass ? colors.sheetBackdropLiquid : colors.sheetBackdropSolid }]} />
    <View onLayout={onCardLayout} pointerEvents={ready ? 'auto' : 'none'}
      accessibilityElementsHidden={!ready} importantForAccessibility={ready ? 'auto' : 'no-hide-descendants'}
      style={[styles.menuCard, cardStyle, { borderColor: glass ? colors.surfaceLiquidBorder : colors.surfaceBorder }]}>
        {/* Mount native material only at the measured popup position, not the hidden initial origin. */}
        {ready && <SurfaceBackground variant="popup" />}
        {([{ label: 'Edit', icon: 'edit', onPress: onEdit }, { label: 'Delete', icon: 'remove', onPress: onRemove }] as const).map(action =>
          <Pressable key={action.icon} accessibilityRole="button" accessibilityLabel={action.label + ' ' + name}
            accessibilityState={{ disabled }} disabled={disabled} onPress={action.onPress}
            style={({ pressed }) => [styles.menuAction, (pressed || disabled) && styles.muted]}>
            <ModeIcon name={action.icon} color={action.icon === 'remove' ? colors.destructive : colors.textPrimary} />
            <Text style={[styles.menuLabel, typographyTokens.body, fontStyle('400'), { color: action.icon === 'remove' ? colors.destructive : colors.textPrimary }]}>{action.label}</Text>
          </Pressable>)}
    </View>
  </View>;
}

export function BankPaymentModes({ canAdd, limitReached, disabled, onAdd, rows }: ModeListProps) {
  const { colors, fontStyle } = useAppTheme();
  return <View style={styles.section}>
    <View style={styles.header}>
      <Text accessibilityRole="header" style={[styles.headerLabel, typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textPrimary }]}>Linked Payment Modes</Text>
      <Button label="Add" icon={({ color, size }) => <MaterialSymbol name="add" size={size} color={color} />} accessibilityLabel="Add Payment Mode" variant="outline" size="xs" width={accountFormTokens.paymentMode.addButtonWidth} disabled={!canAdd} onPress={onAdd} />
    </View>
    {limitReached && <Text style={[typographyTokens.caption, fontStyle('400'), { color: colors.textSecondary }]}>Payment mode limit reached.</Text>}
    {rows.length === 0 ? <View style={styles.empty}>
      <ModeIcon name="link" size={iconTokens.emptyState} color={colors.textSecondary} />
      <Text style={[typographyTokens.bodyEmphasis, fontStyle('600'), { color: colors.textSecondary, textAlign: 'center' }]}>No linked payment modes</Text>
      <Text style={[typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary, textAlign: 'center' }]}>Add a named payment mode for this bank account.</Text>
    </View> : rows.map(({ id, name, kind, label, menuExpanded, anchorRef, onOpenMenu }) =>
      <View key={id} style={styles.row}>
        <View accessible accessibilityLabel={name + ', ' + label} style={styles.rowIdentity}>
          <ModeIcon name={kind} color={colors.textPrimary} />
          <Text numberOfLines={1} ellipsizeMode="tail"
            style={[styles.rowText, typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>{name}</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={'Actions for ' + name}
          accessibilityState={{ expanded: menuExpanded, disabled }} disabled={disabled} onPress={onOpenMenu}
          style={({ pressed }) => [styles.menuTouch, (pressed || disabled) && styles.muted]}>
          <View ref={anchorRef} collapsable={false} style={[styles.menuShape, { borderColor: colors.surfaceBorder }]}>
            <MaterialTabIcon name="more_horiz" weight={200} size={accountFormTokens.paymentMode.menuIconSize} color={colors.textPrimary} />
          </View>
        </Pressable>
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
          <View style={[styles.choicePill, { borderColor: selected ? colors.accent : colors.surfaceBorder, borderWidth: selected ? selectionBorder.selected : selectionBorder.unselected }]}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={accountFormTokens.paymentMode.choiceLabelMinimumFontScale}
              style={[styles.choiceLabel, typographyTokens.secondary, fontStyle('400'), { color: selected ? colors.accent : colors.textPrimary }]}>{compactModeLabels[kind]}</Text>
          </View>
        </Pressable>)}
    </View>
  </View>;
}

export function BankModeFooter({ canApply, onApply }: Pick<ModeEditorProps, 'canApply' | 'onApply'>) {
  return <Button label="Apply" accessibilityLabel="Apply Payment Mode" variant="filled" size="lg" width="full" disabled={!canApply} onPress={onApply} />;
}

const styles = StyleSheet.create({
  section: { gap: accountFormTokens.paymentMode.listGap, paddingTop: accountFormTokens.rowGap },
  header: { flexDirection: 'row', alignItems: 'center', gap: settingsRow.columnGap },
  headerLabel: { flex: 1 },
  empty: { paddingVertical: 24, alignItems: 'center', gap: 8 },
  row: { minHeight: accountFormTokens.touchSize, flexDirection: 'row', alignItems: 'center' },
  rowIdentity: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: settingsRow.columnGap },
  rowText: { flex: 1, minWidth: 0 },
  menuTouch: { width: accountFormTokens.touchSize, minHeight: accountFormTokens.touchSize, alignItems: 'center', justifyContent: 'center' },
  menuShape: { width: accountFormTokens.paymentMode.menuVisualSize, height: accountFormTokens.paymentMode.menuVisualSize, borderRadius: buttonTokens.radius, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  menuCard: { position: 'absolute', borderRadius: surfaceShape.cornerRadius, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden', paddingHorizontal: accountFormTokens.paymentMode.menuPadding, paddingVertical: accountFormTokens.rowGap },
  menuAction: { minHeight: accountFormTokens.touchSize, flexDirection: 'row', alignItems: 'center', gap: accountFormTokens.rowGap },
  menuLabel: { flexShrink: 1 },
  editor: { gap: accountFormTokens.paymentMode.editorGap },
  choices: { flexDirection: 'row', alignItems: 'stretch', gap: accountFormTokens.paymentMode.choiceGap },
  choiceTouch: { minHeight: accountFormTokens.touchSize, minWidth: accountFormTokens.touchSize, flexBasis: 0, flexShrink: 1, justifyContent: 'center' },
  choicePill: { flexDirection: 'row', alignItems: 'center', minHeight: accountFormTokens.paymentMode.choiceVisualHeight, borderRadius: buttonTokens.radius, padding: accountFormTokens.paymentMode.choicePadding, justifyContent: 'center' },
  choiceLabel: { flex: 1, minWidth: 0, textAlign: 'center', includeFontPadding: false },
  muted: { opacity: selectionRowTokens.dimOpacity },
});
