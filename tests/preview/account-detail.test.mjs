import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = file => readFileSync(file, 'utf8');

test('account rows open standalone detail by stable ID through existing navigation gate', () => {
  const screen = read('src/features/accounts/account-screen.tsx');
  const hook = read('src/features/accounts/use-account-tab.ts');
  const entry = read('src/features/accounts/account-entry-navigation.ts');
  const root = read('src/app/_layout.tsx');
  const route = read('src/app/account-detail.tsx');
  assert.match(screen, /onPress=\{\(\) => onOpenAccount\(row.id\)\}/);
  assert.match(hook, /onOpenAccount\(\{ accountId, source: preview \? 'sample' : 'saved' \}\)/);
  assert.match(entry, /openDetail: [\s\S]*?gate.open\(\(\) => router.push\(\{ pathname: '\/account-detail', params: target \}\), tap\)/);
  assert.match(root, /<Stack.Screen name="account-detail" options=\{\{ animation: reduceMotion \? 'none' : 'default' \}\}/);
  assert.match(route, /<BackdropTargetProvider><AccountDetailScreen \{\.\.\.model\} \/><\/BackdropTargetProvider>/);
});

test('detail uses centered shared toolbar, daily card with date, deposit, withdraw and rows', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  assert.match(detail, /<ScreenScaffold profile="detail" toolbar=\{\{ title: model\?\.name \?\? 'Account', onBack \}\}/);
  assert.match(detail, />Balance<[\s\S]*?>Deposit<[\s\S]*?>Withdraw<[\s\S]*?>Total<[\s\S]*?model\?\.days.map/);
  assert.doesNotMatch(detail, />Transaction History</);
  assert.match(detail, /model\?\.days.map\(day => <Card key=\{day.date\}[\s\S]*?day.date\}[\s\S]*?day.deposit\}[\s\S]*?day.withdraw\}[\s\S]*?day.rows.map/);
  assert.doesNotMatch(detail, /useState\(|useEffect\(|expo-router|expo-sqlite|\/data\/|\/domain\//);
  const standalone = scaffold.split("props.profile === 'detail' ? (")[1].split(') : (')[0];
  assert.match(standalone, /paddingBottom: insets.bottom \+ settingsLayoutTokens.screenBottomGap/);
  assert.doesNotMatch(standalone, /bottomNavigation/);
});

test('detail reads saved source only while root ready and cancels stale route reads; sample is dev-only', () => {
  const hook = read('src/features/accounts/use-account-detail.ts');
  const root = read('src/platform/accounts/synthetic-accounts-owner.ts');
  assert.match(hook, /parseAccountDetailTarget\(idParam, sourceParam\)/);
  assert.match(hook, /source !== 'saved' \|\| rootStatus !== 'ready'/);
  assert.match(hook, /readHistory\(accountId\)/);
  assert.match(hook, /return \(\) => \{ active = false; \}/);
  assert.match(hook, /read\?\.accountId === accountId && read\?\.retry === retry/);
  assert.match(hook, /target\?\.source === 'sample' && __DEV__ && rootStatus === 'blocked'/);
  assert.match(root, /async function readHistory[\s\S]*?snapshot.status !== 'shared'[\s\S]*?current.getSnapshot\(\).recovery \|\| current.getSnapshot\(\).bankRecovery[\s\S]*?readSharedV5AccountHistory\(sharedDb, accountId\) : await readSharedAccountHistory\(sharedDb, accountId\)/);
  assert.match(root, /target === 5 && \(current.getSnapshot\(\).busy \|\| current.getSnapshot\(\).revision !== revision\)/);
  assert.doesNotMatch(hook, /\.create\(|\.manage\(|\.commit\(|expo-sqlite|\/data\//);
});

test('detail renders one top balance card and a separate cardless Deposit, Withdraw and Total row', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const top = detail.slice(detail.indexOf('<Card border="outline">'), detail.indexOf('{model?.days.map'));
  const cardEnd = top.indexOf('</Card>') + '</Card>'.length;
  const card = top.slice(0, cardEnd);
  const summary = top.slice(top.indexOf('<StickySummarySurface docked={summaryDock.docked} translateY={summaryDock.translateY}>'), top.indexOf('<View style={[styles.detailInset, styles.historyContent]}>')).trim();
  assert.match(card, /<Card border="outline">\s*<View style=\{styles.balanceCard\}>\s*<View style=\{styles.balanceValue\}>\s*<Text[^>]*>Balance<\/Text>\s*<Text style=\{\[typographyTokens.displayBalance, financialFontStyle\('700'\), \{ color: colors.textPrimary \}\]\}>\{model\?\.balance \?\? '\\u2014'\}<\/Text>\s*<\/View>/);
  assert.match(card, /\{paymentModes !== null && <View style=\{styles.paymentHeader\}>[\s\S]*?<\/View>\}\s*<\/View>\s*<\/Card>$/);
  assert.doesNotMatch(card, />Deposit<|>Withdraw<|>Total<|Available Balance|Incorrect balance\?|onEditBalance/);
  assert.doesNotMatch(summary, /<Card\b|<\/Card>|paymentHeader|Total Balance/);
  assert.match(detail, /balanceCard: \{ paddingHorizontal: layout.cardHorizontalPadding, paddingVertical: spacing.md, gap: spacing.lg \}/);
  assert.match(detail, /balanceValue: \{ gap: spacing.sm \}/);
  assert.match(summary, /<StickySummarySurface docked=\{summaryDock.docked\} translateY=\{summaryDock.translateY\}>\s*<View style=\{\[styles.stickySummary, styles.columns\]\}>\s*<View style=\{styles.summaryColumn\}>\s*<Text[^>]*>Deposit<\/Text>\s*<Text[^>]*>\{model\?\.deposit[^}]*\}<\/Text>\s*<\/View>\s*<View style=\{styles.summaryColumn\}>\s*<Text[^>]*>Withdraw<\/Text>\s*<Text[^>]*>\{model\?\.withdraw[^}]*\}<\/Text>\s*<\/View>\s*<View style=\{styles.summaryColumn\}>\s*<Text[^>]*>Total<\/Text>\s*<Text[^>]*>\{model\?\.balance[^}]*\}<\/Text>\s*<\/View>\s*<\/View>\s*<\/StickySummarySurface>$/);
  assert.match(detail, /columns: \{ flexDirection: 'row', gap: spacing.sm \}/);
  assert.match(detail, /summaryColumn: \{ flex: 1, minWidth: 0, gap: transactionHistoryTokens.summary.labelGap \}/);
  assert.match(detail, /const amount = \[typographyTokens.financialAmount, financialFontStyle\('600'\)/);
  assert.match(detail, /const balance = \[typographyTokens.financialAmount, financialFontStyle\('700'\)/);
  assert.doesNotMatch(summary, /numberOfLines=|ellipsizeMode=|adjustsFontSizeToFit=|styles.divider/);
});

test('account detail scrolls its balance card away and docks only the cardless totals below the fixed toolbar', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  const body = detail.slice(detail.indexOf('</BottomSheet>}>'), detail.indexOf('{model?.days.map'));
  // The Bank-only rows remain inside the leading child measured in content coordinates.
  assert.match(detail, /<ScreenScaffold profile="detail" toolbar=\{\{ title: model\?\.name \?\? 'Account', onBack \}\}\s*stickySummary fullWidthContent/);
  assert.match(body, /^<\/BottomSheet>\}>\s*<View style=\{styles.detailInset\} onLayout=\{summaryDock.onLeadingLayout\}>\s*<Card border="outline">/);
  assert.match(body, /<\/Card>\s*<\/View>\s*<StickySummarySurface docked=\{summaryDock.docked\} translateY=\{summaryDock.translateY\}>\s*<View style=\{\[styles.stickySummary, styles.columns\]\}>/);
  assert.equal((body.match(/<Card\b/g) ?? []).length, 1);
  assert.match(body, /<\/StickySummarySurface>\s*<View style=\{\[styles.detailInset, styles.historyContent\]\}>\s*<Text accessibilityLiveRegion="polite" style=\{caption\}>\{message\}<\/Text>/);
  assert.doesNotMatch(detail, /<ScrollView\b|<Animated\.ScrollView\b|onScroll=|useState\(|useEffect\(/);
  assert.match(scaffold, /type DetailProfile = \{\s*profile: 'detail';\s*[\s\S]*?stickySummary\?: boolean;[\s\S]*?fullWidthContent\?: boolean;\s*onDetailScroll\?: ScrollViewProps\['onScroll'\];\s*\}/);
  assert.match(scaffold, /const detailSticky = props.profile === 'detail' && props.stickySummary === true;/);
  const branch = scaffold.split("props.profile === 'detail' ? (")[1].split(') : (')[0];
  assert.match(scaffold, /const DetailScrollView = detailSticky \? Animated.ScrollView : ScrollView;/);
  assert.match(branch, /<DetailScrollView style=\{styles.screen\}/);
  assert.doesNotMatch(branch, /marginTop:|overflow: 'hidden'|stickyHeaderIndices=/);
  assert.match(branch, /contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets=\{false\}/);
  assert.match(branch, /removeClippedSubviews=\{detailSticky \? false : undefined\}/);
  assert.match(branch, /paddingTop: topBar.height \+ insets.top \+ settingsLayoutTokens.screenTopGap/);
  assert.match(branch, /paddingBottom: insets.bottom \+ settingsLayoutTokens.screenBottomGap/);
  assert.match(branch, /\{children\}\s*<\/DetailScrollView>/);
  assert.equal((branch.match(/<DetailScrollView\b/g) ?? []).length, 1);
  assert.doesNotMatch(branch, /<ScrollView\b|<Animated.ScrollView\b/);
  assert.match(scaffold, /topBar: \{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 \}/);
});

test('sticky summary keeps compact token-owned text insets and defers docked chrome to the shared surface', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  const tokens = read('src/shared/theme/tokens/components/transaction-history.ts');
  const hook = read('src/shared/ui/use-sticky-header-dock.ts');
  const tracker = read('src/shared/ui/sticky-header-dock.ts');
  assert.match(detail, /const summaryDock = useStickyHeaderDock\(settingsLayoutTokens.sectionGap\)/);
  assert.match(detail, /stickySummary fullWidthContent onDetailScroll=\{summaryDock.onScroll\}/);
  assert.match(detail, /<View style=\{styles.detailInset\} onLayout=\{summaryDock.onLeadingLayout\}>/);
  assert.doesNotMatch(detail, /stickyDivider|<SurfaceBackground\b|<BlurView\b/);
  assert.match(detail, /stickySummary: \{ paddingHorizontal: layout.cardHorizontalPadding, paddingVertical: transactionHistoryTokens.summary.paddingVertical, flexShrink: 0 \}/);
  assert.match(detail, /detailInset: \{ paddingHorizontal: layout.screenHorizontalPadding \}/);
  assert.match(detail, /historyContent: \{ gap: settingsLayoutTokens.sectionGap \}/);
  assert.match(detail, /summary: \{ padding: spacing.lg, gap: spacing.sm \}/);
  assert.match(tokens, /summary: \{ minHeight: size.dp48, paddingVertical: size.dp6, labelGap: size.dp2 \}/);
  assert.match(tracker, /headerY = y \+ height \+ gap;/);
  assert.match(tracker, /offsetY >= resolveStickyDockOffset\(headerY, topClearance\)/);
  assert.match(tracker, /if \(next === docked\) return;/);
  assert.match(hook, /tracker.setScrollOffset\(event.nativeEvent.contentOffset.y\)/);
  assert.match(hook, /tracker.measureLeading\(y, height, sectionGap\)/);
  assert.match(scaffold, /onScroll=\{props.onDetailScroll\} scrollEventThrottle=\{props.onDetailScroll \? 16 : undefined\}/);
  assert.match(scaffold, /paddingHorizontal: props.fullWidthContent \? 0 : layout.screenHorizontalPadding/);
});

test('sticky totals preserve their inset and height with square top corners, rounded bottom corners and docked hairline outline', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const surface = read('src/shared/ui/sticky-summary-surface.tsx');
  const hook = read('src/shared/ui/use-sticky-header-dock.ts');
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  assert.match(surface, /<Animated.View collapsable=\{false\} style=\{\[styles.surface,[\s\S]*?transform: \[\{ translateY \}\][\s\S]*?\{docked && <SurfaceBackground variant="sticky" \/>\}\s*\{children\}/);
  assert.match(surface, /docked \? styles.docked : \{ backgroundColor: colors.canvas \}/);
  assert.match(surface, /surface: \{ alignSelf: 'stretch', marginHorizontal: layout.screenHorizontalPadding, flexShrink: 0, minHeight: transactionHistoryTokens.summary.minHeight, justifyContent: 'center', zIndex: 1 \}/);
  assert.match(surface, /const dockedCorners = \{\s*borderTopLeftRadius: 0,\s*borderTopRightRadius: 0,\s*borderBottomLeftRadius: cardTokens\.radius,\s*borderBottomRightRadius: cardTokens\.radius,\s*\} as const;/);
  assert.match(surface, /docked: \{ \.\.\.dockedCorners, overflow: 'hidden' \}/);
  assert.match(surface, /outline: \{ \.\.\.dockedCorners, borderWidth: StyleSheet.hairlineWidth \}/);
  assert.doesNotMatch(surface, /borderRadius:\s*cardTokens\.radius/);
  assert.match(surface, /colors\[resolveSurfaceChrome\(resolvedSurfaceStyle\).borderRole\]/);
  assert.match(surface, /\{docked && <View accessible=\{false\} pointerEvents="none"\s*style=\{\[StyleSheet.absoluteFill, styles.outline, \{ borderColor \}\]\} \/>\}/);
  assert.equal((surface.match(/<SurfaceBackground\b/g) ?? []).length, 1);
  assert.doesNotMatch(surface, /flex: 1|height:|<Card\b|<BlurView\b/);
  assert.match(detail, /<\/Card>\s*<\/View>\s*<StickySummarySurface docked=\{summaryDock.docked\} translateY=\{summaryDock.translateY\}>/);
  assert.equal((detail.match(/<StickySummarySurface\b/g) ?? []).length, 1);
  assert.match(hook, /const topClearance = topBar.height \+ insets.top;/);
  assert.match(hook, /useNativeDriver: Platform.OS === 'ios' \|\| Platform.OS === 'android'/);
  assert.match(hook, /Animated.subtract\(\s*scrollY, resolveStickyDockOffset\(headerY, topClearance\),\s*\).interpolate\(\{ inputRange: \[0, 1\], outputRange: \[0, 1\], extrapolateLeft: 'clamp', extrapolateRight: 'extend' \}\)/);
  assert.match(hook, /tracker.setTopClearance\(topClearance\)/);
  assert.match(scaffold, /<\/ScrollBackdrop>\s*<View style=\{styles.topBar\}><TopBar/);
});

test('daily history has compact date, semantic directional amounts and recorded time', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const colors = read('src/shared/theme/tokens/semantic/colors.ts');
  const daily = detail.slice(detail.indexOf('model?.days.map'), detail.indexOf('{(!model ||'));
  assert.match(daily, /accessibilityLabel=\{day.date\}[\s\S]*?day.dayOfMonth\}[\s\S]*?day.weekday\}[\s\S]*?day.monthYear\}[\s\S]*?day.deposit\}[\s\S]*?day.withdraw\}/);
  assert.match(daily, /color: colors.transactionDeposit/);
  assert.match(daily, /color: colors.destructive/);
  assert.match(daily, /day.rows.map\(row => <SelectionRow key=\{row.id\} label=\{row.label\} subtitle=\{model.name\} density="history" separator=\{false\} showChevron=\{false\}/);
  assert.match(daily, /row.amount\}[\s\S]*?accessibilityLabel=\{'Recorded time: ' \+ row.time\}[^>]*>\{row.time\}<\/Text>/);
  assert.doesNotMatch(daily, /row.runningBalance|>Balance /);
  assert.match(colors, /transactionDeposit: accentPalette.blue.light.accent/);
  assert.match(colors, /transactionDeposit: accentPalette.blue.dark.accent/);
  assert.doesNotMatch(daily, /numberOfLines=|ellipsizeMode=|adjustsFontSizeToFit=/);
});

