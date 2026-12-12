import { StyleSheet, Text, View } from 'react-native';
import { accountNameInput } from './account-form-presentation';
import { useReduceMotion } from '../../platform/use-reduce-motion';
import { useAppTheme } from '../../shared/theme/theme-provider';
import { resolveSurfaceChrome } from '../../shared/theme/surface-material';
import { accountListTokens, settingsLayoutTokens, spacing, typographyTokens } from '../../shared/theme/tokens';
import { useRetainedSheetBody } from '../../shared/ui/use-retained-sheet-body';
import { BottomSheet } from '../../shared/ui/bottom-sheet';
import { Button } from '../../shared/ui/button';
import { Card } from '../../shared/ui/card';
import { DisclosureIndicator } from '../../shared/ui/disclosure-indicator';
import { InputField } from '../../shared/ui/input-field';
import { MaterialTabIcon } from '../../shared/ui/material-tab-icon';
import { SelectionRow } from '../../shared/ui/selection-row';
import { SettingsScaffold } from '../settings/settings-scaffold';
import { AccountGroupIcon } from './account-group-icon';
import { accountAddAction } from './account-entry-navigation';
import type { useIntegratedManageAccounts } from './use-integrated-manage-accounts';

type Model = ReturnType<typeof useIntegratedManageAccounts>;
function AccountManagementSheet({ sheet: activeSheet, scope }: { sheet: Model['sheet']; scope: readonly unknown[] | null }) {
  const visible = activeSheet !== null;
  const sheet = useRetainedSheetBody(visible, activeSheet, scope);
  const { colors, fontStyle } = useAppTheme();
  const reduceMotion = useReduceMotion();
  const caption = [typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }];
  const title = sheet?.kind === 'rename' ? 'Rename Account' : sheet?.kind === 'archive' ? 'Archive Account?' : 'Account Actions';
  return <BottomSheet visible={visible} contentMounted={sheet !== null} title={title}
    backdropLabel={sheet?.lane === 'bank' ? "Dismiss Bank account actions" : "Dismiss Cash account actions"} dismissLabel="Cancel" dismissDisabled={!sheet || sheet.busy}
    onDismiss={sheet?.onDismiss} onPressDismiss={sheet?.onPressDismiss} reduceMotion={reduceMotion} keyboardAvoiding headerGap="compact" contentGap="roomy" actionPresentation="ghost"
    footer={sheet && sheet.kind !== 'actions' ? <Button label={sheet.kind === 'archive' ? 'Archive' : 'Save'}
      accessibilityLabel={sheet.kind === 'archive' ? 'Confirm archive account' : 'Save account name'} variant="filled"
      tone={sheet.kind === 'archive' ? 'destructive' : 'accent'} size="md" width="full"
      disabled={!visible || !sheet.canConfirm} loading={sheet.busy} loadingLabel="Saving…" onPress={sheet.onConfirm} /> : undefined}>
    {sheet && <>
      <Text style={caption}>{sheet.accountName} · {sheet.amount}</Text>
      {sheet.kind === 'actions' ? <>
        <Button label="Rename" variant="outline" size="md" width="full" disabled={!visible || !sheet.canChoose} onPress={sheet.onRename} />
        <Button label="Archive" variant="outline" tone="destructive" size="md" width="full" disabled={!visible || !sheet.canArchive} onPress={sheet.onArchive} />
        {!sheet.canArchive && sheet.canChoose && <Text style={caption}>Only zero-balance accounts can be archived.</Text>}
      </> : sheet.kind === 'rename' ?
        <InputField key={sheet.key} accessibilityLabel="Account Name" variant="outline" padding="inset"
          value={sheet.name} onChangeText={sheet.onName} disabled={!visible || !sheet.canChoose} placeholder="Account Name"
          {...accountNameInput}
          autoCapitalize="words" autoCorrect={false} multiline={false} /> :
        <Text style={[typographyTokens.body, fontStyle('400'), { color: colors.textPrimary }]}>
          Archive "{sheet.accountName}"? It will leave the active accounts list. Financial history is retained. Restore is not available.
        </Text>}
      {sheet.error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[...caption, { color: colors.destructive }]}>{sheet.error}</Text>}
    </>}
  </BottomSheet>;
}

