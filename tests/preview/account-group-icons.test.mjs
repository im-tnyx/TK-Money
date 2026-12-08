import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = file => readFileSync(file, 'utf8');
const names = ['money', 'account_balance', 'account_balance_wallet', 'credit_card', 'money_bag', 'savings', 'database'];

test('all six built-in group IDs share one typed exact regular 20dp symbol mapping', () => {
  const source = read('src/features/accounts/account-group-icon.tsx');
  const icons = read('src/shared/ui/material-symbol.tsx');
  const tabs = read('src/shared/ui/material-tab-icon.tsx');
  const catalog = icons.slice(icons.indexOf('const regular20Symbols = {'), icons.indexOf('export type Regular20MaterialSymbolName'));
  const entries = [...catalog.matchAll(/  ([a-z_]+): \{\n    weight: 400, viewBox: '0 -960 960 960',\n    d: '([^']+)',\n  \},/g)];
  assert.deepEqual(entries.map(entry => entry[1]), names);
  const paths = entries.map(entry => entry[2]);
  assert.equal(new Set(paths).size, names.length);
  for (const path of paths) assert.equal(icons.split("d: '" + path + "'").length, 2);
  for (const [id, name] of [['cash','money'],['bank','account_balance'],['wallet','account_balance_wallet'],
    ["'credit-card'",'credit_card'],['loan','money_bag'],['investment','savings']]) {
    assert.ok(source.includes(id + ": '" + name + "'"));
  }
  assert.match(source, /satisfies Record<AccountType, Regular20MaterialSymbolName>/);
  assert.match(source, /<MaterialSymbol name=\{groupSymbols\[group\]\} weight=\{400\} size=\{accountFormTokens.leading.iconSize\}/);
  assert.doesNotMatch(source, /AccountGroupPickerIcon|name="database"/);
  assert.match(source, /colors.textSecondary : colors.textPrimary/);
  assert.match(icons, /props.weight === 400 \? regular20Symbols\[props.name\]/);
  assert.match(icons, /credit_card: \{\s*weight: 200,/);
  assert.match(tabs, /account_balance_wallet: \{\s*200: '[^']+',\s*300: '[^']+'/);
  assert.doesNotMatch(source, /#[0-9a-fA-F]{6}|<Svg|<Path|<Image|backgroundColor|borderRadius/);
});

test('Account group headers and built-in catalogue rows reuse the same icon and keep balance and custom row behavior', () => {
  const screen = read('src/features/accounts/account-screen.tsx');
  const groups = read('src/features/accounts/account-groups-screen.tsx');
  assert.match(screen, /<View style=\{styles.headerLabel\}>\s*<AccountGroupIcon group=\{group.id\} tone="secondary" \/>\s*<Text accessibilityRole="header"[^>]*>\{group.label\}<\/Text>\s*<\/View>\s*<View style=\{\[styles.amountSlot/);
  assert.match(screen, /headerLabel: \{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm \}/);
  assert.match(groups, /<SelectionRow key=\{id\} label=\{label\} separator=\{index > 0\} leading=\{<AccountGroupIcon group=\{id\} \/>\}/);
  assert.doesNotMatch(groups.slice(groups.indexOf('{customRows.length')), /<AccountGroupIcon/);
});

test('database moves to the Account bottom tab and group choices retain shared radio selection', () => {
  const picker = read('src/features/accounts/account-group-picker.tsx');
  const navigation = read('src/shared/ui/bottom-navigation.tsx');
  const shell = read('src/shared/ui/bottom-sheet.tsx');
  const row = read('src/shared/ui/option-row.tsx');
  assert.doesNotMatch(picker, /titleLeading=|AccountGroupPickerIcon/);
  assert.match(navigation, /account: 'database'/);
  assert.doesNotMatch(navigation, /account: 'account_balance_wallet'/);
  assert.match(navigation, /icon === 'database' \? \(\s*<MaterialSymbol name="database" weight=\{400\} size=\{bottomNavigation.iconSize\} color=\{color\} \/>\s*\) : icon \? \(\s*<MaterialTabIcon name=\{icon\} weight=\{focused \? 300 : 200\} color=\{color\}/);
  assert.match(navigation, /tabBarActiveTintColor: colors.accent,\s*tabBarInactiveTintColor: colors.textSecondary/);
  assert.match(picker, /<OptionRow key=\{id\} profile="plain" label=\{label\}[\s\S]*?leading=\{<AccountGroupIcon group=\{id\} \/>\} selected=\{selected\} disabled=\{disabled\} onPress=\{onSelect\}/);
  assert.match(shell, /titleLeading\?: ReactNode/);
  assert.match(shell, /\{titleLeading\}\s*<Text accessibilityRole="header"/);
  assert.match(row, /leading\?: ReactNode/);
  assert.match(row, /<SurfaceBackground \/>\s*\{leading\}\s*\{plain \?/);
  assert.match(row, /!action && <SelectionControl selected=\{selected\}/);
});

test('Account and Manage Accounts group headings use one screen gutter and the same leading group identity', () => {
  const account = read('src/features/accounts/account-screen.tsx');
  const manage = read('src/features/accounts/manage-accounts-screen.tsx');
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  const geometry = read('src/shared/theme/tokens/foundation/geometry.ts');
  const rows = read('src/shared/ui/selection-row.tsx');
  assert.match(geometry, /lg: size.dp16/);
  assert.match(geometry, /screenHorizontalPadding: spacing.lg/);
  assert.match(scaffold, /scrollTabContent: \{ flexGrow: 1, paddingHorizontal: layout.screenHorizontalPadding \}/);
  assert.match(scaffold, /settingsContent: \{[^}]*paddingHorizontal: layout.screenHorizontalPadding/);
  assert.match(account, /listHeader: \{ \.\.\.accountListTokens.header, flexDirection: 'row', alignItems: 'center', columnGap: settingsRow.columnGap \}/);
  assert.match(manage, /header: \{ \.\.\.accountListTokens.header, flexDirection: 'row', alignItems: 'center', gap: spacing.sm \}/);
  for (const [id, label] of [['cash', 'Cash'], ['bank', 'Bank Account']]) {
    assert.ok(manage.includes('<AccountGroupIcon group="' + id + '" tone="secondary" />\n          <Text accessibilityRole="header" style={heading}>' + label + '</Text>'));
  }
  assert.match(manage, /archived.length > 0 && <ArchivedAccountsCard rows=\{archived\} dividerColor=\{dividerColor\} \/>/);
  assert.match(rows, /row: \{[^}]*paddingHorizontal: layout.cardHorizontalPadding/);
  assert.equal((manage.match(/<AccountGroupIcon\b/g) ?? []).length, 2);
  assert.match(manage, /<MaterialTabIcon name="more_horiz" weight=\{200\}/);
});

test('Archived Accounts is a collapsed-by-default single card disclosure with read-only rows', () => {
  const screen = read('src/features/accounts/manage-accounts-screen.tsx');
  const row = read('src/shared/ui/selection-row.tsx');
  const disclosure = read('src/shared/ui/disclosure-indicator.tsx');
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  const settings = read('src/shared/theme/tokens/components/settings.ts');
  const geometry = read('src/shared/theme/tokens/foundation/geometry.ts');
  const card = screen.slice(screen.indexOf('function ArchivedAccountsCard('), screen.indexOf('export function ManageAccountsScreen('));
  assert.match(card, /const \[expanded, setExpanded\] = useState\(false\)/);
  assert.match(card, /return <View style=\{styles.archivedSection\}><Card border="outline">/);
  assert.match(screen, /archivedSection: \{ marginTop: spacing.lg - settingsLayoutTokens.sectionGap \}/);
  assert.match(scaffold, /settingsContent: \{[^}]*gap: settingsLayoutTokens.sectionGap/);
  assert.match(settings, /sectionGap: size.dp10/);
  assert.match(geometry, /lg: size.dp16/);
  assert.equal((card.match(/<Card border="outline">/g) ?? []).length, 1);
  assert.match(card, /<Card border="outline">\s*<SelectionRow label="Archived Accounts" density="account-list" dropdown expanded=\{expanded\}\s*onPress=\{\(\) => setExpanded\(value => !value\)\} \/>/);
  assert.match(card, /\{expanded && rows.map\(row => <View key=\{row.id\} style=\{\[styles.divider, \{ borderTopColor: dividerColor \}\]\}>\s*<SelectionRow label=\{row.name\} subtitle="Archived" value=\{row.amount\} density="account-list" separator=\{false\} showChevron=\{false\} \/>\s*<\/View>\)\}\s*<\/Card>/);
  assert.equal((card.match(/onPress=/g) ?? []).length, 1);
  assert.doesNotMatch(card, /onRestore|onDelete|accessibilityRole="header"/);
  assert.match(screen, /\{archived.length > 0 && <ArchivedAccountsCard rows=\{archived\} dividerColor=\{dividerColor\} \/>\}/);
  assert.doesNotMatch(screen, />Archived Accounts<\/Text>/);
  assert.match(row, /onPress && showChevron && <DisclosureIndicator expanded=\{dropdown && expanded === true\} compact \/>/);
  assert.match(row, /accessibilityState=\{\{ disabled, expanded, checked \}\}/);
  assert.match(disclosure, /expanded \? 'keyboard_arrow_down' : I18nManager.isRTL \? 'chevron_left' : 'chevron_right'/);
});
