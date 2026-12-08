import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = file => readFileSync(file, 'utf8');

test('Account tab keeps shared scaffold, overall total and one compact Card per account group', () => {
  const screen = read('src/features/accounts/account-screen.tsx');
  assert.match(screen, /<ScreenScaffold profile="tab" toolbar=\{\{ title: 'Account', rightAction: accountAddAction\(onAdd\) \}\}/);
  assert.match(screen, /<ScrollView[\s\S]*?>Assets<[\s\S]*?>Liabilities<[\s\S]*?>Net Worth \(Assets minus Liabilities\)<[\s\S]*?>Accounts<[\s\S]*?Total balance: [\s\S]*?overview\?\.groups\.map[\s\S]*?group\.totals\.map[\s\S]*?group\.rows\.map/);
  const list = screen.slice(screen.indexOf('<View style={styles.listHeader}>'), screen.indexOf('{(!overview ||'));
  assert.match(list, /^<View style=\{styles.listHeader\}>[\s\S]*?Total balance: [\s\S]*?<\/View>\s*<\/View>\s*\{overview\?\.groups\.map\(group => <Card key=\{group.id\} border="outline">/);
  assert.equal((list.match(/<Card\b/g) ?? []).length, 1);
  assert.match(list, /groups\.map\(group => <Card key=\{group.id\} border="outline">\s*<View style=\{styles.listHeader\}>[\s\S]*?group\.totals\.map[\s\S]*?group\.rows\.map[\s\S]*?<\/Card>\)\}\s*$/);
  assert.doesNotMatch(list, /groups\.map\(group => <View/);
  assert.match(list, /<SelectionRow label=\{row.name\} density="account-list" separator=\{false\} showChevron=\{false\}/);
  assert.match(list, /onPress=\{\(\) => onOpenAccount\(row.id\)\}/);
  assert.doesNotMatch(list, /subtitle=\{row.currency\}/);
  assert.match(screen, /summary\.netWorth \?\?/);
  assert.doesNotMatch(screen, /useState\(|useEffect\(|expo-sqlite|\/data\/|\/domain\//);
});

test('Account tab subscribes to shared read-only list; sample split is only an explicit blocked-dev preview', () => {
  const hook = read('src/features/accounts/use-account-tab.ts');
  assert.match(hook, /useAccountsRoot\(\)/);
  assert.match(hook, /snapshot\.status === 'ready' \? snapshot\.runtime\.list : null/);
  assert.match(hook, /useSyncExternalStore<CashListSnapshot \| null>/);
  assert.match(hook, /useState\(false\)/);
  assert.match(hook, /__DEV__ && snapshot\.status === 'blocked'/);
  assert.match(hook, /if \(preview\) \{\s*overview = buildSampleAccountOverview\(preferences.mainCode, format\);[\s\S]*?\} else if \(rows\) overview = buildAccountOverview\(rows, preferences.mainCode, format\)/);
  assert.match(hook, /const rows = model && current\?\.read.status !== 'error' \? model.active : null/);
  assert.match(hook, /Sample accounts only\. These are not saved financial records\./);
  assert.doesNotMatch(hook, /\.create\(|\.manage\(|\.commit\(|expo-sqlite|\/data\//);
});

test('account card has full-width theme separators and isolated compact density', () => {
  const screen = read('src/features/accounts/account-screen.tsx');
  const row = read('src/shared/ui/selection-row.tsx');
  const tokens = read('src/shared/theme/tokens/components/account-list.ts');
  assert.match(screen, /colors\[resolveSurfaceChrome\(resolvedSurfaceStyle\)\.borderRole\]/);
  assert.match(screen, /listDivider: \{ borderTopWidth: StyleSheet.hairlineWidth, alignSelf: 'stretch' \}/);
  assert.equal((screen.match(/borderTopColor: dividerColor/g) ?? []).length, 1);
  assert.match(screen, /group.rows.map\(row => <View key=\{row.id\} style=\{\[styles.listDivider, \{ borderTopColor: dividerColor \}\]\}>/);
  assert.match(screen, /listHeader: \{ \.\.\.accountListTokens.header,/);
  assert.match(row, /const accountList = density === 'account-list'/);
  assert.equal((row.match(/accountList && styles.accountListRow/g) ?? []).length, 2);
  assert.match(row, /accountListRow: \{ \.\.\.accountListTokens.row \}/);
  assert.match(tokens, /header: \{ minHeight: size.dp40, paddingVertical: size.dp6 \}/);
  assert.match(tokens, /row: \{ minHeight: size.dp48, paddingVertical: size.dp6 \}/);
  assert.match(row, /separator = false/);
});

test('credit card columns share header/row geometry and never label a net amount as payable', () => {
  const screen = read('src/features/accounts/account-screen.tsx');
  assert.match(screen, /tone === 'positive' \? colors.transactionDeposit : tone === 'negative' \? colors.destructive : colors.textPrimary/);
  assert.match(screen, /Balance Payable<\/Text>[\s\S]*?item\.creditColumns\?\.payable.amount \?\? 'Unavailable'[\s\S]*?Outst\. Balance<\/Text>[\s\S]*?item\.creditColumns\?\.outstanding.amount \?\? 'Unavailable'/);
  assert.match(screen, /!item.creditColumns && <Text[^>]*>Net: \{item.amount\}/);
  assert.match(screen, /group.id === 'credit-card' \? renderCreditColumns\(total, true\)/);
  assert.match(screen, /group.id === 'credit-card' \? renderCreditColumns\(row, false\)/);
  assert.equal((screen.match(/group.id === 'credit-card' && styles.creditSlot/g) ?? []).length, 2);
  assert.match(screen, /creditColumn: \{ flex: 1, minWidth: 0,/);
  assert.doesNotMatch(screen, /numberOfLines=|ellipsizeMode=|adjustsFontSizeToFit=/);
});