test('date header has the only full-width themed divider in the daily card', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const card = read('src/shared/ui/card.tsx');
  const surface = read('src/shared/theme/tokens/components/surface.ts');
  assert.match(detail, /const dividerColor = colors\[resolveSurfaceChrome\(resolvedSurfaceStyle\).borderRole\]/);
  assert.match(card, /colors\[resolveSurfaceChrome\(resolvedSurfaceStyle\).borderRole\]/);
  assert.match(surface, /rows: \{ padding: 0, gap: 0 \}/);
  assert.match(detail, /model\?\.days.map\(day => <Card key=\{day.date\} border="outline">\s*<View style=\{\[styles.columns, styles.dayHeader, \{ borderBottomColor: dividerColor \}\]\}>/);
  assert.match(detail, /dayHeader: \{ \.\.\.transactionHistoryTokens.header, alignItems: 'center', alignSelf: 'stretch', borderBottomWidth: StyleSheet.hairlineWidth \}/);
  assert.match(detail, /day.rows.map\(row => <SelectionRow[^>]*separator=\{false\}/);
  const daily = detail.slice(detail.indexOf('model?.days.map'), detail.indexOf('{(!model ||'));
  assert.equal((daily.match(/borderBottomColor:/g) ?? []).length, 1);
  assert.doesNotMatch(daily, /separator=\{(?:true|index[^}]*|row[^}]*)\}|\bseparator\s+(?![={])/);
});

