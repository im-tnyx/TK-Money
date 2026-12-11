import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { getRoutes } = require('../../node_modules/expo-router/build/getRoutes');

function routeKeys(directory, root = directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const current = path.join(directory, entry.name);
    if (entry.isDirectory()) return routeKeys(current, root);
    return /\.[jt]sx?$/.test(entry.name) ? [`./${path.relative(root, current)}`] : [];
  });
}

test('Expo Router keeps Account Groups, Manage Accounts, App and Currency settings inside the More tab Stack', () => {
  const keys = routeKeys(path.join(process.cwd(), 'src/app'));
  const context = () => ({ default: () => null });
  context.keys = () => keys;
  context.resolve = (key) => key;
  context.id = 'settings-route-test';
  const root = getRoutes(context, { skipGenerated: true });
  const tabs = root.children.find((route) => route.route === '(tabs)');
  assert.equal(tabs.type, 'layout');
  assert.deepEqual(tabs.children.map((route) => route.route).sort(), ['account', 'more', 'stats', 'transactions']);
  const more = tabs.children.find((route) => route.route === 'more');
  assert.equal(more.type, 'layout');
  assert.deepEqual(more.children.map((route) => route.route).sort(), ['account-groups', 'currency-detail', 'currency-main', 'currency-sub', 'index', 'manage-accounts', 'settings']);
});

test('More shows Accounts, Currency and Settings headings in order, with existing rows preserved', () => {
  const source = readFileSync(path.join(process.cwd(), 'src/features/settings/more-screen.tsx'), 'utf8');
  const accountsHeading = source.indexOf('<CurrencyHeading>Accounts</CurrencyHeading>');
  const accountGroups = source.indexOf('accessibilityLabel="Account Groups"');
  const manageAccounts = source.indexOf('accessibilityLabel="Manage Accounts"');
  const currencyHeading = source.indexOf('<CurrencyHeading>Currency</CurrencyHeading>');
  const main = source.indexOf('label="Main Currency"');
  const sub = source.indexOf('label="Sub Currency"');
  const settings = source.indexOf('accessibilityLabel="App settings"');
  const settingsHeading = source.indexOf('<CurrencyHeading>Settings</CurrencyHeading>');
  assert.ok(accountsHeading >= 0 && accountsHeading < accountGroups && accountGroups < manageAccounts && manageAccounts < currencyHeading && currencyHeading < main && main < sub && sub < settingsHeading && settingsHeading < settings);
});