/** Disclosure is presentation-only; the verified archived rows remain read-only. */
function ArchivedAccountsCard({ rows, dividerColor, expanded, onToggle }: { rows: Model['archived']; dividerColor: string; expanded: boolean; onToggle: () => void }) {
  return <View style={styles.archivedSection}><Card border="outline">
    <SelectionRow label="Archived Accounts" density="account-list" dropdown expanded={expanded} showChevron={false}
      trailing={<DisclosureIndicator expanded={expanded} presentation="account-list" />}
      onPress={onToggle} />
    {expanded && rows.map(row => <View key={row.id} style={[styles.divider, { borderTopColor: dividerColor }]}>
      <SelectionRow label={row.name} subtitle="Archived" value={row.amount} density="account-list" separator={false} showChevron={false} />
    </View>)}
  </Card></View>;
}

export function ManageAccountsScreen({ onBack, onAdd, active, archived, archivedExpanded, onToggleArchived, bankRows, readOnlyGroups, showRows, message, notice, sheet, sheetScope, processing, addDisabled, onRefresh }: Model) {
  const { colors, fontStyle, resolvedSurfaceStyle } = useAppTheme();
  const dividerColor = colors[resolveSurfaceChrome(resolvedSurfaceStyle).borderRole];
  const caption = [typographyTokens.secondary, fontStyle('400'), { color: colors.textSecondary }];
  const heading = [typographyTokens.body, fontStyle('400'), { color: colors.textSecondary }, styles.headerText];
  return <SettingsScaffold title="Manage Accounts" onBack={onBack} rightAction={{ ...accountAddAction(onAdd), disabled: addDisabled }}
    overlay={<AccountManagementSheet sheet={sheet} scope={sheetScope} />}>
    <Text accessibilityLiveRegion="polite" style={caption}>{message}</Text>
    <Text numberOfLines={1} accessibilityLiveRegion="polite" accessibilityState={{ busy: processing }} style={caption}>
      {notice ?? (processing ? 'Updating accounts…' : '\u00a0')}
    </Text>
    {showRows && <>
      <View>
        <View style={styles.header}>
          <AccountGroupIcon group="cash" tone="secondary" />
          <Text accessibilityRole="header" style={heading}>Cash</Text>
        </View>
        <Card border="outline">
          {active.length === 0 && <SelectionRow label="No active Cash accounts" density="account-list" showChevron={false} />}
          {active.map((row, index) => <View key={row.id} style={index > 0 ? [styles.divider, { borderTopColor: dividerColor }] : undefined}>
            <SelectionRow label={row.name} value={row.amount} density="account-list" separator={false} showChevron={false}
              accessibilityLabel={'Manage ' + row.name + ', ' + row.amount} accessibilityHint="Open account actions"
              disabled={row.disabled} onPress={row.onPress}
              trailing={<MaterialTabIcon name="more_horiz" weight={200} color={colors.textPrimary} />} />
          </View>)}
        </Card>
      </View>
      {bankRows.length > 0 && <View>
        <View style={styles.header}>
          <AccountGroupIcon group="bank" tone="secondary" />
          <Text accessibilityRole="header" style={heading}>Bank Account</Text>
        </View>
        <Card border="outline">
          {bankRows.map((row, index) => <View key={row.id} style={index > 0 ? [styles.divider, { borderTopColor: dividerColor }] : undefined}>
            <SelectionRow label={row.name} value={row.amount} density="account-list" separator={false} showChevron={false}
              accessibilityLabel={'Manage ' + row.name + ', ' + row.amount}
              accessibilityHint="Open account actions"
              disabled={row.disabled} onPress={row.onPress}
              trailing={<MaterialTabIcon name="more_horiz" weight={200} color={colors.textPrimary} />} />
          </View>)}
        </Card>
      </View>}
      {readOnlyGroups.map(group => <View key={group.id}>
        <View style={styles.header}>
          <AccountGroupIcon group={group.id} tone="secondary" />
          <Text accessibilityRole="header" style={heading}>{group.label}</Text>
        </View>
        <Card border="outline">
          {group.rows.map((row, index) => <View key={row.id} style={index > 0 ? [styles.divider, { borderTopColor: dividerColor }] : undefined}>
            <SelectionRow label={row.name} subtitle={row.description + ' · Read-only'} value={row.amount}
              density="account-list" separator={false} showChevron={false} />
          </View>)}
        </Card>
      </View>)}
      {archived.length > 0 && <ArchivedAccountsCard rows={archived} dividerColor={dividerColor} expanded={archivedExpanded} onToggle={onToggleArchived} />}
    </>}
    {onRefresh && <Button label="Retry account refresh" variant="outline" onPress={onRefresh} />}
  </SettingsScaffold>;
}

const styles = StyleSheet.create({
  // SettingsScaffold already provides its section gap; only add the difference.
  archivedSection: { marginTop: spacing.lg - settingsLayoutTokens.sectionGap },
  header: { ...accountListTokens.header, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  headerText: { flexShrink: 1, minWidth: 0 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
});
