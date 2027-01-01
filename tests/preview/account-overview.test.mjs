import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = file => readFileSync(file, 'utf8');

test('Account tab keeps shared scaffold and starts directly with separate account groups after the summary', () => {
  const screen = read('src/features/accounts/account-screen.tsx');
  assert.match(screen, /<ScreenScaffold profile="tab" toolbar=\{\{ title: 'Account', rightAction: \{ \.\.\.accountAddAction\(onAdd\), disabled: addDisabled \} \}\}/);
  assert.match(screen, /scroll=\{\{[\s\S]*?>Assets<[\s\S]*?>Liabilities<[\s\S]*?accessibilityLabel="Net Worth \(Assets minus Liabilities\)"[^>]*>Total<[\s\S]*?overview\?\.groups\.map[\s\S]*?group\.totals\.map[\s\S]*?group\.rows\.map/);
  const list = screen.slice(screen.indexOf('{overview?.groups.map'), screen.indexOf('{overview && overview.groups.length === 0'));
  assert.match(screen, /<\/Card>\)\}\s*\{overview\?\.groups\.map\(group => <View key=\{group.id\}>/);
  assert.doesNotMatch(screen, />Accounts<\/Text>|accessibilityLabel=\{'Total balance: /);
  assert.match(screen, /summary\.netWorth === null && <Text[^>]*>Classification needs review\. Signed total: \{summary.total\}<\/Text>/);
  assert.equal((list.match(/<Card\b/g) ?? []).length, 1);
  assert.match(list, /groups\.map\(group => <View key=\{group.id\}>\s*<View style=\{styles.listHeader\}>[\s\S]*?group\.totals\.map[\s\S]*?<\/View>\s*<\/View>\s*<Card border="outline">\s*\{group\.rows\.map[\s\S]*?<\/Card>\s*<\/View>\)\}\s*$/);
  const groupCard = list.slice(list.indexOf('<Card border="outline">'));
  assert.doesNotMatch(groupCard, /group\.totals\.map|renderCreditColumns\(total, true\)|styles\.listHeader/);
  assert.match(list, /<SelectionRow label=\{row.name\} density="account-list" separator=\{false\} showChevron=\{false\}/);
  assert.match(list, /onPress=\{\(\) => onOpenAccount\(row.id\)\}/);
  assert.doesNotMatch(list, /subtitle=\{row.currency\}/);
  assert.match(screen, /summary\.netWorth \?\?/);
  assert.doesNotMatch(screen, /useState\(|useEffect\(|expo-sqlite|\/data\/|\/domain\//);
});

test('Account tab subscribes to the sole verified V10 adapter without sample fallback', () => {
  const hook = read('src/features/accounts/use-integrated-account-overview.ts');
  const presentation = read('src/features/accounts/integrated-account-overview-presentation.ts');
  const route = read('src/app/(tabs)/account.tsx');
  assert.match(hook, /useSyncExternalStore\(adapter.subscribe, adapter.getSnapshot, adapter.getSnapshot\)/);
  assert.match(presentation, /if \(status.entryAllowed\)/);
  assert.match(presentation, /adapter.getOverview\(shown, options.preferences\)/);
  assert.match(route, /selection.status === 'selected'/);
  assert.doesNotMatch(hook + presentation + route, /buildSampleAccountOverview|useSyntheticAccountsRoot|onTogglePreview|onEnableSynthetic|\.create\(|\.manage\(|\.commit\(|expo-sqlite|\/data\//);
});


test('account card has full-width theme separators and isolated compact density', () => {
  const screen = read('src/features/accounts/account-screen.tsx');
  const row = read('src/shared/ui/selection-row.tsx');
  const tokens = read('src/shared/theme/tokens/components/account-list.ts');
  assert.match(screen, /colors\[resolveSurfaceChrome\(resolvedSurfaceStyle\)\.borderRole\]/);
  assert.match(screen, /listDivider: \{ borderTopWidth: StyleSheet.hairlineWidth, alignSelf: 'stretch' \}/);
  assert.equal((screen.match(/borderTopColor: dividerColor/g) ?? []).length, 1);
  assert.match(screen, /group.rows.map\(\(row, index\) => <View key=\{row.id\} style=\{index > 0 \? \[styles.listDivider, \{ borderTopColor: dividerColor \}\] : undefined\}>/);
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
  assert.match(screen, /Balance Payable<\/Text>[\s\S]*?item\.creditColumns\?\.payable\?\.amount \?\? '\\u2014'[\s\S]*?Outst\. Balance<\/Text>[\s\S]*?item\.creditColumns\?\.outstanding\.amount \?\? '\\u2014'/);
  assert.match(screen, /!item.creditColumns && <Text[^>]*>Net: \{item.amount\}/);
  assert.match(screen, /group.id === 'credit-card' \? renderCreditColumns\(total, true\)/);
  assert.match(screen, /group.id === 'credit-card' \? renderCreditColumns\(row, false\)/);
  assert.equal((screen.match(/group.id === 'credit-card' && styles.creditSlot/g) ?? []).length, 2);
  assert.match(screen, /creditColumn: \{ flex: 1, minWidth: 0,/);
  assert.doesNotMatch(screen, /numberOfLines=|ellipsizeMode=|adjustsFontSizeToFit=/);
});

test('Account summary keeps Assets, Liabilities and Total in one equal-width row', () => {
  const screen = read('src/features/accounts/account-screen.tsx');
  const summary = screen.slice(screen.indexOf('{summaries.map(summary => <Card'), screen.indexOf('{overview?.groups.map'));
  assert.equal((summary.match(/<View style=\{styles.column\}>/g) ?? []).length, 3);
  assert.match(summary, /<View style=\{styles.summaryRow\}>[\s\S]*?>Assets<[\s\S]*?summary.assets[\s\S]*?>Liabilities<[\s\S]*?summary.liabilities[\s\S]*?>Total<[\s\S]*?summary.netWorth[\s\S]*?<\/View>\s*<\/View>/);
  assert.match(screen, /summaryRow: \{ \.\.\.accountListTokens.header,[^}]*flexDirection: 'row'/);
  assert.match(screen, /column: \{ flex: 1, minWidth: 0, alignItems: 'center', gap: settingsRow.compactLabelGap \}/);
  assert.match(screen, /const balance = \[typographyTokens.financialAmount, financialFontStyle\('700'\)/);
  assert.doesNotMatch(summary, /styles.divider|typographyTokens.displayBalance/);
});

test('healthy Account list has optional pull-to-refresh, not a routine Refresh button', () => {
  const hook = read('src/features/accounts/use-integrated-account-overview.ts');
  const screen = read('src/features/accounts/account-screen.tsx');
  assert.doesNotMatch(hook + screen, /'Refresh accounts'|"Refresh accounts"/);
  assert.match(screen, /refresh: onPullRefresh \? \{ refreshing, onRefresh: onPullRefresh \} : undefined/);
  assert.match(screen, /onRefresh && <Button label=\{refreshLabel\}/);
  assert.match(screen, /<Button label="Check recovery"/);
  const presentation = read('src/features/accounts/integrated-account-overview-presentation.ts');
  assert.match(hook, /if \(!runtime \|\| !isFocused\(\) \|\| activePull.current\) return/);
  assert.match(presentation, /if \(!isFocused\(\) \|\| !adapter.getStatus\(shown\).entryAllowed\) return null/);
  assert.match(presentation, /onPullRefresh: status.entryAllowed \|\| options.refreshing \? options.onPullRefresh : undefined/);
  assert.match(presentation, /refreshLabel: rootAction\?\.label \?\? 'Retry account refresh'/);
  assert.match(presentation, /onRefresh: rootAction \? \(\) => dispatch\(rootAction.action\) : undefined/);
});

test('one admitted native pull emits one preference-controlled haptic after the read claim, not on every scroll', () => {
  const hook = read('src/features/accounts/use-integrated-account-overview.ts');
  const screen = read('src/features/accounts/account-screen.tsx');
  assert.doesNotMatch(hook, /Vibration\.vibrate\(|Haptics\.|onScroll|pullPreviewList/);
  assert.doesNotMatch(screen, /<ActivityIndicator\b|<RefreshControl\b|refreshRow|refreshIndicator|<Animated.View/);
  assert.match(screen, /refresh: onPullRefresh \? \{ refreshing, onRefresh: onPullRefresh \} : undefined,\s*\}\}>\s*<View style=\{styles.content\}>/);
  const presentation = read('src/features/accounts/integrated-account-overview-presentation.ts');
  const pullHandler = presentation.slice(presentation.indexOf('export function requestIntegratedOverviewRefresh'), presentation.indexOf('export function buildIntegratedAccountOverviewPresentation'));
  assert.match(hook, /useHapticFeedback\(\)/);
  assert.match(hook, /if \(!runtime \|\| !isFocused\(\) \|\| activePull.current\) return/);
  assert.match(hook, /activePull.current = token;[\s\S]*?requestIntegratedOverviewRefresh\(adapter, shown, isFocused, tap\)/);
  assert.match(pullHandler, /runtime.refresh\(\).catch\(\(\) => false\);\s*if \(adapter.getSnapshot\(\) === shown\) return null;\s*try \{ tap\(\);/);
  assert.equal((pullHandler.match(/\btap\(\)/g) ?? []).length, 1);
});

test('native refresh owns progressive indication and returns immediately after read settlement without a second row', () => {
  const hook = read('src/features/accounts/use-integrated-account-overview.ts');
  const screen = read('src/features/accounts/account-screen.tsx');
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  assert.match(scaffold, /const refresh = props.profile === 'settings' \? props.refresh : props.profile === 'tab' \? props.scroll\?\.refresh : undefined;/);
  assert.match(scaffold, /const refreshControl = refresh \? <RefreshControl \{\.\.\.refresh\}\s*progressViewOffset=\{topBar.height \+ insets.top\} tintColor=\{colors.accent\}\s*colors=\{\[colors.accent\]\} progressBackgroundColor=\{colors.surface\} \/> : undefined;/);
  const tabBranch = scaffold.split("props.profile === 'tab' && props.scroll ? (")[1].split(") : props.profile === 'tab' ? (")[0];
  assert.match(tabBranch, /refreshControl=\{refreshControl\}/);
  assert.equal((scaffold.match(/<RefreshControl\b/g) ?? []).length, 1);
  assert.match(scaffold, /alwaysBounceVertical=\{!!props.scroll.refresh\}/);
  assert.doesNotMatch(hook, /setTimeout\(|clearTimeout\(|Date.now\(|Animated\.|MIN_PULL_PRESENTATION_MS|refreshClearance/);
  assert.doesNotMatch(hook, /Refreshing\. Showing last verified Cash balances/);
  assert.doesNotMatch(screen, /refreshPaddingTop|<ScrollView|position: 'absolute'/);
  assert.match(screen, /<View style=\{styles.content\}>[\s\S]*?summaries.map[\s\S]*?overview\?\.groups.map[\s\S]*?<\/View>\s*<\/ScreenScaffold>/);
  const recovery = read('src/features/accounts/account-recovery-presentation.ts');
  assert.match(hook, /if \(activePull.current !== token\) return;\s*activePull.current = null;\s*setPulling\(current => current === token \? null : current\)/);
  assert.match(recovery, /Bank change recovery is required before new writes/);
  assert.match(recovery, /Resolve the existing V/);
});

test('healthy Account begins with the summary and retains the synthetic warning below its list', () => {
  const hook = read('src/features/accounts/integrated-account-overview-presentation.ts');
  const screen = read('src/features/accounts/account-screen.tsx');
  assert.doesNotMatch(hook, /Cash only\. Other account groups are not connected\./);
  assert.match(screen, /\{message !== null && <Text accessibilityLiveRegion="polite" style=\{caption\}>\{message\}<\/Text>\}\s*\{summaries.map/);
  assert.match(screen, /overview\?\.groups.map[\s\S]*?\{footerNotice !== null && <Text accessibilityState=\{\{ busy: processing \}\} style=\{caption\}>\{footerNotice\}<\/Text>\}\s*<\/View>/);
  assert.match(screen, /<Button label="Check recovery"/);
  assert.match(hook, /Synthetic test storage only\. Do not enter real financial data\./);
  assert.match(hook, /footerNotice: message === null \? warning.trim\(\) : null/);
  assert.match(hook, /Account totals could not be verified/);
  assert.doesNotMatch(hook, /buildSampleAccountOverview|onTogglePreview/);
});

test('native pull completion is identity-owned; blur or runtime replacement cancels presentation only', () => {
  const hook = read('src/features/accounts/use-integrated-account-overview.ts');
  assert.doesNotMatch(hook, /setTimeout\(|pullPreviewList|onScrollEndDrag|useRefreshIndicator/);
  assert.match(hook, /const activePull = useRef<Pull \| null>\(null\)/);
  assert.match(hook, /focusRef.current = null;\s*gate.reset\(\);\s*activePull.current = null;\s*setPulling\(null\)/);
  assert.match(hook, /if \(activePull.current !== token\) return;\s*activePull.current = null;\s*setPulling\(current => current === token \? null : current\)/);
  assert.match(hook, /if \(!runtime \|\| !isFocused\(\) \|\| activePull.current\) return/);
});

test('isolated V10 overview host reuses AccountScreen and the injected adapter without a live route or second owner', () => {
  const host = read('src/features/accounts/isolated-v10-account-overview-screen.tsx');
  const hook = read('src/features/accounts/use-integrated-account-overview.ts');
  const presentation = read('src/features/accounts/integrated-account-overview-presentation.ts');
  assert.match(host, /<AccountScreen \{\.\.\.useIntegratedAccountOverview\(adapter, onEntry, isSceneCurrent\)\} \/>/);
  assert.match(hook, /useSyncExternalStore\(adapter.subscribe, adapter.getSnapshot, adapter.getSnapshot\)/);
  assert.match(hook, /useMemo\(createSettingsNavigationGate, \[adapter\]\)/);
  assert.match(hook, /focusRef.current === focus/);
  assert.match(hook, /live.current.adapter === adapter && navigation.isFocused\(\) && isSceneCurrent\(\)/);
  assert.match(presentation, /adapter.captureEntry\(shown, target, options.isFocused\)/);
  assert.match(presentation, /adapter.isEntryCurrent\(ticket, options.isFocused\)/);
  assert.match(presentation, /kind: 'detail', source: 'saved', accountId/);
  assert.match(presentation, /adapter.dispatchRecovery\(shown, action, options.isFocused, options.tap\)/);
  assert.doesNotMatch(presentation, /onTogglePreview|onEnableSynthetic|buildSampleAccountOverview/);
  assert.doesNotMatch(host + hook + presentation, /createIsolatedV10AccountComposition\(|createIntegratedAccountScreenAdapter\(|useSyntheticAccountsRoot\(|buildSampleAccountOverview\(|expo-sqlite|\/data\//);
});

test('isolated V10 pull is snapshot admitted and completion owns only its focus-scoped indicator', () => {
  const hook = read('src/features/accounts/use-integrated-account-overview.ts');
  const presentation = read('src/features/accounts/integrated-account-overview-presentation.ts');
  assert.match(hook, /if \(!runtime \|\| !isFocused\(\) \|\| activePull.current\) return;/);
  assert.match(hook, /activePull.current = token;[\s\S]*?requestIntegratedOverviewRefresh\(adapter, shown, isFocused, tap\)/);
  assert.match(hook, /if \(activePull.current !== token\) return;\s*activePull.current = null;\s*setPulling\(current => current === token \? null : current\)/);
  assert.match(hook, /focusRef.current = null;\s*gate.reset\(\);\s*activePull.current = null;\s*setPulling\(null\)/);
  const refresh = presentation.slice(presentation.indexOf('export function requestIntegratedOverviewRefresh'), presentation.indexOf('export function buildIntegratedAccountOverviewPresentation'));
  assert.match(refresh, /!adapter.getStatus\(shown\).entryAllowed/);
  assert.match(refresh, /const result = runtime.refresh\(\).catch\(\(\) => false\);\s*if \(adapter.getSnapshot\(\) === shown\) return null;\s*try \{ tap\(\); \}/);
  assert.equal((refresh.match(/\btap\(\)/g) ?? []).length, 1);
  assert.doesNotMatch(hook, /setTimeout\(|setInterval\(|onScroll|Vibration\.vibrate|Haptics\./);
});


test('verified empty account overview renders no summary or placeholder card; unavailable storage retains its own actions and recovery', () => {
  const screen = read('src/features/accounts/account-screen.tsx');
  const overview = { groups: [], summaries: [{ currency: 'INR', total: '0' }] };
  const summariesExpression = screen.match(/const summaries = ([^\n]+);/)?.[1];
  assert.ok(summariesExpression);
  const summariesFor = new Function('overview', 'return ' + summariesExpression);
  assert.deepEqual(summariesFor(overview), []);
  assert.deepEqual(summariesFor(null), []);
  const populated = { ...overview, groups: [{ id: 'cash', rows: [{ id: 'a', amount: '0' }] }] };
  assert.equal(summariesFor(populated), populated.summaries);
  assert.match(screen, /\{overview && overview\.groups\.length === 0 && <Text style=\{caption\}>No active accounts<\/Text>\}/);
  assert.doesNotMatch(screen, /'Unavailable', totalTone|Saved accounts unavailable|overview\.groups\.length === 0 && <Card/);
  assert.match(screen, /\{message !== null && <Text accessibilityLiveRegion="polite"/);
  assert.match(screen, /\{onRefresh && <Button label=\{refreshLabel\}/);
  assert.match(screen, /\{recovery && <Card border="outline">/);
  assert.match(screen, /rightAction: \{ \.\.\.accountAddAction\(onAdd\), disabled: addDisabled \}/);
});