test('history density reduces only the daily header and transaction rows without clipping text', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const row = read('src/shared/ui/selection-row.tsx');
  const tokens = read('src/shared/theme/tokens/components/transaction-history.ts');
  assert.match(detail, /density="history"/);
  assert.match(detail, /dayHeader: \{ \.\.\.transactionHistoryTokens.header,/);
  assert.match(detail, /dateGroup: \{[^}]*gap: transactionHistoryTokens.header.gap/);
  assert.match(row, /density = 'default'/);
  assert.match(row, /const history = density === 'history'/);
  assert.match(row, /row: \{ minHeight: settingsRow.minHeight, paddingVertical: settingsRow.paddingVertical,/);
  assert.match(row, /compactRow: \{ paddingVertical: settingsRow.compactPaddingVertical \}/);
  assert.match(row, /historyRow: \{ \.\.\.transactionHistoryTokens.row \}/);
  assert.equal((row.match(/history && styles.historyRow/g) ?? []).length, 2);
  assert.match(row, /\(compact \|\| history\) && styles.compactLabelGroup/);
  assert.match(tokens, /header: \{\s*minHeight: size.dp40,\s*paddingVertical: size.dp6,\s*paddingHorizontal: spacing.md,\s*gap: size.dp4,/);
  assert.match(tokens, /row: \{\s*minHeight: size.dp48,\s*paddingVertical: size.dp4,/);
  assert.doesNotMatch(tokens, /\bheight:|numberOfLines|ellipsizeMode/);
});

test('Bank detail reads persisted ordered metadata and writes only through the verified lifecycle runtime', () => {
  const hook = read('src/features/accounts/use-account-detail.ts');
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const history = read('src/data/accounts/shared-account-history.ts');
  assert.match(history, /inspectSharedAccountJournalInSession\(session\)/);
  assert.match(history, /loadVerifiedSharedHistory\(session\)/);
  assert.match(history, /paymentModes: lifecycle\?\.paymentModes \?\? bankSnapshots.get\(id\)\?\.command.paymentModes/);
  assert.match(history, /version === 4 \? await inspectSharedV4AccountJournalInSession\(session\) : await inspectSharedAccountJournalInSession\(session\)/);
  assert.match(history, /if \(pending.status !== 'empty'\) throw new Error\('Account recovery required'\)/);
  assert.match(history, /\.\.\.\(lifecycle \? \{ bankRevision: lifecycle.revision \} : \{\}\)/);
  assert.match(hook, /current\?\.history\?\.account.type === 'bank'/);
  assert.match(hook, /paymentModes.map\(mode => \(\{ id: mode.id, name: mode.name, kind: mode.kind, label:/);
  assert.match(detail, /<SavedBankPaymentModes rows=\{paymentModes\} actions=\{savedModeActions\} \/>/);
  assert.match(hook, /getSavedBankModeTarget\(current.history, snapshot.value, revision\)/);
  assert.match(hook, /runtime.manageBankPaymentMode\(intent, displayed.revision\)/);
  assert.doesNotMatch(detail, /expo-sqlite|cardNumber|pinCode/);
});

test('saved Bank detail puts verified linked mode count and shared Link action inside the balance card', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const hook = read('src/features/accounts/use-account-detail.ts');
  const content = detail.slice(detail.indexOf('<Card border="outline">'), detail.indexOf('</Card>') + '</Card>'.length);
  assert.match(content, /onPress=\{onOpenPaymentModes\}[\s\S]*?>\{paymentModes.length\} Linked Payment \{paymentModes.length === 1 \? 'Mode' : 'Modes'\}<[\s\S]*?<BankPaymentModeAddButton canAdd=\{canAddPaymentMode\} onAdd=\{onAddPaymentMode\} label="Link"/);
  assert.match(content, /accessibilityValue=\{\{ text: String\(paymentModes.length\) \}\}/);
  assert.match(bank, /accessibilityLabel=\{label \+ ' Payment Mode'\}/);
  assert.doesNotMatch(content, /paymentModes\.map|No linked payment modes|<SavedBankPaymentModes/);
  assert.match(detail, /overlay=\{paymentModes !== null && <BottomSheet[\s\S]*?<BankModeEditor \{\.\.\.modeEditor\} \/>[\s\S]*?<SavedBankPaymentModes rows=\{paymentModes\} actions=\{savedModeActions\} \/>/);
  assert.match(bank, /export function BankPaymentModeAddButton\(\{ canAdd, onAdd, label = 'Add' \}[\s\S]*?<Button label=\{label\}[\s\S]*?variant="outline" size="xs" width=\{accountFormTokens.paymentMode.addButtonWidth\}/);
  assert.match(bank, /<BankPaymentModeAddButton canAdd=\{canAdd\} onAdd=\{onAdd\}/);
  assert.match(hook, /requestedSheet\?\.accountId === accountId && requestedSheet\?\.retry === retry && requestedSheet\?\.revision === revision/);
  assert.match(hook, /return \(\) => \{ focus.current = false; focusEpoch.current\+\+; updateSheet\(null\); Keyboard.dismiss\(\); \}/);
  assert.match(hook, /canApply: !isSubmitting && action !== null && !!displayedIntent\(paymentSheet, action\)/);
  assert.match(detail, /!modeWritesAvailable && <Text style=\{caption\}>Adding payment modes/);
  assert.match(detail, /Adding payment modes to a saved bank account is not available yet/);
});

test('saved Bank sheet shares the form identity and enables separate Edit/Delete only with verified actions', () => {
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const list = bank.slice(bank.indexOf('export function SavedBankPaymentModes'), bank.indexOf('const styles ='));
  const form = bank.slice(bank.indexOf('export function BankPaymentModes'), bank.indexOf('export function BankModeEditor'));
  assert.match(list, /rows.map\(\(\{ id, name, kind, label \}\)/);
  assert.match(list, /<BankPaymentModeIdentity name=\{name\} kind=\{kind\} label=\{label\} \/>[\s\S]*?<Button iconOnly variant="outline" size="xs" tone="neutral" disabled[\s\S]*?<MaterialSymbol name="edit_line" size=\{accountFormTokens.leading.iconSize\}[\s\S]*?accessibilityLabel=\{'Edit ' \+ name\}[\s\S]*?<Button iconOnly variant="outline" size="xs" tone="destructive" disabled[\s\S]*?<ModeIcon name="remove"[\s\S]*?accessibilityLabel=\{'Delete ' \+ name\}/);
  assert.match(list, /No linked payment modes/);
  assert.match(list, /disabled=\{!actions\}/);
  assert.match(list, /onPress=\{\(\) => actions\?\.onEdit\(id\)\}/);
  assert.match(list, /onPress=\{\(\) => actions\?\.onDelete\(id\)\}/);
  assert.match(list, /!actions && <Text[^>]*>Editing and deleting saved payment modes is not available yet/);
  assert.doesNotMatch(list, /more_horiz|PopupMenu|<SelectionRow|>\{label\}<\/Text>/);
  assert.match(form, /<BankPaymentModeIdentity name=\{name\} kind=\{kind\} label=\{label\} \/>[\s\S]*?name="more_horiz"/);
  assert.doesNotMatch(form, /<Button iconOnly/);
});

test('saved Bank actions use the selected edit_line and smaller shared circles without shrinking touch targets', () => {
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const symbols = read('src/shared/ui/material-symbol.tsx');
  const tokens = read('src/shared/theme/tokens/components/button.ts');
  const formTokens = read('src/shared/theme/tokens/components/account-form.ts');
  const button = read('src/shared/ui/button.tsx');
  const saved = bank.slice(bank.indexOf('export function SavedBankPaymentModes'), bank.indexOf('const styles ='));
  const form = bank.slice(bank.indexOf('export function BankPaymentModes'), bank.indexOf('export function BankModeEditor'));
  assert.equal((saved.match(/<Button iconOnly variant="outline" size="xs"/g) ?? []).length, 2);
  assert.match(saved, /<MaterialSymbol name="edit_line" size=\{accountFormTokens.leading.iconSize\} color=\{color\}/);
  assert.match(symbols, /edit_line: \{\s*weight: 200, viewBox: '0 -960 960 960',\s*d: 'm392\.85-184 57-56H776v56H392\.85Z/);
  assert.match(formTokens, /leading: \{ iconSize: size.dp20/);
  assert.match(tokens, /xs: \{ visualHeight: size.dp30, touchHeight: size.dp44/);
  assert.match(button, /const width = circle \? metrics.touchHeight/);
  assert.match(button, /circle && \{ width: metrics.visualHeight, height: metrics.visualHeight/);
  assert.doesNotMatch(form, /edit_line|<Button iconOnly/);
});

test('shared account detail omits the history heading for all groups without dropping history cards or empty states', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  assert.doesNotMatch(detail, />Transaction History</);
  assert.match(detail, /model\?\.days.map\(day => <Card key=\{day.date\}/);
  assert.match(detail, /day.rows.map\(row => <SelectionRow/);
  assert.match(detail, /row.time/);
  assert.doesNotMatch(detail, /row.runningBalance/);
  assert.match(detail, /model \? 'No transactions' : 'History unavailable'/);
});

test('linked payment mode disclosure uses plain official arrows at 24dp with 2dp gap driven by the actual list sheet', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const hook = read('src/features/accounts/use-account-detail.ts');
  const icons = read('src/shared/ui/material-symbol.tsx');
  const tokens = read('src/shared/theme/tokens/components/account-form.ts');
  const trigger = detail.slice(detail.indexOf('<Pressable accessibilityRole="button" accessibilityLabel="Linked Payment Modes"'), detail.indexOf('<BankPaymentModeAddButton canAdd='));
  assert.match(detail, /const paymentModesExpanded = paymentSheet === 'list';/);
  assert.match(trigger, /accessibilityState=\{\{ expanded: paymentModesExpanded \}\} onPress=\{onOpenPaymentModes\}/);
  assert.match(trigger, /<MaterialSymbol name=\{paymentModesExpanded \? 'arrow_drop_down' : 'arrow_right'\}\s*size=\{accountFormTokens.paymentMode.disclosureIconSize\} color=\{colors.textPrimary\} \/>\s*<Text style=\{\[heading, styles.paymentHeadingLabel\]\}>\{paymentModes.length\} Linked Payment \{paymentModes.length === 1 \? 'Mode' : 'Modes'\}<\/Text>/);
  assert.doesNotMatch(trigger, /<Button|<View|border|background|radius|iconOnly/);
  assert.match(detail, /paymentHeading: \{ flex: 1, minWidth: 0, minHeight: accountFormTokens.touchSize, flexDirection: 'row', alignItems: 'center', gap: accountFormTokens.paymentMode.disclosureGap \}/);
  assert.match(detail, /paymentHeadingLabel: \{ flexShrink: 1 \}/);
  assert.match(tokens, /leading: \{ iconSize: size.dp20/);
  assert.match(tokens, /paymentMode: \{ disclosureIconSize: size.dp24, disclosureGap: size.dp2,/);
  assert.match(icons, /arrow_right: \{\s*weight: 200, viewBox: '0 -960 960 960',\s*d: 'M404-335\.69v-288\.62L548\.31-480 404-335\.69Z'/);
  assert.match(icons, /arrow_drop_down: \{\s*weight: 200, viewBox: '0 -960 960 960',\s*d: 'M480-411\.69 335\.69-556h288\.62L480-411\.69Z'/);
  assert.match(hook, /onOpenPaymentModes: \(\) => openPaymentSheet\('list'\)/);
  assert.match(hook, /function closePaymentSheet\(displayed: PaymentSheet \| null\) \{\s*if \(!displayed \|\| submitting.current \|\| sheetRef.current\?\.key !== displayed.key\) return;\s*Keyboard.dismiss\(\);\s*updateSheet\(null\);/);
  assert.match(detail, /onDismiss=\{onDismissPaymentSheet\}/);
});


test('saved mode confirmation binds exact sheet, runtime and stable IDs; no draft Apply or direct storage access', () => {
  const hook = read('src/features/accounts/use-account-detail.ts');
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  assert.match(hook, /!submitting.current && sheetRef.current === displayed/);
  assert.match(hook, /root.getSnapshot\(\) === snapshot/);
  assert.match(hook, /!__DEV__ \|\| !synthetic \|\| !currentSheet\(displayed\) \|\| !displayed.binding/);
  assert.match(hook, /now.runtime !== displayed.binding.runtime/);
  assert.match(hook, /prepareSavedBankModeIntent\(displayed.binding.target, now.runtime.getSnapshot\(\), action\)/);
  assert.match(hook, /displayed.kind === 'edit' && displayed.modeId/);
  assert.match(hook, /submitting.current = token;[^]*?tap\(\);[^]*?await runtime.manageBankPaymentMode\(intent, displayed.revision\)/);
  assert.match(hook, /focusEpoch.current !== epoch/);
  assert.match(hook, /usePreventRemove\(isSubmitting, \(\) => \{\}\)/);
  assert.match(detail, /dismissDisabled=\{isSubmitting\}/);
  assert.match(detail, /accessibilityLabel="Confirm delete payment mode"[^]*?onPress=\{deleteConfirmation.onConfirm\}/);
  assert.match(detail, /Only the linked payment mode is removed. Financial history is retained/);
  assert.doesNotMatch(hook, /type: 'apply'|type: 'remove'|expo-sqlite|Date.now\(|randomUUID\(/);
  assert.equal((detail.match(/<BottomSheet\b/g) ?? []).length, 1);
});
