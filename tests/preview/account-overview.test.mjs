import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = file => readFileSync(file, 'utf8');

test('Account tab keeps shared scaffold and starts directly with separate account groups after the summary', () => {
  const screen = read('src/features/accounts/account-screen.tsx');
  assert.match(screen, /<ScreenScaffold profile="tab" toolbar=\{\{ title: 'Account', rightAction: accountAddAction\(onAdd\) \}\}/);
  assert.match(screen, /scroll=\{\{[\s\S]*?>Assets<[\s\S]*?>Liabilities<[\s\S]*?accessibilityLabel="Net Worth \(Assets minus Liabilities\)"[^>]*>Total<[\s\S]*?overview\?\.groups\.map[\s\S]*?group\.totals\.map[\s\S]*?group\.rows\.map/);
  const list = screen.slice(screen.indexOf('{overview?.groups.map'), screen.indexOf('{(!overview ||'));
  assert.match(screen, /<\/Card>\)\}\s*\{overview\?\.groups\.map\(group => <View key=\{group.id\}>/);
  assert.doesNotMatch(screen, />Accounts<\/Text>|accessibilityLabel=\{'Total balance: /);
  assert.match(screen, /summary\.currency !== '' && summary\.netWorth === null && <Text[^>]*>Classification needs review\. Signed total: \{summary.total\}<\/Text>/);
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
  assert.match(screen, /Balance Payable<\/Text>[\s\S]*?item\.creditColumns\?\.payable.amount \?\? 'Unavailable'[\s\S]*?Outst\. Balance<\/Text>[\s\S]*?item\.creditColumns\?\.outstanding.amount \?\? 'Unavailable'/);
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
  const hook = read('src/features/accounts/use-account-tab.ts');
  const screen = read('src/features/accounts/account-screen.tsx');
  assert.doesNotMatch(hook + screen, /'Refresh accounts'|"Refresh accounts"/);
  assert.match(screen, /refreshControl: onPullRefresh \? <RefreshControl refreshing=\{refreshing\} onRefresh=\{onPullRefresh\}/);
  assert.match(hook, /if \(!list \|\| !navigation.isFocused\(\) \|\| now.status !== 'ready' \|\| now.recovery \|\| now.runtime.list !== list\) return;/);
  assert.match(hook, /const live = list.getSnapshot\(\);\s*if \(live.busy \|\| \(fromPull \? live.read.status !== 'ready' && live.read.status !== 'empty' : live.read.status !== 'error'\)\) return;/);
  assert.match(hook, /if \(!pending\) \{\s*if \(current.read.status === 'error' && !current.busy\) onRefresh = \(\) => refreshList\(false\);\s*else if \(current.read.status === 'ready' \|\| current.read.status === 'empty' \|\| current.read.status === 'refreshing'\) onPullRefresh = \(\) => refreshList\(true\);/);
  assert.match(hook, /const refreshing = !!onPullRefresh && pullingList === list;/);
  assert.match(hook, /let refreshLabel = 'Retry account refresh'/);
  assert.match(hook, /refreshLabel = snapshot.status === 'error' \? 'Retry storage initialization' : 'Initialize synthetic Cash storage'/);
  assert.match(screen, /onRefresh && <Button label=\{refreshLabel\}/);
  assert.match(screen, /<Button label="Check recovery"/);
});

test('accepted user pull uses one preference-controlled haptic and an in-flow indicator', () => {
  const hook = read('src/features/accounts/use-account-tab.ts');
  const screen = read('src/features/accounts/account-screen.tsx');
  const tokens = read('src/shared/theme/tokens/components/account-list.ts');
  assert.match(hook, /const \{ tap \} = useHapticFeedback\(\)/);
  assert.match(hook, /const \[pullingList, setPullingList\] = useState<typeof list>\(null\)/);
  assert.match(hook, /if \(fromPull && activePull.current\?\.list === list\) return;\s*const request = list.refresh\(\);\s*if \(!fromPull\) \{ void request.catch\(\(\) => \{\}\); return; \}/);
  assert.match(hook, /activePull.current = presentation;\s*setPullingList\(list\);\s*tap\(\);\s*void request.catch\(\(\) => \{\}\).finally\(\(\) => \{/);
  assert.equal((hook.match(/\btap\(\)/g) ?? []).length, 1);
  assert.match(screen, /alwaysBounceVertical: !!onPullRefresh/);
  assert.match(screen, /tintColor="transparent" colors=\{\['transparent'\]\} progressBackgroundColor="transparent"/);
  assert.equal((screen.match(/<ActivityIndicator\b/g) ?? []).length, 1);
  assert.match(screen, /<Animated.View pointerEvents="none"[\s\S]*?style=\{\[styles.refreshRow, \{ height: refreshIndicator.height \}\]\}>[\s\S]*?<Animated.View style=\{\{ opacity: refreshIndicator.opacity \}\}>[\s\S]*?<ActivityIndicator size="small" color=\{colors.accent\}[\s\S]*?<\/Animated.View>\}\s*<\/Animated.View>\s*<View style=\{styles.content\}>/);
  assert.match(screen, /refreshRow: \{ overflow: 'hidden', alignItems: 'center', justifyContent: 'center' \}/);
  assert.match(hook, /const refreshIndicator = useRefreshIndicator\(refreshing \|\| \(!!onPullRefresh && pullPreviewList === list\)\)/);
  assert.match(tokens, /refreshClearance: size.dp56/);
  assert.doesNotMatch(hook, /Vibration\.vibrate\(|Haptics\./);
});

test('refresh spinner fades completely before its reserved row collapses; no artificial read delay', () => {
  const hook = read('src/features/accounts/use-account-tab.ts');
  const screen = read('src/features/accounts/account-screen.tsx');
  const motion = hook.slice(hook.indexOf('function useRefreshIndicator'), hook.indexOf('export function useAccountTab'));
  assert.match(motion, /useReduceMotion\(\)/);
  assert.match(motion, /const height = useRef\(new Animated.Value\(0\)\).current;\s*const opacity = useRef\(new Animated.Value\(0\)\).current/);
  assert.match(motion, /if \(reduceMotion\) \{[\s\S]*?opacity.setValue\(0\);\s*height.setValue\(0\);[\s\S]*?setVisible\(refreshing\);\s*return;/);
  assert.match(motion, /Animated.parallel\(\[animate\(height, accountListTokens.refreshClearance, 180\), animate\(opacity, 1, 180\)\]\)/);
  assert.match(motion, /Animated.sequence\(\[animate\(opacity, 0, 120\), animate\(height, 0, 180\)\]\)/);
  assert.match(motion, /if \(active && finished && !refreshing\) setVisible\(false\)/);
  assert.match(motion, /return \(\) => \{ active = false; motion.stop\(\); \};/);
  assert.match(motion, /useNativeDriver: false,[^\n]*\s*isInteraction: false/);
  assert.doesNotMatch(motion, /spring\(|tap\(|setTimeout\(|delay:/);
  assert.match(hook, /if \(current.read.status === 'error'\) message = 'Balances are unavailable. Retry refresh.';\s*else if \(pending\) message = 'Cash save recovery is required before new writes.';\s*else if \(current.read.status === 'ready' \|\| current.read.status === 'empty' \|\| current.read.status === 'refreshing'\) message = null;/);
  assert.doesNotMatch(hook, /Refreshing\. Showing last verified Cash balances/);
  assert.doesNotMatch(screen, /refreshPaddingTop|<ScrollView|position: 'absolute'/);
  assert.match(screen, /<View style=\{styles.content\}>[\s\S]*?summaries.map[\s\S]*?overview\?\.groups.map[\s\S]*?<\/View>\s*<\/ScreenScaffold>/);
});

test('healthy Account begins with the summary and retains the synthetic warning below its list', () => {
  const hook = read('src/features/accounts/use-account-tab.ts');
  const screen = read('src/features/accounts/account-screen.tsx');
  assert.doesNotMatch(hook, /Cash only\. Other account groups are not connected\./);
  assert.match(hook, /const syntheticWarning = synthetic \? 'Synthetic test storage only\. Do not enter real financial data\.' : null;/);
  assert.match(hook, /if \(syntheticWarning && message !== null\) message = syntheticWarning \+ ' ' \+ message;\s*const footerNotice = message === null \? syntheticWarning : null;/);
  assert.match(screen, /\{message !== null && <Text accessibilityLiveRegion="polite" style=\{caption\}>\{message\}<\/Text>\}\s*\{summaries.map/);
  assert.match(screen, /overview\?\.groups.map[\s\S]*?\{footerNotice !== null && <Text style=\{caption\}>\{footerNotice\}<\/Text>\}\s*<\/View>/);
  assert.match(hook, /message = 'Sample accounts only\. These are not saved financial records\.'/);
  assert.match(hook, /catch \{ overview = null; message = 'Account totals could not be verified\.'; \}/);
  assert.match(hook, /message = 'Loading accounts\.\.\.'/);
  assert.match(screen, /<Button label="Check recovery"/);
});

test('native pull previews the same visible indicator before a read; fast settlement holds only presentation', () => {
  const hook = read('src/features/accounts/use-account-tab.ts');
  const screen = read('src/features/accounts/account-screen.tsx');
  assert.match(hook, /const MIN_PULL_PRESENTATION_MS = 300;/);
  assert.match(screen, /onScroll, onScrollBeginDrag, onScrollEndDrag, scrollEventThrottle: 16/);
  assert.match(hook, /const onScrollBeginDrag = \(\) => \{\s*dragging.current = true;\s*setPullPreviewList\(null\);/);
  const preview = hook.slice(hook.indexOf('const onScroll ='), hook.indexOf('const onScrollEndDrag ='));
  assert.match(preview, /if \(!dragging.current\) return;/);
  assert.match(preview, /!!onPullRefresh && navigation.isFocused\(\) && event.nativeEvent.contentOffset.y < -spacing.sm/);
  assert.match(preview, /setPullPreviewList\(previewPull \? list : null\)/);
  assert.doesNotMatch(preview, /list.refresh\(|tap\(|setTimeout\(/);
  assert.match(hook, /const onScrollEndDrag = \(\) => \{\s*dragging.current = false;\s*setPullPreviewList\(null\);/);
  assert.match(hook, /useFocusEffect\(useCallback\(\(\) => \(\) => \{\s*dragging.current = false;\s*const active = activePull.current;\s*activePull.current = null;\s*if \(active\?\.timer !== undefined\) clearTimeout\(active.timer\);\s*setPullPreviewList\(null\);\s*setPullingList\(null\);\s*\}, \[list\]\)\)/);
  const refresh = hook.slice(hook.indexOf('function refreshList('), hook.indexOf("  if (snapshot.status === 'idle'"));
  assert.match(refresh, /const request = list.refresh\(\);[\s\S]*?void request.catch\(\(\) => \{\}\).finally\(\(\) => \{\s*if \(activePull.current !== presentation\) return;[\s\S]*?const finish = \(\) => \{\s*if \(activePull.current !== presentation\) return;\s*activePull.current = null;\s*setPullingList\(active => active === list \? null : active\);[\s\S]*?const remaining = Math.max\(0, MIN_PULL_PRESENTATION_MS - \(Date.now\(\) - presentation.startedAt\)\);[\s\S]*?if \(remaining > 0\) presentation.timer = setTimeout\(finish, remaining\);\s*else finish\(\);/);
  assert.equal((hook.match(/\bsetTimeout\(/g) ?? []).length, 1);
});
