import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const read = (file) => readFileSync(path.join(process.cwd(), file), 'utf8');

test('Account route composes the view and controller; Add editor is outside the tab group', () => {
  const route = read('src/app/(tabs)/account.tsx');
  assert.match(route, /const model = useIntegratedAccountOverview\(adapter, entry => \{\s*openNativeV10AccountEntry\(adapter, entry, \(\) => navigation.isFocused\(\), router\)/);
  assert.match(route, /return <AccountScreen \{\.\.\.model\} message=\{message\} \/>/);
  assert.doesNotMatch(route, /useAccountTab\(/);
  assert.match(read('src/app/(tabs)/_layout.tsx'), /screenOptions=\{\{ headerShown: false \}\}/);
  assert.match(read('src/app/(tabs)/_layout.tsx'), /name="account" options=\{\{ title: 'Account' \}\}/);
  assert.match(read('src/features/accounts/native-v10-account-navigation.ts'), /entry.target.kind === 'add' \? '\/add-account'/);
  assert.match(read('src/features/accounts/integrated-account-overview-presentation.ts'), /onAdd: \(\) => enter\(\{ kind: 'add' \}\)/);
  assert.match(read('src/app/add-account.tsx'), /<BackdropTargetProvider><NativeV10AccountEntryRoute kind="add" \/><\/BackdropTargetProvider>/);
  assert.match(read('src/features/accounts/account-screen.tsx'), /<ScreenScaffold profile="tab" toolbar=\{\{ title: 'Account', rightAction: \{ \.\.\.accountAddAction\(onAdd\), disabled: addDisabled \} \}\}/);
  assert.match(read('src/features/accounts/account-entry-navigation.ts'), /icon: 'add', accessibilityLabel: 'Add Account'/);
});

test('Account editor renders safe-area gutters, controlled picker, keyboard viewport and gated Save', () => {
  const view = read('src/features/accounts/add-account-screen.tsx');
  const picker = read('src/features/accounts/account-group-picker.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  assert.match(view, /<ScreenScaffold profile="editor"/);
  assert.match(scaffold, /accountFormTokens\.horizontalPadding/);
  assert.match(scaffold, /<EditorViewport scrollEnabled=\{props\.scrollEnabled\}/);
  assert.match(scaffold, /paddingBottom: showDock \? 0 : \(keyboard\.keyboardInset \?\? insets\.bottom\)/);
  assert.match(scaffold, /const showDock = keyboardEnabled && scrollEnabled && !keyboard\.nativeKeyboardVisible && keyboard\.keyboardInset === null && keyboardDock != null/);
  assert.match(view, /keyboardDock=\{amountKeypad \? <AmountKeypad \{\.\.\.amountKeypad\} \/> : undefined\}/);
  assert.match(view, /rightAction: saveAction/);
  assert.match(controller, /icon: 'save' as const, accessibilityLabel: 'Save Account', disabled: !saveEditor.canSave/);
  assert.match(controller, /accountEditorInteraction\(sheetRequested, activeMenu !== null, exitRequested\)/);
  assert.match(controller, /usePreventRemove\(preventRemove \|\| \(!exitRequested && saveEditor.locked\), \(\) => \{\s*if \(closing.current \|\| saveEditor.isRunning\(\)\) return;\s*if \(saveEditor.blocksEdits\(\)\) close\(\);\s*else if \(activeMenu\) dismissModeMenu\(\);\s*else dismissSheet\(\);/);
  assert.doesNotMatch(controller, /usePreventRemove\(interactionBlocked|navigation\.dispatch\(data\.action\)|resumedExit/);
  const shell = read('src/shared/ui/bottom-sheet.tsx');
  const policy = read('src/shared/ui/bottom-sheet-policy.ts');
  assert.match(shell, /resolveBottomSheetInsets\(insets, keyboardOpen\)/);
  assert.match(policy, /resolveSheetHorizontalPadding\(insets\)/);
  assert.match(picker, /visible=\{sheetVisible\}/);
  assert.match(picker, /onDismiss=\{onDismissSheet\}/);
  assert.match(picker, /<OptionRow key=\{id\} profile="plain" label=\{label\}/);
  assert.match(picker, /selected=\{selected\} disabled=\{disabled\} onPress=\{onSelect\}/);
  assert.match(read('src/shared/ui/option-row.tsx'), /\{ checked: selected, disabled, busy \}/);
  assert.doesNotMatch(controller, /AsyncStorage|expo-sqlite|fetch\(|\bcommit\(/);
});

test('Bank-only payment modes render in the existing editor and one controlled modal, with no persistence', () => {
  const view = read('src/features/accounts/add-account-screen.tsx');
  const picker = read('src/features/accounts/account-group-picker.tsx');
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  assert.match(view, /\{bankModes && <BankPaymentModes \{\.\.\.bankModes\} \/>\}/);
  assert.match(controller, /bankModes: group === 'bank' && draft \?/);
  assert.match(controller, /const sheetRequested = current\.pickerOpen \|\| activeModeEditor !== null \|\| activeCardDayPicker !== null/);
  assert.match(controller, /modeAction\(\{ type: 'cancel', key: activeModeEditor\.key \}\)/);
  assert.equal((picker.match(/<BottomSheet\b/g) ?? []).length, 1);
  assert.match(picker, /modeEditor \? <BankModeEditor \{\.\.\.modeEditor\} \/>/);
  assert.match(picker, /onDismiss=\{onDismissSheet\}/);
  assert.match(bank, /<Button label="Apply" accessibilityLabel="Apply Payment Mode" variant="filled" size="md" width="full" disabled=\{!canApply\}/);
  assert.match(bank, /maxLength=\{BANK_MODE_NAME_MAX_LENGTH\}/);
  assert.match(bank, /Do not enter card numbers, UPI IDs, PINs or credentials/);
  assert.doesNotMatch(bank, /<Modal\b|AsyncStorage|expo-sqlite|fetch\(/);
});

test('Wallet uses the existing name/amount editor without Bank-specific fields, storage or provider selection', () => {
  const session = read('src/features/accounts/account-setup-session.ts');
  const view = read('src/features/accounts/add-account-screen.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  assert.match(session, /id: 'wallet', label: 'Wallet', enabled: true/);
  assert.match(controller, /form: group !== null && group !== 'credit-card' && group !== 'loan' && group !== 'investment' && balanceDraft && commonForm \?/);
  assert.match(controller, /bankModes: group === 'bank' && draft \?/);
  assert.match(view, /\{form && <AccountFields \{\.\.\.form\} \/>\}/);
  assert.match(view, /<AccountNameField label="Name"/);
  assert.match(view, /<AccountMoneyField label="Opening Amount"/);
  assert.doesNotMatch(view, /Wallet Type|Wallet Provider|Link Bank/);
  assert.doesNotMatch(controller, /AsyncStorage|expo-sqlite|fetch\(|\bcommit\(/);
});

test('Credit Card retains flat fields, one day-picker modal and final calculated outline Card without payment placeholders', () => {
  const view = read('src/features/accounts/add-account-screen.tsx');
  const fields = read('src/features/accounts/credit-card-fields.tsx');
  const controls = read('src/features/accounts/account-form-fields.tsx');
  const session = read('src/features/accounts/account-setup-session.ts');
  const controller = read('src/features/accounts/use-add-account.ts');
  const sheet = read('src/features/accounts/account-group-picker.tsx');
  assert.match(session, /id: 'credit-card', label: 'Credit Card', enabled: true/);
  assert.match(view, /\{creditCardForm && <CreditCardFields \{\.\.\.creditCardForm\} \/>\}/);
  assert.match(fields, /<AccountNameField label="Name"/);
  assert.match(fields, /<AccountMoneyField label="Outstanding Amount" value=\{outstandingAmount\} onChange=\{onOutstandingAmount\} \{\.\.\.currency\} amountField="outstandingAmount" \/>/);
  assert.match(fields, /<AccountMoneyField label="Total Credit Limit"[^\n]*currencyChoices=\{currencyChoices\}/);
  assert.equal((fields.match(/<Card\b/g) ?? []).length, 1);
  assert.match(fields, /<Card layout="content" border="outline">/);
  assert.doesNotMatch(fields, /<SurfaceBackground\b/);
  assert.match(fields, /accessibilityValue=\{\{ text: value \+ ' of every month' \}\}/);
  assert.match(fields, /<AccountDateValue value=\{value\} suffix="of every month" \/>/);
  assert.match(controls, /financialFontStyle\('600'\)/);
  assert.doesNotMatch(controls, /referenceLayout/);
  assert.match(controls, /textRole="display-amount"/);
  assert.match(controls, /<CurrencySelector choices=\{currencyChoices\} disabled=\{disabled\}/);
  const name = fields.indexOf('label="Name"');
  const outstanding = fields.indexOf('label="Outstanding Amount"');
  const total = fields.indexOf('label="Total Credit Limit"');
  const dates = fields.indexOf('{days.map');
  const calculated = fields.indexOf('<Card layout="content" border="outline">');
  const available = fields.indexOf('>Available Limit</Text>');
  const utilization = fields.indexOf('>Credit Utilization</Text>');
  assert.ok(name >= 0 && name < outstanding && outstanding < total && total < dates &&
    dates < calculated && calculated < available && available < utilization);
  assert.match(fields, /<\/Card>\s*<\/>;\s*\}/);
  assert.doesNotMatch(fields, /Opening Outstanding|Current Available Limit|label="Card Name"|\bonAvailableLimit\b/);
  assert.match(controller, /outstandingAmount: cardDraft\.outstandingAmount/);
  assert.match(controller, /field: 'outstandingAmount', currency: cardDraft\.currency/);
  assert.doesNotMatch(controller, /field: 'availableLimit'|\bonAvailableLimit\b|availableLimit:\s*cardDraft\./);
  assert.match(session, /action\.field !== 'outstandingAmount' && action\.field !== 'creditLimit'/);
  assert.match(controls, /accessibilityLabel=\{label \+ ', ' \+ currencyCode\}/);
  assert.doesNotMatch(fields, /Payment From|Auto Pay|label="From"|<Toggle\b/);
  assert.match(controller, /CARD_MONTH_DAYS\.map/);
  assert.match(controller, /type: 'card.day.close', key: activeCardDayPicker\.key/);
  assert.match(sheet, /dayPicker \? <CardDayChoices \{\.\.\.dayPicker\} \/>/);
  assert.equal((sheet.match(/<BottomSheet\b/g) ?? []).length, 1);
  assert.doesNotMatch(fields, /<Modal\b|AsyncStorage|expo-sqlite|fetch\(/);
});

test('Loan is Borrowed only, uses shared money fields and the existing modal for full civil dates', () => {
  const session = read('src/features/accounts/account-setup-session.ts');
  const draft = read('src/features/accounts/loan-draft.ts');
  const view = read('src/features/accounts/add-account-screen.tsx');
  const fields = read('src/features/accounts/loan-fields.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  const sheet = read('src/features/accounts/account-group-picker.tsx');
  assert.match(session, /id: 'loan', label: 'Loan', enabled: true/);
  // Match a loan direction token, not React Native's unrelated flexDirection property.
  const forbiddenLoanDirection = /\bgiven\b|\bloanDirection\b|\bdirection\s*:|['"]direction['"]\s*:|Amount Lent/i;
  assert.doesNotMatch("flexDirection: 'row'", forbiddenLoanDirection);
  for (const example of ["direction: 'borrowed'", "'direction': 'borrowed'", "loanDirection", "Given", "Amount Lent"]) {
    assert.match(example, forbiddenLoanDirection);
  }
  assert.doesNotMatch([session, draft, fields, controller].join('\n'), forbiddenLoanDirection);
  assert.match(view, /\{loanForm && <LoanFields \{\.\.\.loanForm\} \/>\}/);
  assert.match(fields, /<AccountNameField label="Name"/);
  assert.match(fields, /<AccountMoneyField label="Loan Amount"[^\n]*currencyChoices=\{currencyChoices\}/);
  assert.match(fields, /EMI Amount \(Optional\)/);
  assert.match(fields, /<CalendarDateField label="First EMI Date"/);
  assert.match(fields, /<CalendarDateField label="Loan Start Date" value=\{startDate\} expanded=\{startDateExpanded\} disabled=\{dateDisabled\} onOpen=\{onOpenStartDate\}\s*display=\{startDateDisplay\} showChevron=\{false\}/);
  assert.match(controller, /openCalendarDate\('loan', 'startDate'\)/);
  assert.match(fields, /Other Charges \(Optional\)/);
  assert.doesNotMatch(fields, /Outstanding Amount|Flat Rate|Floating Rate|Bounce Charge/);
  assert.match(fields, /expanded: moreDetailsOpen/);
  assert.match(fields, /\{moreDetailsOpen && <>/);
  assert.match(fields, /Processing Fees \(Optional\)/);
  assert.match(fields, /Interest Rate \(%\)/);
  assert.match(controller, /localCalendarToday\(new Date\(\)\)/);
  assert.match(controller, /type: 'calendar.close', key: activeCalendarDatePicker\.key/);
  assert.match(sheet, /calendarPicker \? <CalendarDateChoices \{\.\.\.calendarPicker\} \/>/);
  assert.equal((sheet.match(/<BottomSheet\b/g) ?? []).length, 1);
  assert.doesNotMatch(fields, /<Modal\b|AsyncStorage|expo-sqlite|fetch\(|Auto Pay|Payment From/);
});

test('Investment uses shared name, money and calendar controls, optional constrained tenure, and no financial writes', () => {
  const session = read('src/features/accounts/account-setup-session.ts');
  const view = read('src/features/accounts/add-account-screen.tsx');
  const fields = read('src/features/accounts/investment-fields.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  const sheet = read('src/features/accounts/account-group-picker.tsx');
  const calendar = read('src/features/accounts/calendar-date-choices.tsx');
  assert.match(session, /id: 'investment', label: 'Investment', enabled: true/);
  assert.match(view, /\{investmentForm && <InvestmentFields \{\.\.\.investmentForm\} \/>\}/);
  assert.match(fields, /<AccountNameField label="Name"/);
  assert.match(fields, /<AccountMoneyField label="Amount"/);
  assert.match(fields, /<CalendarDateField label="Start Date"/);
  assert.match(fields, /accessibilityLabel="Tenure \(Months\), optional"/);
  assert.match(fields, /keyboardType="number-pad" maxLength=\{INVESTMENT_TENURE_MAX_LENGTH\}/);
  assert.match(controller, /openCalendarDate\('investment'\)/);
  assert.match(controller, /openCalendarDate\('loan'\)/);
  assert.match(controller, /type: 'calendar.select', key: picker\.key, revision: picker\.revision, value: date/);
  assert.match(calendar, /accessibilityLabel=\{label\} accessibilityValue=\{\{ text: value \}\}/);
  assert.match(sheet, /calendarPicker \? <CalendarDateChoices \{\.\.\.calendarPicker\} \/>/);
  assert.equal((sheet.match(/<BottomSheet\b/g) ?? []).length, 1);
  assert.doesNotMatch(fields, /<Modal\b|AsyncStorage|expo-sqlite|fetch\(|Investment Type|Provider|Funding|Maturity|Auto Pay|Payment From/);
});

test('All raw monetary callbacks capture currency and revision, and native money input remounts on group/origin changes', () => {
  const controller = read('src/features/accounts/use-add-account.ts');
  const fields = read('src/features/accounts/account-form-fields.tsx');
  assert.match(fields, /<InputField key=\{moneyInputKey\} accessibilityLabel=\{label \+ ', ' \+ currencyCode\}/);
  assert.match(fields, /moneyInputKey: string/);
  assert.match(controller, /moneyInputKey: group \+ ':' \+ draft\.currency \+ ':' \+ current\.moneyRevisions\[group\]/);
  assert.match(controller, /type: 'amount', group, currency: balanceDraft\.currency, moneyRevision: current\.moneyRevisions\[group\], value/);
  for (const field of ['outstandingAmount', 'creditLimit']) {
    assert.ok(controller.includes("type: 'card.money', field: '" + field + "', currency: cardDraft.currency, moneyRevision: current.moneyRevisions['credit-card'], value, formRevision: current.formRevision"));
  }
  for (const field of ['principal', 'emiAmount', 'fees', 'otherCharges']) {
    assert.ok(controller.includes("type: 'loan.money', field: '" + field + "', currency: loanDraft.currency, moneyRevision: current.moneyRevisions.loan, value"));
  }
  assert.match(controller, /type: 'investment.amount', currency: investmentDraft\.currency, moneyRevision: current\.moneyRevisions\.investment, value/);
});

test('monetary origin key reaches all form compositions and dispatch reads live currency preferences', () => {
  const root = 'src/features/accounts/';
  const controller = read(root + 'use-add-account.ts');
  const provider = read('src/shared/currency/currency-provider.tsx');
  const session = read(root + 'account-setup-session.ts');
  for (const file of ['add-account-screen.tsx', 'investment-fields.tsx']) {
    const view = read(root + file);
    assert.match(view, /currencySymbol, currencyCode, moneyInputKey, currencyChoices/);
    assert.match(view, /currencyCode=\{currencyCode\} moneyInputKey=\{moneyInputKey\}/);
  }
  for (const file of ['credit-card-fields.tsx', 'loan-fields.tsx']) {
    const view = read(root + file);
    assert.match(view, /const currency = \{ currencySymbol, currencyCode, moneyInputKey, disabled \}/);
    const fields = view.split('<AccountMoneyField').slice(1);
    assert.ok(fields.length >= 2);
    for (const field of fields) assert.match(field.split('/>')[0], /\{\.\.\.currency\}/);
  }
  assert.match(provider, /getSnapshot: controller\.getSnapshot/);
  assert.match(controller, /const latest = getSnapshot\(\);\s*const activePreferences = latest\.isReady && !latest\.hasReadError \? latest\.preferences : null;/);
  assert.match(controller, /updateAccountSetup\(previous, action, activePreferences\)/);
  assert.match(controller, /onName: \(value: string\) => dispatch\(\{ type: 'name', group, formRevision: current\.formRevision, value \}\)/);
  assert.match(session, /action\.type === 'name' && \(action\.formRevision !== current\.formRevision \|\| !isAccountNameDraft\(action\.value\)\)/);
  assert.doesNotMatch(controller, /updateAccountSetup\(previous, action, available \? preferences : null\)/);
  assert.match(session, /session\.drafts\[group\]\?\.currency === origin\.currency && session\.moneyRevisions\[group\] === origin\.moneyRevision/);
  assert.match(session, /if \(!previous \|\| previous\.currency === currency\) return session;/);
  assert.match(session, /moneyRevisions: \{ \.\.\.session\.moneyRevisions, \[group\]: session\.moneyRevisions\[group\] \+ 1 \}/);
  assert.match(session, /current = replaceDraftCurrency\(current, group, preferences\.mainCode\)/);
  assert.match(session, /if \(!hasDraftMoney\(draft\)\) return replaceDraftCurrency\(current, action\.group, action\.value\)/);
});

test('Account disclosure chevrons track only their own active picker or expanded details', () => {
  const root = 'src/features/accounts/';
  const chevron = read('src/shared/ui/disclosure-indicator.tsx');
  assert.match(read(root + 'account-disclosure-chevron.tsx'), /<DisclosureIndicator expanded=\{expanded\} presentation="form" \/>/);
  const view = read(root + 'add-account-screen.tsx');
  const card = read(root + 'credit-card-fields.tsx');
  const calendar = read(root + 'calendar-date-choices.tsx');
  const loan = read(root + 'loan-fields.tsx');
  const investment = read(root + 'investment-fields.tsx');
  const controller = read(root + 'use-add-account.ts');

  assert.match(chevron, /const name = expanded \? 'keyboard_arrow_down' : I18nManager\.isRTL \? 'chevron_left' : 'chevron_right'/);
  assert.match(chevron, /presentation === 'form'[\s\S]*?weight=\{300\} size=\{accountFormTokens\.leading\.iconSize\}/);
  const glyph = read('src/shared/ui/material-glyph.tsx');
  assert.match(glyph, /canvasWidth = size/);
  assert.match(glyph, /<Svg accessible=\{false\} width=\{canvasWidth\} height=\{size\}/);
  assert.match(view, /accessibilityState=\{\{ expanded: pickerOpen, disabled: groupDisabled \}\}/);
  assert.match(view, /<AccountDisclosureChevron expanded=\{pickerOpen\} \/>/);
  assert.match(controller, /pickerOpen: current\.pickerOpen && sheetVisible/);
  assert.match(controller, /expanded: activeCardDayPicker\?\.field === field/);
  assert.match(card, /accessibilityState=\{\{ expanded, disabled: dayDisabled \}\}/);
  assert.doesNotMatch(card, /AccountDisclosureChevron/);
  assert.match(controller, /dateExpanded: activeCalendarDatePicker\?\.group === 'loan' && activeCalendarDatePicker\.loanField !== 'startDate'/);
  assert.match(controller, /startDateExpanded: activeCalendarDatePicker\?\.group === 'loan' && activeCalendarDatePicker\.loanField === 'startDate'/);
  assert.match(controller, /dateExpanded: activeCalendarDatePicker\?\.group === 'investment'/);
  assert.match(calendar, /accessibilityState=\{\{ expanded, disabled \}\}/);
  assert.match(calendar, /\{showChevron && <AccountDisclosureChevron expanded=\{expanded\} \/>\}/);
  assert.match(loan, /<CalendarDateField label="First EMI Date" value=\{firstEmiDate\} expanded=\{dateExpanded\} disabled=\{dateDisabled\} onOpen=\{onOpenDate\}\s*display=\{firstEmiDateDisplay\} showChevron=\{false\}/);
  assert.match(controller, /firstEmiDateDisplay: formatCalendarDateDisplay\(loanDraft\.firstEmiDate\)/);
  assert.match(controller, /startDateDisplay: formatCalendarDateDisplay\(investmentDraft\.startDate\)/);
  assert.match(investment, /display=\{startDateDisplay\} showChevron=\{false\}/);
  assert.match(calendar, /<AccountDateValue value=\{display\?\.day \?\? value\} suffix=\{display\?\.suffix\}/);
  assert.match(investment, /<CalendarDateField label="Start Date" value=\{startDate\} expanded=\{dateExpanded\} disabled=\{dateDisabled\}/);
  assert.match(loan, /<AccountDisclosureChevron expanded=\{moreDetailsOpen\} \/>/);
  assert.doesNotMatch([view, calendar, loan].join('\n'), /M4 7 L10 13 L16 7|M4 13 L10 7 L16 13/);
  assert.doesNotMatch(controller, /(?:dateExpanded|expanded): (?:sheetVisible|presentedCalendarDatePicker|presentedCardDayPicker)/);
});

test('account group picker exposes names only and preserves selection semantics', () => {
  const picker = read('src/features/accounts/account-group-picker.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  assert.doesNotMatch(picker, /\bdetail\b|Show Descriptions/);
  assert.doesNotMatch(controller, /detail: choice\.detail/);
  assert.match(picker, /accessibilityLabel=\{label \+ \(unavailable \? ', Not available yet' : ''\)\}/);
  assert.match(picker, /<OptionRow key=\{id\} profile="plain"/);
  assert.match(read('src/shared/ui/option-row.tsx'), /<SelectionControl selected=\{selected\}/);
});

test('initial Android account picker presents after matching native fade completion, focused layout and cancellable frames', () => {
  const route = read('src/app/_layout.tsx');
  const view = read('src/features/accounts/add-account-screen.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  const session = read('src/features/accounts/account-setup-session.ts');
  const hook = read('src/shared/ui/use-scene-presentation-ready.ts');
  const shell = read('src/shared/ui/bottom-sheet.tsx');
  assert.match(route, /screenOptions=\{\{ headerShown: false, animation: 'none'/);
  assert.match(route, /const addAccountAnimation = accountEntryAnimation\(Platform\.OS, reduceMotion\)/);
  assert.match(route, /<Stack.Screen name="add-account" options=\{\{ animation: addAccountAnimation \}\}/);
  assert.match(route, /transitionEnd: \(\{ data \}\) => \{\s*setCompletedKey\(previous => recordSceneOpeningEnd\(previous, route\.key, data\.closing\)\)/);
  assert.match(route, /<SceneOpeningContext.Provider value=\{\{ animation: addAccountAnimation, completedKey \}\}/);
  assert.match(session, /pickerOpen: true, group: null/);
  assert.match(view, /<ScreenScaffold profile="editor" onSceneLayout=\{onSceneLayout\}/);
  assert.match(read('src/shared/ui/screen-scaffold.tsx'), /<View onLayout=\{onSceneLayout\}/);
  assert.match(controller, /const \{ ready: sceneReady, onSceneLayout \} = useScenePresentationReady\(\)/);
  assert.match(controller, /const sheetVisible = sceneReady && sheetRequested && !exitRequested/);
  assert.match(controller, /accountEditorInteraction\(sheetRequested, activeMenu !== null, exitRequested\)/);
  assert.match(controller, /requestAccountEditorClose\(closing, \(\) => \{\s*Keyboard.dismiss\(\);\s*setExitRequested\(true\);/);
  assert.doesNotMatch(controller, /if \(sheetRequested\) \{ dismissSheet\(\); return; \}/);
  assert.match(controller, /disabled: !sheetVisible \|\| !current\.pickerOpen/);
  assert.match(hook, /useState\(Platform\.OS !== 'android'\)/);
  assert.match(hook, /layout\.width > 0 && layout\.height > 0/);
  assert.match(hook, /useFocusEffect\(useCallback/);
  assert.match(hook, /const initialRoute = rootState\?\.routes\[0\]\?\.key === route\.key/);
  assert.match(hook, /isSceneOpeningReady\(animation, route\.key, completedKey, initialRoute\)/);
  assert.match(hook, /if \(!laidOut \|\| ready \|\| !openingReady\) return/);
  assert.match(hook, /return scheduleAfterSceneLayout\(requestAnimationFrame, cancelAnimationFrame/);
  assert.doesNotMatch(hook + controller, /setTimeout\(|InteractionManager/);
  assert.match(shell, /animationType=\{reduceMotion \? 'none' : 'fade'\}/);
});

test('toolbar Close and sheet dismissal use separate actions even before the initial picker is visible', () => {
  const view = read('src/features/accounts/add-account-screen.tsx');
  const picker = read('src/features/accounts/account-group-picker.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  const navigation = read('src/features/accounts/account-entry-navigation.ts');
  assert.match(controller, /onClose: \(\) => \{ cancelAmountSave\(\); keypad.controller.dismiss\(\); view.onClose\(\); \}/);
  assert.match(view, /onBack: onClose, backIcon: 'close', backAccessibilityLabel: 'Close Add Account'/);
  assert.match(view, /onDismissSheet=\{onDismissSheet\}/);
  assert.match(picker, /onDismiss=\{onDismissSheet\}/);
  assert.match(controller, /onDismissSheet: dismissSheet,\s*onPressDismissSheet: pressDismissSheet,\s*onClose: close/);
  assert.match(controller, /function close\(\) \{\s*if \(!navigation.isFocused\(\) \|\| closing.current \|\| saveEditor.isRunning\(\)\) return;\s*if \(subCurrencyPending\.current\) return;\s*if \(integrated\?.isSceneCurrent && !integrated.isSceneCurrent\(\)\) return;\s*exitToAccount.current = saveEditor.blocksEdits\(\);\s*requestAccountEditorClose\(closing, \(\) =>/);
  assert.match(controller, /useEffect\(\(\) => \{\s*if \(!exitRequested\) return;\s*return scheduleAccountEditorClose\(closing, \{/);
  assert.match(controller, /back: \(\) => exitRoute.current.navigation.goBack\(\)/);
  assert.match(controller, /requestAnimationFrame, cancelAnimationFrame, \(\) => setExitRequested\(false\)\);\s*\}, \[exitRequested\]\)/);
  assert.match(controller, /onOpenPicker: \(\) => \{ if \(!closing.current && !interactionBlocked && !saveEditor.blocksEdits\(\)\)/);
  assert.match(controller, /const sheetVisible = sceneReady && sheetRequested && !exitRequested/);
  assert.match(controller, /paymentMenu: !exitRequested && activeMenu && menuItem/);
  assert.match(controller, /function dismissSheet\(\) \{\s*if \(closing.current\) return;/);
  const dispatch = controller.slice(controller.indexOf('function dispatch(action:'), controller.indexOf('const activeModeEditor'));
  assert.match(dispatch, /if \(amountSave.current\) cancelAmountSave\(\);\s*if \(closing.current \|\| saveEditor.blocksEdits\(\)\) return;/);
  assert.match(navigation, /if \(closing.current\) return false;\s*closing.current = true;\s*try \{\s*prepare\(\);/);
  assert.match(navigation, /if \(router.canGoBack\(\)\) router.back\(\);\s*else router.replace\('\/\(tabs\)\/account'\);/);
  assert.match(navigation, /interactionBlocked: exitRequested \|\| overlayRequested,\s*preventRemove: !exitRequested && overlayRequested/);
  assert.match(navigation, /const cancelExit = scheduleAfterSceneLayout\(requestFrame, cancelFrame, \(\) => \{\s*if \(!active \|\| !closing.current \|\| !router.isFocused\(\)\) return;/);
  assert.match(navigation, /cancelRecovery = scheduleAfterSceneLayout\(requestFrame, cancelFrame, \(\) => \{\s*if \(router.isFocused\(\)\) restore\(\);/);
  assert.match(navigation, /closing.current = false;\s*onRestore\(\);/);
});
