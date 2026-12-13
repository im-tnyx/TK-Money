import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = file => readFileSync(file, 'utf8');

test('account rows open standalone detail by stable ID through existing navigation gate', () => {
  const screen = read('src/features/accounts/account-screen.tsx');
  const hook = read('src/features/accounts/integrated-account-overview-presentation.ts');
  const entry = read('src/features/accounts/native-v10-account-navigation.ts');
  const root = read('src/app/_layout.tsx');
  const route = read('src/app/account-detail.tsx');
  assert.match(screen, /onPress=\{\(\) => onOpenAccount\(row.id\)\}/);
  assert.match(root, /<Stack.Screen name="account-detail" options=\{\{ animation: reduceMotion \? 'none' : 'default' \}\}/);
  assert.match(route, /<BackdropTargetProvider><NativeV10AccountEntryRoute kind="detail" \/><\/BackdropTargetProvider>/);
  assert.match(hook, /kind: 'detail', source: 'saved', accountId/);
  assert.match(hook, /adapter.captureEntry\(shown, target, options.isFocused\)/);
  assert.match(entry, /entry.target.kind === 'detail' \? '\/account-detail'/);
  assert.match(entry, /params: \{ accountEntry: token \}/);
});

test('detail uses centered shared toolbar, daily card with date, deposit, withdraw and rows', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  assert.match(detail, /<ScreenScaffold profile="detail" toolbar=\{\{ title: model\?\.name \?\? 'Account', onBack, rightAction: usesCalendarMonth \? monthAction : undefined \}\}/);
  assert.match(detail, /'Deposit'[\s\S]*?>Withdraw<[\s\S]*?>Total<[\s\S]*?>Balance<[\s\S]*?visibleDays\?\.map/);
  assert.doesNotMatch(detail, />Transaction History</);
  assert.match(detail, /visibleDays\?\.map\(day => <Card key=\{day.date\}[\s\S]*?day.date\}[\s\S]*?day.deposit\}[\s\S]*?day.withdraw\}[\s\S]*?day.rows.map/);
  assert.doesNotMatch(detail, /useState\(|useEffect\(|expo-router|expo-sqlite|\/data\/|\/domain\//);
  const standalone = scaffold.split("props.profile === 'detail' ? (")[1].split(') : (')[0];
  assert.match(standalone, /paddingBottom: insets.bottom \+ settingsLayoutTokens.screenBottomGap/);
  assert.doesNotMatch(standalone, /bottomNavigation/);
});

test('detail reads saved source only while V10 is ready and cancels stale native route reads', () => {
  const hook = read('src/features/accounts/use-integrated-account-detail.ts');
  const root = read('src/platform/accounts/synthetic-accounts-owner.ts');
  assert.match(root, /async function readHistory[\s\S]*?snapshot.status !== 'shared'[\s\S]*?current.getSnapshot\(\).recovery \|\| current.getSnapshot\(\).bankRecovery[\s\S]*?readSharedV5AccountHistory\(sharedDb, accountId\) : await readSharedAccountHistory\(sharedDb, accountId\)/);
  assert.match(root, /target === 5 && \(current.getSnapshot\(\).busy \|\| current.getSnapshot\(\).revision !== revision\)/);
  assert.doesNotMatch(hook, /\.create\(|\.manage\(|\.commit\(|expo-sqlite|\/data\//);
  const binding = read('src/features/accounts/integrated-account-detail-binding.ts');
  assert.match(binding, /entry.target.source !== 'saved'/);
  assert.match(binding, /adapter.getStatus\(shown\).entryAllowed/);
  assert.match(hook, /binding.read\(ticket, selected, focused\)/);
  assert.match(hook, /if \(current\(\)\) setRead/);
  assert.match(hook, /return \(\) => \{ if \(activeRead.current === selection\) activeRead.current = null; \}/);
  assert.doesNotMatch(hook + binding, /sampleAccountHistory|useSyntheticAccountsRoot/);
});

test('detail renders one non-sticky monthly summary card with account balance and existing bank actions', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  const top = detail.slice(detail.indexOf('<Card border="outline">'), detail.indexOf('{visibleDays?.map'));
  assert.equal((top.match(/<Card\b/g) ?? []).length, 1);
  assert.match(top, /activity\?\.deposit[\s\S]*?activity\?\.withdraw[\s\S]*?activity\?\.total[\s\S]*?model\?\.balance/);
  assert.match(top, /summaryRow[\s\S]*?!isCreditCard && <>[\s\S]*?styles.summaryDivider[\s\S]*?BankPaymentModeAddButton[\s\S]*?CreditCardDetailSection/);
  assert.doesNotMatch(detail, /StickySummarySurface|useStickyHeaderDock|stickySummary|fullWidthContent|onDetailScroll|detailInset/);
  assert.match(detail, /summaryRow: \{ flexDirection: 'row', alignItems: 'stretch' \}/);
  assert.match(detail, /summaryGap: \{ flexGrow: 1, flexShrink: 0, flexBasis: 0, minWidth: transactionHistoryTokens.accountCard.columnGap, alignItems: 'center' \}/);
  assert.match(detail, /summaryDivider: \{ flex: 1, width: StyleSheet.hairlineWidth \}/);
  assert.match(detail, /summaryColumn: \{ flexGrow: 0, flexShrink: 1, minWidth: 0,/);
  const summary = top.slice(top.indexOf('<View style={styles.summaryRow}>'), top.indexOf('{paymentModes !== null'));
  assert.equal((summary.match(/style=\{styles.summaryColumn\}/g) ?? []).length, 4);
  assert.equal((summary.match(/accessible=\{false\} pointerEvents="none" style=\{styles.summaryGap\}/g) ?? []).length, 3);
  assert.match(summary, /styles.summaryColumn[\s\S]*?styles.summaryGap[\s\S]*?styles.summaryColumn[\s\S]*?styles.summaryGap[\s\S]*?styles.summaryColumn[\s\S]*?!isCreditCard && <>[\s\S]*?styles.summaryGap[\s\S]*?styles.summaryDivider[\s\S]*?styles.summaryColumn/);
  assert.doesNotMatch(summary, /numberOfLines|ellipsizeMode|adjustsFontSizeToFit/);
  assert.match(detail, /summaryStart: \{ textAlign: I18nManager.isRTL \? 'right' : 'left' \}/);
  assert.match(detail, /summaryEnd: \{ textAlign: I18nManager.isRTL \? 'left' : 'right' \}/);
  assert.match(top, /\[caption, styles.summaryStart\]\}>\{isCreditCard \? 'Credit' : 'Deposit'\}/);
  assert.match(top, /\[amount, styles.summaryStart, \{ color: colors.transactionDeposit \}\]\}>\{activity\?.deposit/);
  assert.match(top, /\[caption, styles.summaryEnd\]\}>Balance<\/Text>/);
  assert.match(top, /\[balance, styles.summaryEnd\]\}>\{model\?\.balance/);
  assert.match(top, /\[caption, styles.center\]\}>Withdraw<\/Text>[\s\S]*?\[amount, styles.center, \{ color: colors.destructive \}\]\}>\{activity\?.withdraw/);
  assert.match(top, /\[caption, isCreditCard \? styles.summaryEnd : styles.center\]\}>Total<\/Text>[\s\S]*?\[amount, isCreditCard \? styles.summaryEnd : styles.center\]\}>\{activity\?\.total/);
  assert.match(detail, /balanceCard: \{ paddingHorizontal: layout.cardHorizontalPadding, paddingVertical: spacing.md, gap: spacing.lg \}/);
  assert.match(scaffold, /paddingHorizontal: props.fullWidthContent \? 0 : layout.screenHorizontalPadding/);
  assert.match(scaffold, /const DetailScrollView = detailSticky \? Animated.ScrollView : ScrollView;/);
  assert.match(scaffold, /topBar: \{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 \}/);
});

test('credit detail has limit gauge, one-row payment actions and guarded live reminders', () => {
  const section = read('src/features/accounts/credit-card-detail-section.tsx');
  assert.match(section, /Outstanding[\s\S]*?utilisation.status[\s\S]*?Total Limit[\s\S]*?styles.track[\s\S]*?Amount Due[\s\S]*?label="Pay"[\s\S]*?Manage Reminders/);
  assert.match(section, /CreditUtilisationGauge/);
  assert.match(section, /label="Pay" size="sm" disabled/);
  assert.match(section, /footer=\{sheet === 'reminders' \? <Button label="Save" variant="filled" size="md" width="full" disabled=\{!reminders.canSave\} onPress=\{reminders.save\}/);
  assert.equal((section.match(/<Button label="Save"/g) ?? []).length, 1);
  assert.doesNotMatch(section.slice(section.indexOf("function ReminderDraft")), /<Button label="Save"/);
  assert.doesNotMatch(section, /StyleSheet\.absoluteFillObject/);
  assert.match(section, /name="schedule"[\s\S]*?formatDays\(row.days\)[\s\S]*?formatTime\(row.minutes\)[\s\S]*?Delete reminder/);
  assert.doesNotMatch(section, /expo-notifications|expo-sqlite|AsyncStorage/);
});

test('daily history has compact date, semantic directional amounts and recorded time', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const colors = read('src/shared/theme/tokens/semantic/colors.ts');
  const daily = detail.slice(detail.indexOf('visibleDays?.map'), detail.indexOf('{!model &&'));
  assert.match(daily, /accessibilityLabel=\{day.date\}[\s\S]*?day.dayOfMonth\}[\s\S]*?day.weekday\}[\s\S]*?day.monthYear\}[\s\S]*?day.deposit\}[\s\S]*?day.withdraw\}/);
  assert.match(daily, /color: colors.transactionDeposit/);
  assert.match(daily, /color: colors.destructive/);
  assert.match(daily, /day.rows.map\(row => <SelectionRow key=\{row.id\} label=\{row.label\} subtitle=\{row.subtitle\} density="history" separator=\{false\} showChevron=\{false\}/);
  assert.match(daily, /row.amount\}[\s\S]*?accessibilityLabel=\{'Recorded time: ' \+ row.time\}[^>]*>\{row.time\}<\/Text>/);
  assert.match(daily, /leading=\{<View accessible=\{false\} style=\{\[styles.movementIcon, \{ backgroundColor: colors.surfaceBorder \}\]\}>\s*<MaterialTabIcon name="more_horiz" weight=\{300\} size=\{transactionHistoryTokens.leading.iconSize\} color=\{colors.textSecondary\} \/>/);
  assert.doesNotMatch(daily, /onPress=|<Pressable|PopupMenu/);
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
  assert.match(detail, /visibleDays\?\.map\(day => <Card key=\{day.date\} border="outline">\s*<View style=\{\[styles.columns, styles.dayHeader, \{ borderBottomColor: dividerColor \}\]\}>/);
  assert.match(detail, /dayHeader: \{ \.\.\.transactionHistoryTokens.header, alignItems: 'center', alignSelf: 'stretch', borderBottomWidth: StyleSheet.hairlineWidth \}/);
  assert.match(detail, /day.rows.map\(row => <SelectionRow[^>]*separator=\{false\}/);
  const daily = detail.slice(detail.indexOf('visibleDays?.map'), detail.indexOf('{!model &&'));
  assert.equal((daily.match(/borderBottomColor:/g) ?? []).length, 1);
  assert.match(daily, /\/>\)\}\s*<View accessible=\{false\} pointerEvents="none" style=\{styles.dayCardBottomSpace\} \/>\s*<\/Card>\)\}/);
  assert.equal((detail.match(/style=\{styles.dayCardBottomSpace\}/g) ?? []).length, 1);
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
  assert.match(tokens, /header: \{\s*minHeight: size.dp40,\s*paddingVertical: size.dp6,\s*paddingHorizontal: layout.cardHorizontalPadding,\s*gap: size.dp4,/);
  assert.match(tokens, /row: \{\s*minHeight: size.dp48,\s*paddingVertical: size.dp4,\s*paddingHorizontal: layout.cardHorizontalPadding,/);
  assert.match(detail, /dateGroup: \{ flex: 2, minWidth: 0, flexDirection: 'row'/);
  assert.match(row, /labelGroup: \{ flex: 1, minWidth: 0,/);
  assert.match(detail, /dayAmount: \{ flex: 1, minWidth: 0, textAlign: 'right' \}/);
  assert.match(detail, /movementAmounts: \{ flexShrink: 1, minWidth: 0, alignItems: 'flex-end' \}/);
  assert.match(detail, /right: \{ textAlign: 'right' \}/);
  assert.match(tokens, /cardBottomPadding: size.dp4,/);
  assert.match(detail, /dayCardBottomSpace: \{ height: transactionHistoryTokens.cardBottomPadding \}/);
  assert.match(tokens, /leading: \{ size: size.dp36, iconSize: size.dp20, radius: radius.full \}/);
  assert.match(detail, /movementIcon: \{ width: transactionHistoryTokens.leading.size, height: transactionHistoryTokens.leading.size,\s*borderRadius: transactionHistoryTokens.leading.radius, flexShrink: 0, alignItems: 'center', justifyContent: 'center' \}/);
  assert.match(detail, /style=\{\[amount, styles.right, \{ color: row.direction/);
  assert.match(detail, /style=\{\[caption, styles.right, financialFontStyle\('400'\)\]\}/);
  assert.doesNotMatch(tokens, /\bheight:|numberOfLines|ellipsizeMode/);
});

test('Bank detail reads persisted ordered metadata and writes only through the verified lifecycle runtime', () => {
  const hook = read('src/features/accounts/use-integrated-account-detail.ts');
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const history = read('src/data/accounts/shared-account-history.ts');
  assert.match(history, /inspectSharedAccountJournalInSession\(session\)/);
  assert.match(history, /loadVerifiedSharedHistory\(session\)/);
  assert.match(history, /paymentModes: lifecycle\?\.paymentModes \?\? bankSnapshots.get\(id\)\?\.command.paymentModes/);
  assert.match(history, /version === 4 \? await inspectSharedV4AccountJournalInSession\(session\) : await inspectSharedAccountJournalInSession\(session\)/);
  assert.match(history, /if \(pending.status !== 'empty'\) throw new Error\('Account recovery required'\)/);
  assert.match(history, /\.\.\.\(lifecycle \? \{ bankRevision: lifecycle.revision \} : \{\}\)/);
  assert.match(detail, /<SavedBankPaymentModes rows=\{paymentModes\} actions=\{visible \? savedModeActions : null\} \/>/);
  assert.doesNotMatch(detail, /expo-sqlite|cardNumber|pinCode/);
  const binding = read('src/features/accounts/integrated-account-detail-binding.ts');
  assert.match(binding, /verified.history.account.type === 'bank' \? verified.history.paymentModes.map/);
  assert.match(binding, /getSavedBankModeTarget\(verified.history, verified.entry.snapshot.value,/);
  assert.match(binding, /runtime.manageBankPaymentMode\(intent, verified.entry.snapshot.value.revision\)/);
  assert.match(hook, /binding.project\(verified, preferences, month.month\)/);
});

test('saved Bank detail puts verified linked mode count and shared Link action inside the balance card', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const hook = read('src/features/accounts/use-integrated-account-detail.ts');
  const content = detail.slice(detail.indexOf('<Card border="outline">'), detail.indexOf('</Card>') + '</Card>'.length);
  assert.match(content, /onPress=\{onOpenPaymentModes\}[\s\S]*?>\{paymentModes\.length === 0 \? 'Linked Payment Modes' : `\$\{paymentModes\.length\} Linked Payment \$\{paymentModes\.length === 1 \? 'Mode' : 'Modes'\}`\}<[\s\S]*?<BankPaymentModeAddButton canAdd=\{canAddPaymentMode\} onAdd=\{onAddPaymentMode\} label="Link"/);
  assert.match(content, /accessibilityValue=\{\{ text: String\(paymentModes.length\) \}\}/);
  assert.match(bank, /accessibilityLabel=\{label \+ ' Payment Mode'\}/);
  assert.doesNotMatch(content, /paymentModes\.map|No linked payment modes|<SavedBankPaymentModes/);
  assert.match(detail, /overlay=\{<AccountDetailSheet monthPicker=\{monthPicker\} paymentModes=\{paymentModes\} paymentSheet=\{paymentSheet\}/);
  assert.match(detail, /<BottomSheet visible=\{visible\} contentMounted[\s\S]*?<BankModeEditor \{\.\.\.modeEditor\} disabled=\{!visible \|\| modeEditor.disabled\}[\s\S]*?<SavedBankPaymentModes rows=\{paymentModes\} actions=\{visible \? savedModeActions : null\} \/>/);
  assert.match(bank, /export function BankPaymentModeAddButton\(\{ canAdd, onAdd, label = 'Add' \}[\s\S]*?<Button label=\{label\}[\s\S]*?variant="outline" size="xs" width=\{accountFormTokens.paymentMode.addButtonWidth\}/);
  assert.match(bank, /<BankPaymentModeAddButton canAdd=\{canAdd\} onAdd=\{onAdd\}/);
  assert.match(detail, /!modeWritesAvailable && <Text style=\{caption\}>Adding payment modes/);
  assert.match(detail, /Adding payment modes to a saved bank account is not available yet/);
  assert.match(hook, /requestedSheet.verified === verified &&\s*requestedSheet.preferences === preferences/);
  assert.match(hook, /focusRef.current = null;\s*activeRead.current = null;\s*updateSheet\(null\);\s*Keyboard.dismiss\(\)/);
  assert.match(hook, /canApply: !isSubmitting && action !== null && !!binding\?\.modeIntent\(paymentSheet.verified, action\)/);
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

test('shared account detail hides verified empty history while preserving recorded cards and unavailable history', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  assert.doesNotMatch(detail, />Transaction History</);
  assert.match(detail, /visibleDays\?\.map\(day => <Card key=\{day.date\}/);
  assert.match(detail, /day.rows.map\(row => <SelectionRow/);
  assert.match(detail, /row.time/);
  assert.doesNotMatch(detail, /row.runningBalance/);
  assert.doesNotMatch(detail, /No transactions|Posted movements for this account will appear here|visibleDays\?\.length === 0/);
  assert.match(detail, /\{!model && <Card border="outline">[\s\S]*?>History unavailable<\/Text>[\s\S]*?>Verified account history is required\.<\/Text>/);
  assert.match(detail, /\{onRetry && <Button label="Retry history"/);
});

test('linked payment mode disclosure uses stable compact SVG geometry with a 6dp gap and follows the actual list sheet', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const hook = read('src/features/accounts/use-integrated-account-detail.ts');
  const icons = read('src/shared/ui/material-symbol.tsx');
  const tokens = read('src/shared/theme/tokens/components/account-form.ts');
  const trigger = detail.slice(detail.indexOf('<Pressable accessibilityRole="button" accessibilityLabel="Linked Payment Modes"'), detail.indexOf('<BankPaymentModeAddButton canAdd='));
  assert.match(detail, /const paymentModesExpanded = paymentSheet === 'list';/);
  assert.match(trigger, /accessibilityState=\{\{ expanded: paymentModesExpanded, disabled: processing \}\} disabled=\{processing\} onPress=\{onOpenPaymentModes\}/);
  assert.match(trigger, /<MaterialSymbol name=\{paymentModesExpanded \? 'arrow_drop_down' : 'arrow_right'\}\s*size=\{accountFormTokens.paymentMode.disclosureIconSize\} color=\{colors.textPrimary\} presentation="tight-disclosure" \/>\s*<Text style=\{\[heading, styles.paymentHeadingLabel\]\}>\{paymentModes\.length === 0 \? 'Linked Payment Modes' : `\$\{paymentModes\.length\} Linked Payment \$\{paymentModes\.length === 1 \? 'Mode' : 'Modes'\}`\}<\/Text>/);
  assert.doesNotMatch(trigger, /<Button|<View|border|background|radius|iconOnly/);
  assert.match(detail, /paymentHeading: \{ flex: 1, minWidth: 0, minHeight: accountFormTokens.touchSize, flexDirection: 'row', alignItems: 'center', gap: accountFormTokens.paymentMode.disclosureGap \}/);
  assert.match(detail, /paymentHeadingLabel: \{ flexShrink: 1 \}/);
  assert.match(icons, /name: TightDisclosureSymbolName; weight\?: never; presentation: 'tight-disclosure'/);
  assert.match(icons, /resolveDisclosureOpticalGeometry\(props.name, size\)/);
  assert.match(icons, /<MaterialGlyph size=\{size\} color=\{color\} viewBox=\{viewBox\} d=\{symbol.d\} canvasWidth=\{canvasWidth\} \/>/);
  assert.match(tokens, /leading: \{ iconSize: size.dp20/);
  assert.match(tokens, /paymentMode: \{ disclosureIconSize: size.dp32, disclosureGap: size.dp6,/);
  assert.match(icons, /arrow_right: \{\s*weight: 200, viewBox: '0 -960 960 960',\s*d: 'M404-335\.69v-288\.62L548\.31-480 404-335\.69Z'/);
  assert.match(icons, /arrow_drop_down: \{\s*weight: 200, viewBox: '0 -960 960 960',\s*d: 'M480-411\.69 335\.69-556h288\.62L480-411\.69Z'/);
  assert.match(hook, /onOpenPaymentModes: \(\) => openPaymentSheet\('list'\)/);
  assert.match(detail, /onDismiss=\{monthPicker \? monthPicker.onDismiss : onDismissPaymentSheet\}/);
  assert.match(hook, /function closePaymentSheet\(displayed: Sheet \| null\) \{\s*if \(!displayed \|\| submitting.current \|\| sheetRef.current\?\.key !== displayed.key \|\| !focused\(\)\) return;\s*updateSheet\(null\);\s*Keyboard.dismiss\(\)/);
});


test('saved mode confirmation binds exact sheet, runtime and stable IDs; no draft Apply or direct storage access', () => {
  const hook = read('src/features/accounts/use-integrated-account-detail.ts');
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  assert.match(detail, /dismissDisabled=\{!visible \|\| isSubmitting\}/);
  assert.match(detail, /accessibilityLabel="Confirm delete payment mode"[^]*?onPress=\{deleteConfirmation.onConfirm\}/);
  assert.match(detail, /Only the linked payment mode is removed. Financial history is retained/);
  assert.equal((detail.match(/<BottomSheet\b/g) ?? []).length, 1);
  const binding = read('src/features/accounts/integrated-account-detail-binding.ts');
  assert.match(hook, /!submitting.current && sheetRef.current === displayed/);
  assert.match(hook, /displayed.verified === verified && displayed.preferences === preferences && liveRead\(\)/);
  assert.match(binding, /if \(!intent \|\| !selected\(\) \|\| !currentRead\(verified\)\) return null/);
  assert.match(binding, /runtime.manageBankPaymentMode\(intent, verified.entry.snapshot.value.revision\)/);
  assert.match(hook, /displayed.kind === 'edit' && displayed.modeId/);
  assert.match(hook, /usePreventRemove\(paymentSheet !== null \|\| isSubmitting \|\| month.picker !== null/);
  assert.doesNotMatch(hook, /type: 'apply'|type: 'remove'|expo-sqlite|Date.now\(|randomUUID\(/);
});

test('integrated Detail reuses the existing screen with a pinned saved entry and exact read selection', () => {
  const host = read('src/features/accounts/isolated-v10-integrated-account-detail-screen.tsx');
  const hook = read('src/features/accounts/use-integrated-account-detail.ts');
  const binding = read('src/features/accounts/integrated-account-detail-binding.ts');
  const provider = read('src/platform/accounts/accounts-provider.tsx');
  const route = read('src/app/account-detail.tsx');
  assert.match(host, /<AccountDetailScreen \{\.\.\.useIntegratedAccountDetail\(adapter, entry, onExit, isSceneCurrent\)\} \/>/);
  assert.match(hook, /useState\(\(\) => \(\{ adapter, entry, binding: bindIntegratedAccountDetail\(adapter, entry, isSceneCurrent\) \}\)\)/);
  assert.match(hook, /useSyncExternalStore\(initial.adapter.subscribe, initial.adapter.getSnapshot, initial.adapter.getSnapshot\)/);
  assert.match(binding, /entry.target.kind !== 'detail' \|\| entry.target.source !== 'saved' \|\|\s*!adapter.isEntryCurrent\(entry, isSceneCurrent\)/);
  assert.match(binding, /adapter.getRuntime\(shown\) === runtime/);
  assert.match(binding, /if \(ticket\) \{ selection = ticket; activeRead = null; verifiedRead = null; \}/);
  assert.match(binding, /activeRead === request && selected\(\) && isCurrent\(ticket, focused\)/);
  assert.match(binding, /adapter.readDetail\(ticket, current, focused\)/);
  assert.match(binding, /verifiedRead === verified && isCurrent\(verified.entry, \(\) => true\)/);
  assert.match(binding, /buildAccountDetail\(target.accountId, verified.history, money => formatAccountAmount\(money, preferences\), month\)/);
  assert.match(hook, /activeRead.current === selection && retryRef.current === retry/);
  assert.match(hook, /read.selection.ticket.snapshot === shown/);
  assert.match(hook, /focusRef.current === focus && navigation.isFocused\(\) && isSceneCurrent\(\)/);
  assert.doesNotMatch(host + hook + binding, /useSyntheticAccountsRoot\(|sampleAccountHistory\(|createIsolatedV10AccountComposition\(|createIntegratedAccountScreenAdapter\(|expo-sqlite|\/data\//);
  assert.doesNotMatch(provider, /IsolatedV10IntegratedAccountDetailScreen|useIntegratedAccountDetail/);
  assert.match(route, /<NativeV10AccountEntryRoute kind="detail"/);
});

test('integrated Bank mode actions use verified row and revision, one claim and stale sheet rejection', () => {
  const hook = read('src/features/accounts/use-integrated-account-detail.ts');
  const binding = read('src/features/accounts/integrated-account-detail-binding.ts');
  assert.match(binding, /getSavedBankModeTarget\(verified.history, verified.entry.snapshot.value,\s*verified.entry.snapshot.value.revision\)/);
  assert.match(binding, /prepareSavedBankModeIntent\(bank, verified.entry.snapshot.value, action\)/);
  assert.match(binding, /if \(!intent \|\| !selected\(\) \|\| !currentRead\(verified\)\) return null;/);
  assert.match(binding, /const result = runtime.manageBankPaymentMode\(intent, verified.entry.snapshot.value.revision\);[\s\S]*?if \(adapter.getSnapshot\(\) === verified.entry.snapshot\) \{[\s\S]*?return null;\s*\}[\s\S]*?try \{ onAdmitted\(\); \}/);
  assert.match(hook, /!submitting.current && sheetRef.current === displayed/);
  assert.match(hook, /displayed.verified === verified && displayed.preferences === preferences && liveRead\(\)/);
  assert.match(hook, /submitting.current = token;[\s\S]*?binding.dispatchMode\(displayed.verified, action, selected, tap\)/);
  assert.match(hook, /usePreventRemove\(paymentSheet !== null \|\| isSubmitting \|\| month.picker !== null, \(\) => \{\s*if \(!submitting.current && month.isOpen\(\)\) month.close\(\);\s*else if \(paymentSheet\) closePaymentSheet\(paymentSheet\);/);
  assert.match(hook, /if \(!completionCurrent\(\)\) return;/);
  assert.match(hook, /if \(submitting.current === token\) \{/);
  assert.match(hook, /focusRef.current = null;\s*activeRead.current = null;\s*updateSheet\(null\);\s*Keyboard.dismiss\(\)/);
  assert.match(hook, /gate.current.open\(\(\) => live.current.onExit\(initial.entry\), \(\) => \{\}\)/);
  assert.doesNotMatch(hook + binding, /\.stage\(|\.commit\(|\.manageBank\(|\.manageCash\(|\.manageBankMetadata\(|router\.replace\(/);
});

test('Detail month pill uses one shared calendar sheet and verified monthly projection in the live and explicit fixture controllers', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const integrated = read('src/features/accounts/use-integrated-account-detail.ts');
  const month = read('src/features/accounts/use-account-detail-month.ts');
  const binding = read('src/features/accounts/integrated-account-detail-binding.ts');
  assert.match(detail, /rightAction: usesCalendarMonth \? monthAction : undefined/);
  assert.doesNotMatch(detail, /Monthly summary:/);
  assert.match(detail, /overlay=\{<AccountDetailSheet monthPicker=\{monthPicker\} paymentModes=\{paymentModes\} paymentSheet=\{paymentSheet\}/);
  assert.match(detail, /<BottomSheet visible=\{visible\} contentMounted[\s\S]*?\{monthPicker \? <CalendarDateChoices \{\.\.\.monthPicker\} periodOnly \/> : modeEditor \?/);
  const calendar = read('src/features/accounts/calendar-date-choices.tsx');
  const older = read('src/features/accounts/use-isolated-v9-account-read.ts');
  assert.match(calendar, /\{!periodOnly && <Pressable accessibilityRole="button" accessibilityLabel="Show dates"/);
  assert.match(calendar, /navigation.map\(/);
  assert.match(month, /navigation: \(\['month', 'year'\] as const\).map/);
  assert.match(month, /calendarPeriodChoices\(picker\).map/);
  assert.match(month, /if \(!isCurrent\(displayed\) \|\| \(intent.type === 'mode' && intent.mode === 'date'\)\) return false/);
  assert.match(month, /calendarYearPageYears\(displayed.yearPageStart\).includes\(value\)/);
  assert.match(month, /navigateCalendarPicker\(chosen, \{ type: 'mode', mode: 'month' \}\)/);
  assert.match(month, /page: calendarPageIndex\(active\)/);
  assert.match(month, /onStep: \(step: CalendarStep\) => navigate\(active, \{ type: 'step', part: pagePart, step \}\)/);
  assert.match(older, /monthPicker: model \? month.picker : null/);
  assert.match(older, /buildAccountDetail\(selection.id, read.history, money => formatAccountAmount\(money, preferences\), month.month\)/);
  assert.match(older, /if \(month.isOpen\(\)\) \{ month.close\(\); return; \}/);
  for (const controller of [integrated, older]) {
    assert.match(controller, /monthAction: \{ label: month.label, accessibilityLabel: 'Choose summary month, ' \+ month.fullLabel,[\s\S]*?onPress: month.open \}/);
    assert.doesNotMatch(controller, /trailingIcon: 'arrow_drop_down'/);
  }
  assert.match(month, /selection && selection.scope === scope \? selection.month : currentAccountMonth\(\)/);
  assert.match(month, /CALENDAR_MONTHS\[parts.month - 1\]\.slice\(0, 3\) \+ ' ' \+ String\(parts.year\)\.padStart\(4, '0'\)\.slice\(-2\)/);
  assert.match(month, /pickerRef.current === displayed &&\s*live.current.scope === displayed.scope && live.current.read === displayed.read && live.current.canOpen\(\)/);
  assert.match(month, /if \(active && \(active.scope !== scope \|\| active.read !== read\)\) close\(\)/);
  assert.match(month, /useFocusEffect\(useCallback\(\(\) => close, \[scope, close\]\)\)/);
  assert.match(month, /if \(displayed.mode !== 'month'\) return;\s*const next = encodeCalendarDate\(displayed.year, value, 1\)/);
  assert.match(month, /setSelection\(\{ scope: displayed.scope, month: selected \}\)/);
  assert.match(integrated, /binding.project\(verified, preferences, month.month\)/);
  assert.match(binding, /buildAccountDetail\(target.accountId, verified.history, money => formatAccountAmount\(money, preferences\), month\)/);
  for (const controller of [integrated]) {
    assert.match(controller, /if \(month.isOpen\(\) \|\|/);
    assert.match(controller, /disabled: !model \|\| !verified \|\| processing \|\| paymentSheet !== null \|\| month.picker !== null, onPress: month.open/);
    assert.match(controller, /if \(month.isOpen\(\)\) \{ month.close\(\); return; \}/);
  }
  assert.doesNotMatch(month, /expo-sqlite|\/data\/|manageBank|readHistory\(|create.*Owner|setTimeout|setInterval/);
});

test('Credit card uses a configured cycle inside the existing summary, not a calendar month or statement', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const picker = read('src/features/accounts/credit-card-billing-selector.tsx');
  const projection = read('src/features/accounts/account-detail-model.ts');
  const section = read('src/features/accounts/credit-card-detail-section.tsx');
  assert.match(detail, /usesCalendarMonth = !usesMonthlyCards && !isCreditCard/);
  assert.match(projection, /activity = isCreditCard \? cycle : model\?\.monthly/);
  assert.match(projection, /model\?\.days.filter\(day => day.date >= cycle.start && day.date <= cycle.end\)/);
  assert.match(detail, /<CreditCardBillingSelector key=\{model.accountId\} cycles=\{model.cardBillingCycles\}/);
  assert.match(detail, /!isCreditCard && <>[\s\S]*?>Balance<\/Text>/);
  assert.match(section, /<Text style=\{caption\}>Outstanding<\/Text>\s*<View style=\{styles.inline\}>\s*<Text style=\{amount\}>\{card.outstanding/);
  assert.match(picker, /title="Billing Cycle"/);
  assert.match(picker, /Configured date ranges for recorded activity, not verified issuer statements/);
  assert.match(projection, /selection.accountId === model\?\.accountId/);
  assert.match(projection, /cycles\?\.find\(item => item.end === selection.end\)/);
  assert.match(picker, /Billing cycle unavailable. Showing all recorded movements/);
  assert.doesNotMatch(picker, /expo-sqlite|\.commit\(|\.stage\(|label="Pay"/);
});


test('empty transaction sections omit placeholders and preserve actual Investment movements and Loan schedules', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const projection = read('src/features/accounts/account-detail-model.ts');
  const investment = read('src/features/accounts/investment-detail-section.tsx');
  const loan = read('src/features/accounts/loan-detail-section.tsx');
  assert.doesNotMatch(detail + investment + loan, /No transactions|Posted movements for this account will appear here|No remaining scheduled installments or recorded movements to preview/);
  assert.match(detail, /\{visibleDays\?\.map\(day => <Card key=\{day.date\} border="outline">/);
  assert.match(detail, /\{!model && <Card border="outline">/);
  assert.match(projection, /model\?\.days.filter\(day => day.date >= cycle.start && day.date <= cycle.end\)/);
  assert.match(investment, /const months = \[\.\.\.buildPostedMovementMonths\(model.days\)\]\.reverse\(\)/);
  assert.match(investment, /\{months.length > 0 && <View style=\{styles.row\}>[\s\S]*?Investment &amp; Transactions[\s\S]*?open\('history'\)[\s\S]*?<\/View>\}\s*\{preview.map\(month => <MonthlyCard[^>]*\/>\)\}/);
  assert.match(loan, /const months = buildLoanMonthlyCards\(loan\?\.schedule \?\? \[\], model.days\)/);
  assert.match(loan, /\{months.length > 0 && <View style=\{styles.row\}>[\s\S]*?EMI &amp; Transactions[\s\S]*?open\('schedule'\)[\s\S]*?<\/View>\}\s*\{preview.map\(month => <MonthlyCard[^>]*\/>\)\}/);
  for (const section of [investment, loan]) {
    assert.doesNotMatch(section, /preview.length \?/);
    assert.match(section, /(?:months|historyMonths).slice\(currentPage \* monthPageSize, \(currentPage \+ 1\) \* monthPageSize\)/);
    assert.match(section, /<BottomSheet visible=\{sheet !== null\} contentMounted=\{sheet !== null\}/);
  }
});


test('Loan renders a single next scheduled EMI directly after the summary and before recorded history, with full schedule available', () => {
  const loan = read('src/features/accounts/loan-detail-section.tsx');
  const projection = read('src/features/accounts/loan-monthly-presentation.ts');
  const preview = projection.slice(projection.indexOf('export function previewLoanMonthlyCards'));
  assert.match(preview, /orderLoanMonthlyCardsForDisplay\(months\)\.find\(month => month.posted.length > 0\)/);
  assert.match(preview, /latestPosted \? \[Object.freeze\(\{ \.\.\.latestPosted, scheduled: Object.freeze\(\[\]\) \}\)\] : \[\]/);
  assert.doesNotMatch(preview, /slice\(0, 3\)|throughConfirmation/);
  assert.match(loan, /<\/Card>\s*\{loan.nextScheduled && <Card border="outline">[\s\S]*?<Metric label="Next Scheduled EMI" value=\{loan.nextScheduled.payment\}[\s\S]*?<\/Card>\}[\s\S]*?preview.map\(month => <MonthlyCard/);
  assert.match(loan, /const historyMonths = orderLoanMonthlyCardsForDisplay\(months\)/);
  assert.match(loan, /historyMonths.slice\(currentPage \* monthPageSize, \(currentPage \+ 1\) \* monthPageSize\)/);
  assert.match(loan, /Confirmed through \{loan.confirmedAsOf\}.*not payment history/);
});


test('Credit Card summary groups bottom-aligned balances directly above the limit bar using compact tokens without shrinking the info touch target', () => {
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const section = read('src/features/accounts/credit-card-detail-section.tsx');
  assert.match(detail, /<View style=\{\[styles.balanceCard, isCreditCard && styles.creditBalanceCard\]\}>/);
  assert.match(detail, /balanceCard: \{ paddingHorizontal: layout.cardHorizontalPadding, paddingVertical: spacing.md, gap: spacing.lg \}/);
  assert.match(detail, /creditBalanceCard: \{ gap: spacing.sm \}/);
  assert.match(section, /<View style=\{styles.utilisationGroup\}>\s*<View style=\{styles.limitRow\}>[\s\S]*?Total Limit[\s\S]*?<\/View>\s*<\/View>\s*\{utilisation && <View accessible accessibilityRole="progressbar"/);
  assert.match(section, /utilisationGroup: \{ gap: transactionHistoryTokens.accountCard.columnGap \}/);
  assert.match(section, /limitRow: \{ flexDirection: 'row', alignItems: 'flex-end', gap: transactionHistoryTokens.accountCard.columnGap \}/);
  assert.match(section, /limitValue: \{ minWidth: 0, flexShrink: 1, gap: transactionHistoryTokens.summary.labelGap \}/);
  assert.match(section, /infoTouch: \{ minHeight: accountFormTokens.touchSize, justifyContent: 'flex-end' \}/);
  assert.match(section, /<Pressable accessibilityRole="button"\s*accessibilityLabel=\{'Outstanding: ' \+ [^\n]+Credit utilisation:[^\n]+\}\s*onPress=\{\(\) => setSheet\('utilisation'\)\} style=\{\[styles.flex, styles.limitValue, styles.infoTouch\]\}>/);
  assert.match(section, /<View style=\{styles.info\}>\s*<Text style=\{\[caption, \{ color \}\]\}>\{utilisation.status\}<\/Text>/);
  assert.doesNotMatch(section, /info: \{[^}]*minHeight/);
  assert.match(section, /<\/Pressable> : <View style=\{\[styles.flex, styles.limitValue\]\}>\{outstandingContent\}<\/View>/);
  assert.match(section, /track: \{ height: transactionHistoryTokens.accountCard.trackHeight, borderRadius: radius.full, overflow: 'hidden' \}/);
  assert.match(section, /<Button label="Pay" size="sm" disabled/);
  assert.match(section, /<BottomSheet visible=\{sheet !== null\} contentMounted=\{sheet !== null\}/);
});