test('Sub Currency renders its list heading and card only when saved Sub Currencies exist', () => {
  const source = readFileSync(path.join(process.cwd(), 'src/features/currency/sub-currency-screen.tsx'), 'utf8');
  assert.match(source, /\{subCurrencies\.length > 0 && <>\s*<CurrencyHeading>Sub Currencies<\/CurrencyHeading>\s*<View style=\{\{ gap: swipeAction\.cardGap \}\}>\{subCurrencies\.map\([\s\S]*?<\/View>\s*\{hasReferenceRates && <CurrencyMessage message="Reference rates · Frankfurter" \/>\}\s*<\/>\}/);
  assert.doesNotMatch(source, /label="None"|Use Add to select an optional Sub Currency/);
  assert.match(source, /<CurrencyHeading>Main Currency<\/CurrencyHeading>/);
  assert.match(source, /accessibilityLabel: 'Add Sub Currency'/);
});

test('Sub Currency Add uses the shared toolbar Button, circular geometry and disabled guard', () => {
  const root = process.cwd();
  const bar = readFileSync(path.join(root, 'src/shared/ui/top-bar.tsx'), 'utf8');
  const button = readFileSync(path.join(root, 'src/shared/ui/button.tsx'), 'utf8');
  const sub = readFileSync(path.join(root, 'src/features/currency/sub-currency-screen.tsx'), 'utf8');
  const main = readFileSync(path.join(root, 'src/features/currency/main-currency-screen.tsx'), 'utf8');
  assert.match(sub, /label: '\+', icon: 'add', accessibilityLabel: 'Add Sub Currency', disabled: !canAdd/);
  assert.match(main, /label: 'Change', accessibilityLabel: 'Change Main Currency'/);
  assert.match(bar, /const hasTextAction = rightAction !== undefined && !isIconAction/);
  assert.equal((bar.match(/hasTextAction && styles\.sideWithAction/g) ?? []).length, 2);
  assert.match(bar, /<Button presentation="toolbar" variant="outline" iconOnly/);
  assert.match(bar, /if \(icon === 'save'\) return \(\{ color, size \}\) => <MaterialSymbol name="save" size=\{size\} color=\{color\} presentation="toolbar" \/>/);
  assert.match(bar, /return \(\{ color, size \}\) => <MaterialSymbol name="add" size=\{size\} color=\{color\} presentation="toolbar" \/>/);
  assert.doesNotMatch(bar, /M3 10 L8 15 L17 5/);
  assert.match(bar, /disabled=\{rightAction\.disabled\}\s*keepDisabledVisible=\{disabledSave\}/);
  assert.match(button, /toolbarCircle: \{ width: buttonTokens\.toolbar\.visualSize \}/);
  assert.match(button, /size: toolbar \? buttonTokens\.toolbar\.iconSize : metrics\.iconSize/);
  assert.match(button, /accessibilityState=\{\{ disabled: blocked, busy: loading \}\}/);
  assert.match(button, /disabled=\{blocked\}/);
});

test('Sub Currency list cards retain compact settings rows alongside explicit history density', () => {
  const root = process.cwd();
  const ui = readFileSync(path.join(root, 'src/shared/ui/selection-row.tsx'), 'utf8');
  const currencyUi = readFileSync(path.join(root, 'src/features/currency/currency-ui.tsx'), 'utf8');
  const sub = readFileSync(path.join(root, 'src/features/currency/sub-currency-screen.tsx'), 'utf8');
  const more = readFileSync(path.join(root, 'src/features/settings/more-screen.tsx'), 'utf8');
  const display = readFileSync(path.join(root, 'src/features/currency/currency-display-settings.tsx'), 'utf8');
  assert.match(ui, /compact = false, density = 'default'/);
  assert.match(ui, /const history = density === 'history'/);
  assert.match(ui, /row: \{ minHeight: settingsRow\.minHeight, paddingVertical: settingsRow\.paddingVertical, paddingHorizontal: layout\.cardHorizontalPadding/);
  assert.match(ui, /compactRow: \{ paddingVertical: settingsRow\.compactPaddingVertical \}/);
  assert.match(ui, /labelGroup: \{ flex: 1, minWidth: 0, gap: settingsRow\.labelGap \}/);
  assert.match(ui, /compactLabelGroup: \{ gap: settingsRow\.compactLabelGap \}/);
  const sharedCard = readFileSync(path.join(process.cwd(), 'src/shared/ui/card.tsx'), 'utf8');
  assert.match(sharedCard, /card: \{ borderRadius: cardTokens\.radius, overflow: 'hidden' \}/);
  assert.match(currencyUi, /export \{ Card as CurrencyCard \} from '\.\.\/\.\.\/shared\/ui\/card'/);
  assert.match(ui, /<View style=\{\[styles\.labelGroup, \(compact \|\| history\) && styles\.compactLabelGroup\]\}>/);
  assert.equal((ui.match(/styles\.row, compact && styles\.compactRow/g) ?? []).length, 2);
  assert.match(sub, /<SelectionRow compact symbol=\{currentMain\.symbol\}/);
  assert.match(sub, /financialLabel compact onPress=\{onPress\}/);
  assert.doesNotMatch(more, /<SelectionRow[^>]*\bcompact\b/);
  assert.doesNotMatch(display, /<SelectionRow[^>]*\bcompact\b/);
});

test('More and Currency rows consume named settings layout tokens; TopBar consumes the action-width token', () => {
  const root = process.cwd();
  const get = (file) => readFileSync(path.join(root, file), 'utf8');
  const more = get('src/features/settings/more-screen.tsx');
  const sheet = get('src/features/currency/currency-option-sheet.tsx');
  const bar = get('src/shared/ui/top-bar.tsx');
  const row = get('src/shared/ui/selection-row.tsx');
  assert.match(more, /<SelectionRow label="Account Groups"/);
  assert.match(row, /minHeight: settingsRow\.minHeight/);
  assert.match(row, /paddingVertical: settingsRow\.paddingVertical/);
  assert.match(sheet, /<OptionRow key=\{key\} profile="emphasis"/);
  const options = get('src/shared/ui/option-row.tsx');
  assert.match(options, /minHeight: settingsRow\.minHeight/);
  assert.match(options, /paddingVertical: settingsRow\.selectionPaddingVertical/);
  assert.match(bar, /sideWithAction: \{ width: topBar\.textActionSideWidth \}/);
});

test('Manage Accounts shares the Add Account route and admits synthetic Cash and capability-gated Bank management', () => {
  const read = (file) => readFileSync(path.join(process.cwd(), file), 'utf8');
  const more = read('src/features/settings/more-screen.tsx');
  const controller = read('src/features/settings/use-more-screen.ts');
  const layout = read('src/app/(tabs)/more/_layout.tsx');
  const route = read('src/app/(tabs)/more/manage-accounts.tsx');
  const view = read('src/features/accounts/manage-accounts-screen.tsx');
  const back = read('src/features/accounts/use-manage-accounts.ts');
  const entry = read('src/features/accounts/account-entry-navigation.ts');
  const hook = read('src/features/accounts/use-account-entry-navigation.ts');
  const account = read('src/features/accounts/account-screen.tsx');
  const editor = read('src/features/accounts/use-add-account.ts');

  assert.match(more, /accessibilityLabel="Manage Accounts"[\s\S]*?onPress=\{onOpenManageAccounts\}/);
  assert.match(more, /<MaterialTabIcon name="database" weight=\{200\} size=\{iconTokens.settingsRow\} color=\{colors.textPrimary\}/);
  assert.doesNotMatch(more, /<MaterialTabIcon name="account_balance_wallet"/);
  assert.match(controller, /onOpenManageAccounts: \(\) => \{\s*if \(!navigation.isFocused\(\)\) return;\s*navigationGate.current.open\(\(\) => \{[\s\S]*?adapter.captureEntry\(adapter.getSnapshot\(\), \{ kind: 'manage' \}, focused\)[\s\S]*?openNativeV10AccountEntry\(adapter, entry, focused, router\)[\s\S]*?router.push\('\/\(tabs\)\/more\/manage-accounts'\);/);
  assert.match(layout, /<Stack.Screen name="manage-accounts" options=\{\{ title: 'Manage Accounts', gestureEnabled: true, animation: settingsStackAnimation\(reduceMotion\) \}\}/);
  assert.match(route, /<NativeV10AccountEntryRoute kind="manage" \/>/);
  assert.match(view, /<SettingsScaffold title="Manage Accounts" onBack=\{onBack\} rightAction=\{\{ \.\.\.accountAddAction\(onAdd\), disabled: addDisabled \}\}/);
  assert.match(account, /rightAction: \{ \.\.\.accountAddAction\(onAdd\), disabled: addDisabled \}/);
  assert.match(back, /const enabled = __DEV__ && synthetic/);
  assert.match(back, /const entry = useAccountEntryNavigation\(\)/);
  assert.match(back, /entry.onAdd\(\)/);
  assert.match(back, /else entry.onBack\(\)/);
  assert.match(view, /<AccountManagementSheet sheet=\{sheet\} \/>/);
  assert.equal((view.match(/<BottomSheet\b/g) ?? []).length, 1);
  assert.match(back, /const actionable = enabled && snapshot.value.bankManagement !== undefined && hasBankManagementRevision\(row\)/);
  assert.match(back, /onPress: actionable \? \(\) => openBankActions\(target, snapshot.runtime\) : undefined/);
  assert.doesNotMatch(view, /<Pressable|<TextInput|<FlatList|onDelete|Default Cash/);
  assert.match(hook, /useFocusEffect\(useCallback\(\(\) => \{ entry\.current\.reset\(\); \}/);
  assert.match(hook, /entry\.current\.add\(router\)/);
  assert.match(hook, /entry\.current\.backFromManage\(router\)/);
  assert.match(entry, /const gate = createSettingsNavigationGate\(\)/);
  assert.match(entry, /add: \(router: AccountEntryRouter\) => gate\.open\(\(\) => router\.push\('\/add-account'\)/);
  assert.match(entry, /backFromManage: \(router: AccountEntryRouter\) => gate\.open/);
  assert.match(entry, /if \(router\.canGoBack\(\)\) router\.back\(\);\s*else router\.replace\('\/\(tabs\)\/more'\);/);
  assert.match(editor, /requestAccountEditorClose\(closing, \(\) => \{/);
  assert.match(editor, /return scheduleAccountEditorClose\(closing, \{/);
  assert.match(entry, /export function scheduleAccountEditorClose\([\s\S]*?if \(router\.canGoBack\(\)\) router\.back\(\);\s*else router\.replace\('\/\(tabs\)\/account'\);/);
  assert.match(editor, /saveAction: \{[^}]*disabled: !saveEditor.canSave/);
  assert.doesNotMatch(hook + entry, /expo-haptics/);
  assert.match(hook, /onAdd: \(\) => \{ entry\.current\.add\(router\); \}/);
  assert.match(hook, /onBack: \(\) => \{ entry\.current\.backFromManage\(router\); \}/);
  assert.match(hook, /onOpenAccount: \(target: AccountDetailTarget\) => \{ entry\.current\.openDetail\(router, target, tap\); \}/);
  assert.match(entry, /add: \(router: AccountEntryRouter\) => gate\.open\(\(\) => router\.push\('\/add-account'\), \(\) => \{\}\)/);
  assert.match(entry, /backFromManage: \(router: AccountEntryRouter\) => gate\.open\(\(\) => \{[\s\S]*?\}, \(\) => \{\}\)/);
  assert.match(entry, /openDetail: [^\n]+, tap\)/);
  assert.doesNotMatch(hook, /\btap\(\)/);
  assert.doesNotMatch([view, back, hook, entry].join('\n'), /AsyncStorage|expo-sqlite|fetch\(|currencyPreferenceStore/);
});

test('Account Groups is a nested name-only More catalogue with a custom-label preference boundary', () => {
  const read = (file) => readFileSync(path.join(process.cwd(), file), 'utf8');
  const more = read('src/features/settings/more-screen.tsx');
  const moreController = read('src/features/settings/use-more-screen.ts');
  const layout = read('src/app/(tabs)/more/_layout.tsx');
  const route = read('src/app/(tabs)/more/account-groups.tsx');
  const view = read('src/features/accounts/account-groups-screen.tsx');
  const controller = read('src/features/accounts/use-account-groups.ts');
  const store = read('src/data/preferences/account-group-display.ts');

  assert.match(more, /accessibilityLabel="Account Groups"[\s\S]*?onPress=\{onOpenAccountGroups\}/);
  assert.match(moreController, /onOpenAccountGroups: \(\) => \{ navigationGate\.current\.open\(\(\) => router\.push\('\/\(tabs\)\/more\/account-groups'\), tap\)/);
  assert.match(layout, /<Stack.Screen name="account-groups" options=\{\{ title: 'Account Groups', gestureEnabled: true, animation: settingsStackAnimation\(reduceMotion\) \}\}/);
  assert.match(route, /<AccountGroupsScreen \{\.\.\.useAccountGroups\(\)\} \/>/);
  assert.match(view, /<SettingsScaffold title="Account Groups" onBack=\{onBack\}/);
  assert.doesNotMatch(view + controller + store, /Show Descriptions|showDescriptions|onToggleDescriptions|accountGroupDisplayStore|ACCOUNT_GROUP_DESCRIPTIONS_KEY/);
  assert.match(view, /<SelectionRow key=\{id\} label=\{label\} separator=\{index > 0\} leading=\{<AccountGroupIcon group=\{id\} \/>\}/);
  assert.match(controller, /rows: ACCOUNT_GROUPS\.map\(\(\{ id, label \}\) => \(\{ id, label \}\)\)/);
  assert.match(controller, /else router\.replace\('\/\(tabs\)\/more'\)/);
  assert.match(store, /CUSTOM_ACCOUNT_GROUPS_KEY = 'account-group-custom-labels-v1'/);
  assert.doesNotMatch([view, controller].join('\n'), /AsyncStorage|expo-sqlite|fetch\(/);
});

test('Only custom group labels get add, rename, shared swipe deletion and a confirmation editor', () => {
  const read = (file) => readFileSync(path.join(process.cwd(), file), 'utf8');
  const view = read('src/features/accounts/account-groups-screen.tsx');
  const controller = read('src/features/accounts/use-account-groups.ts');
  const sheet = read('src/features/accounts/custom-group-sheet.tsx');
  const store = read('src/data/preferences/account-group-display.ts');
  const setup = read('src/features/accounts/use-add-account.ts');
  assert.match(view, /icon: 'add', accessibilityLabel: 'Add Account Group', disabled: !canAdd/);
  assert.match(view, /\{rows\.map\(\(\{ id, label \}, index\) =>\s*<SelectionRow key=\{id\} label=\{label\} separator=\{index > 0\} leading=\{<AccountGroupIcon group=\{id\} \/>\} \/>\)\}/);
  assert.match(view, /customRows\.map\([\s\S]*?<SwipeDeleteRow key=\{id\}/);
  assert.match(view, /onDelete=\{onDelete\} deleteLabel=\{deleteLabel\}/);
  assert.match(view, /onContentTouchStart=\{onOutsideTouch\} onScrollBeginDrag=\{onScrollBeginDrag\}/);
  assert.match(controller, /createSwipeRevealCoordinator<string>\(setOpenId, tap\)/);
  assert.match(controller, /if \(accepted && release === 'action'\) openEditor\('delete', group, false\)/);
  assert.match(controller, /openEditor\('rename', group\)/);
  assert.match(controller, /customController\.commit\(action, current\.base\)/);
  assert.match(controller, /if \(editorRef\.current\?\.key !== key\) return/);
  assert.match(controller, /usePreventRemove\(editor !== null, dismissEditor\)/);
  assert.match(sheet, /maxLength=\{MAX_CUSTOM_GROUP_NAME_LENGTH\}/);
  assert.match(sheet, /accessibilityLabel=\{deleting \? 'Confirm delete custom group' : 'Save custom group'\}/);
  assert.match(sheet, /Custom groups are display labels only/);
  assert.equal((sheet.match(/<BottomSheet\b/g) ?? []).length, 1);
  assert.match(store, /CUSTOM_ACCOUNT_GROUPS_KEY = 'account-group-custom-labels-v1'/);
  assert.doesNotMatch(setup, /customAccountGroupStore|custom-group|customController|CUSTOM_ACCOUNT_GROUPS_KEY/);
  assert.doesNotMatch([view, controller, sheet].join('\n'), /AsyncStorage|expo-sqlite|fetch\(/);
});

test('More currency navigation rows share the existing light 24dp leading glyph role without changing values or actions', () => {
  const read = (file) => readFileSync(path.join(process.cwd(), file), 'utf8');
  const more = read('src/features/settings/more-screen.tsx');
  const icons = read('src/shared/ui/material-symbol.tsx');
  assert.match(more, /<SelectionRow label="Main Currency" value=\{mainCurrencyValue\} onPress=\{onOpenMainCurrency\}\s*leading=\{<MaterialSymbol name="universal_currency_alt" size=\{iconTokens\.settingsRow\} color=\{colors\.textPrimary\} \/>}/);
  assert.match(more, /<SelectionRow label="Sub Currency" value=\{subCurrencyValue\} onPress=\{onOpenSubCurrency\} separator\s*leading=\{<MaterialSymbol name="toll" size=\{iconTokens\.settingsRow\} color=\{colors\.textPrimary\} \/>}/);
  assert.match(icons, /universal_currency_alt: \{\s*weight: 200, viewBox: '0 -960 960 960',\s*d: 'M612\.31-332\.31/);
  assert.match(icons, /toll: \{\s*weight: 200, viewBox: '0 -960 960 960',\s*d: 'M600\.12-200/);
  assert.equal((more.match(/leading=\{/g) ?? []).length, 5);
});
