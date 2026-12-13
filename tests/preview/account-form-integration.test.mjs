import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = (path) => readFileSync(path, 'utf8');

test('account currency selector has circular token-owned icons, visible ISO identity and trailing scrollable layout', () => {
  const selector = read('src/shared/ui/currency-selector.tsx');
  const tokens = read('src/shared/theme/tokens/components/account-form.ts');
  const fields = read('src/features/accounts/account-form-fields.tsx');
  assert.match(tokens, /radius: radius\.full/);
  assert.match(selector, /width: currencySelectorTokens\.iconSize, height: currencySelectorTokens\.iconSize/);
  assert.match(selector, /borderRadius: currencySelectorTokens\.radius/);
  assert.match(selector, /<ScrollView horizontal keyboardShouldPersistTaps="handled" nestedScrollEnabled/);
  assert.match(selector, /viewport: \{ flexGrow: 0, flexShrink: 1, minWidth: currencySelectorTokens\.touchSize \}/);
  assert.match(selector, /itemCount \* currencySelectorTokens\.touchSize \+\s*\(itemCount - 1\) \* currencySelectorTokens\.gap/);
  assert.match(selector, /justifyContent: 'flex-end'/);
  assert.doesNotMatch(selector, /flexWrap:/);
  assert.match(fields, /<AccountFieldRow label=\{label\} leading=\{\{ symbol: currencySymbol \}\} error=\{keypad.error\} revealRef=\{keypad.revealRef\}>[\s\S]*?<InputField key=\{moneyInputKey\}[\s\S]*?grow \/>\s*<\/View>\s*\{choices\}\s*<\/AccountFieldRow>/);
  assert.match(fields, /amountInputWithChoices: \{ minWidth: accountFormTokens\.amountInputMinWidth \}/);
  assert.match(tokens, /amountInputMinWidth: size\.dp88/);
  assert.match(selector, />\{code\}<\/Text>/);
  assert.match(selector, /accessibilityState=\{\{ checked: selected, disabled \}\}/);
  assert.doesNotMatch(fields, /maxWidth: '56%'|currencyChoice:|referenceCurrency|<ScrollView/);
});

test('Credit Card calculated section only, filled sheet actions and Bank action primitives', () => {
  const credit = read('src/features/accounts/credit-card-fields.tsx');
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const custom = read('src/features/accounts/custom-group-sheet.tsx');
  assert.equal((credit.match(/<Card\b/g) ?? []).length, 1);
  assert.match(credit, /<Card layout="content" border="outline">/);
  assert.match(bank, /<MaterialTabIcon name="more_horiz" weight=\{200\} size=\{accountFormTokens\.paymentMode\.menuIconSize\}/);
  assert.match(bank, /<Button label=\{label\} icon=\{\(\{ color, size \}\) => <MaterialSymbol name="add" size=\{size\} color=\{color\}/);
  assert.match(bank, /label="Apply"[^\n]*variant="filled"/);
  assert.match(custom, /variant="filled" tone=\{deleting/);
});

test('date grid, disclosure and form geometry use shared owners', () => {
  const credit = read('src/features/accounts/credit-card-fields.tsx');
  const calendar = read('src/features/accounts/calendar-date-choices.tsx');
  const row = read('src/shared/ui/selection-row.tsx');
  const grid = read('src/features/accounts/date-choice-grid.tsx');
  const input = read('src/shared/ui/input-field.tsx');
  assert.match(credit, /<DateChoiceGrid choices=\{choices\}/);
  assert.match(calendar, /<CalendarPageTrack track=\{track\} width=\{width\} previous=\{previousChoices\} value=\{choices\}/);
  assert.match(calendar, /<DateChoiceGrid choices=\{pageChoices\} interactionBlocked=\{busy \|\| !current\}/);
  assert.match(row, /<DisclosureIndicator expanded=\{dropdown && expanded === true\}/);
  assert.match(grid, /minHeight: accountFormTokens\.date\.dayMinHeight/);
  assert.match(input, /numeric \? financialFontStyle\('400'\) : fontStyle\('400'\)/);
});

test('all six account forms share one leading column, caption inset and display text size', () => {
  const root = 'src/features/accounts/';
  const fields = read(root + 'account-form-fields.tsx');
  const credit = read(root + 'credit-card-fields.tsx');
  const loan = read(root + 'loan-fields.tsx');
  const investment = read(root + 'investment-fields.tsx');
  const calendar = read(root + 'calendar-date-choices.tsx');
  const balance = read(root + 'add-account-screen.tsx');
  const tokens = read('src/shared/theme/tokens/components/account-form.ts');
  assert.match(tokens, /leading: \{ iconSize: size\.dp20, slotWidth: size\.dp24, columnGap: spacing\.lg, labelInset: size\.dp24 \+ spacing\.lg/);
  assert.match(fields, /<MaterialSymbol name=\{fieldSymbols\[icon\]\} size=\{accountFormTokens\.leading\.iconSize\} color=\{color\}/);
  assert.doesNotMatch(fields, /react-native-svg|<Path\b|strokeWidth=/);
  assert.match(fields, /label: \{ marginStart: accountFormTokens\.leading\.labelInset, includeFontPadding: false \}/);
  assert.match(fields, /row: \{ minHeight: accountFormTokens\.fieldValueMinHeight[^}]*gap: accountFormTokens\.leading\.columnGap/);
  assert.match(fields, /<AccountFieldRow leading=\{\{ icon: 'text_fields_alt' \}\} reserveCaption=\{false\}>/);
  assert.match(fields, /textRole="display-name" grow/);
  assert.match(fields, /textRole="display-amount" grow/);
  for (const source of [balance, credit, loan, investment]) {
    assert.match(source, /<AccountNameField/);
    assert.match(source, /<AccountMoneyField/);
    assert.doesNotMatch(source, /referenceLayout|accountReferenceField/);
  }
  for (const source of [credit, calendar]) {
    assert.match(source, /<AccountFieldRow label=\{label\} leading=\{\{ icon: 'calendar_month' \}\}>/);
  }
  assert.match(credit, /<AccountDateValue value=\{value\}/);
  assert.match(calendar, /<AccountDateValue value=\{display\?\.day \?\? value\} suffix=\{display\?\.suffix\}/);
  assert.match(loan, /<AccountFieldRow label="Interest Rate \(%\) \(Optional\)" leading=\{\{ icon: 'rate' \}\}>/);
  assert.match(investment, /<AccountFieldRow label="Tenure \(Months, Optional\)" leading=\{\{ icon: 'tenure' \}\}>/);
  assert.match(loan, /textRole="display-amount" grow/);
  assert.match(investment, /textRole="display-amount" grow/);
  assert.match(fields, /typographyTokens\.financialAmount, inputTokens\.displayAmount, financialFontStyle\('600'\)/);
  assert.doesNotMatch(fields + credit + loan + investment, /fontSize:\s*\d+|width=\{\d+\}|height=\{\d+\}|referenceLayout/);
});

test('specified Material Symbols use local SVG outlines and token sizes', () => {
  const icons = read('src/shared/ui/material-symbol.tsx');
  const fields = read('src/features/accounts/account-form-fields.tsx');
  const credit = read('src/features/accounts/credit-card-fields.tsx');
  const calendar = read('src/features/accounts/calendar-date-choices.tsx');
  const toolbar = read('src/shared/ui/top-bar.tsx');
  const button = read('src/shared/theme/tokens/components/button.ts');
  assert.match(icons, /save: \{\s*weight: 200, viewBox: '0 -960 960 960',\s*d: 'M800-663\.08v438\.46/);
  for (const name of ['calendar_month', 'payments', 'text_fields_alt', 'percent', 'schedule', 'autorenew', 'notes', 'currency_exchange_arrows']) {
    assert.ok(icons.includes(name + ": {\n    weight: 300, viewBox: '0 -960 960 960',"));
  }
  for (const name of ['check', 'radio_button_checked', 'radio_button_unchecked']) {
    assert.ok(icons.includes(name + ": {\n    weight: 200, viewBox: '0 -960 960 960',"));
  }
  for (const name of ['qr_code_2', 'public', 'credit_card', 'add_link', 'grid_view', 'delete', 'settings', 'checkbook', 'chevron_left', 'chevron_right', 'keyboard_arrow_down', 'close', 'add', 'edit']) {
    assert.ok(icons.includes(name + ": {\n    weight: 200, viewBox: '0 -960 960 960',"));
  }
  assert.match(read('src/shared/ui/material-glyph.tsx'), /canvasWidth = size/);
  assert.match(read('src/shared/ui/material-glyph.tsx'), /<Svg accessible=\{false\} width=\{canvasWidth\} height=\{size\} viewBox=\{viewBox\}>/);
  assert.match(icons, /<MaterialGlyph size=\{size\} color=\{color\} viewBox=\{viewBox\} d=\{symbol\.d\} \/>/);
  assert.match(read('src/shared/ui/material-glyph.tsx'), /<Path d=\{d\} fill=\{color\} \/>/);
  assert.doesNotMatch(icons, /<Text\b|<Image\b|strokeWidth=|https?:\/\/|fetch\(/);
  assert.match(toolbar, /<MaterialSymbol name="save" size=\{size\} color=\{color\}/);
  assert.match(button, /toolbar: \{\s*visualSize: size\.dp36,\s*iconSize: size\.dp28/);
  assert.match(fields, /<MaterialSymbol name=\{fieldSymbols\[icon\]\} size=\{accountFormTokens\.leading\.iconSize\} color=\{color\}/);
  assert.doesNotMatch(credit, /leading=\{\{ icon: 'payments' \}\}/);
  assert.match(credit, /leading=\{\{ icon: 'calendar_month' \}\}/);
  assert.match(calendar, /leading=\{\{ icon: 'calendar_month' \}\}/);
  assert.match(fields, /leading=\{\{ icon: 'text_fields_alt' \}\}/);
});

test('Bank UPI mode uses the official QR symbol rather than the custom phone outline', () => {
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const icons = read('src/shared/ui/material-symbol.tsx');
  assert.match(icons, /qr_code_2: \{\s*weight: 200, viewBox: '0 -960 960 960',\s*d: 'M520-158\.46v-72\.31/);
  assert.match(bank, /upi: 'qr_code_2'/);
  assert.match(bank, /<ModeIcon name=\{kind\} color=\{colors\.textPrimary\}/);
  assert.doesNotMatch(bank, /M7 3 H17 V21 H7/);
});

test('Bank debit card, internet banking and empty link use official SVG symbols without changing the action controls', () => {
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const icons = read('src/shared/ui/material-symbol.tsx');
  assert.match(icons, /public: \{\s*weight: 200, viewBox: '0 -960 960 960',\s*d: 'M480\.13-120q-74\.67/);
  assert.match(icons, /credit_card: \{\s*weight: 200, viewBox: '0 -960 960 960',\s*d: 'M840-695\.38v430\.76/);
  assert.match(icons, /add_link: \{\s*weight: 200, viewBox: '0 -960 960 960',\s*d: 'M683\.08-200v-116\.92/);
  assert.match(bank, /internetBanking: 'public'/);
  assert.match(bank, /debitCard: 'credit_card'/);
  assert.match(bank, /link: 'add_link'/);
  assert.match(bank, /<ModeIcon name="link" size=\{iconTokens\.emptyState\} color=\{colors\.textSecondary\}/);
  assert.doesNotMatch(bank, /M3 5 H21 V19 H3 Z|M3 10 L12 3 L21 10 Z|M10 7 H7 A5 5/);
  assert.match(bank, /<ModeIcon name=\{kind\} color=\{colors\.textPrimary\}/);
  const popup = read('src/shared/ui/popup-menu.tsx');
  assert.match(bank, /icon: actionSymbols\.remove, tone: 'destructive', onPress: onRemove/);
  assert.match(popup, /const color = action\.tone === 'destructive' \? colors\.destructive : colors\.textPrimary/);
  assert.match(popup, /<MaterialSymbol name=\{action\.icon\} size=\{popupTokens\.iconSize\} color=\{color\} \/>/);
});

test('Account Groups, Settings, Cheque and all destructive icons use pinned light Google SVGs', () => {
  const icons = read('src/shared/ui/material-symbol.tsx');
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const more = read('src/features/settings/more-screen.tsx');
  const settings = read('src/shared/ui/settings-icon.tsx');
  const bar = read('src/shared/ui/top-bar.tsx');
  const swipe = read('src/shared/ui/swipe-delete-row.tsx');
  assert.match(icons, /grid_view: \{\s*weight: 200, viewBox: '0 -960 960 960',\s*d: 'M160-520v-280/);
  assert.match(icons, /delete: \{\s*weight: 200, viewBox: '0 -960 960 960',\s*d: 'M304\.62-160/);
  assert.match(icons, /settings: \{\s*weight: 200, viewBox: '0 -960 960 960',\s*d: 'm405\.38-120/);
  assert.match(icons, /checkbook: \{\s*weight: 200, viewBox: '0 -960 960 960',\s*d: 'M260-380/);
  assert.match(more, /<MaterialSymbol name="grid_view" size=\{iconTokens\.settingsRow\} color=\{colors\.textPrimary\}/);
  assert.match(more, /<SettingsIcon color=\{colors\.textPrimary\}/);
  assert.match(settings, /<MaterialSymbol name="settings" size=\{iconTokens\.settingsRow\} color=\{color\}/);
  assert.match(bank, /cheque: 'checkbook'/);
  assert.match(bank, /remove: 'delete'/);
  assert.match(bar, /if \(icon === 'delete'\) return \(\{ color, size \}\) => <MaterialSymbol name="delete" size=\{size\} color=\{color\}/);
  assert.match(swipe, /<MaterialSymbol name="delete" size=\{swipeAction\.iconSize\} color=\{colors\.onDestructive\}/);
  assert.doesNotMatch(more + settings + swipe, /react-native-svg|<Rect\b|<Path\b/);
  assert.doesNotMatch(bank + bar, /M3 6 H21 V18 H3 Z|M4 6 H20 M9 6|M3 5 H17 M8 5/);
});

test('remaining icons share official glyphs and controlled selection; Bank types are light-only', () => {
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const fields = read('src/features/accounts/account-form-fields.tsx');
  const calendar = read('src/features/accounts/calendar-date-choices.tsx');
  const selection = read('src/shared/ui/selection-control.tsx');
  const icons = read('src/shared/ui/material-symbol.tsx');
  const appearance = read('src/features/settings/appearance-options.tsx');
  const picker = read('src/features/accounts/account-group-picker.tsx');
  const currency = read('src/features/currency/currency-option-sheet.tsx');
  const toolbar = read('src/shared/ui/top-bar.tsx');
  const disclosure = read('src/shared/ui/disclosure-indicator.tsx');
  assert.match(icons, /export type LightMaterialSymbolName = \{[\s\S]*?\['weight'\] extends 200/);
  assert.match(bank, /satisfies Record<BankModeKind, LightMaterialSymbolName>/);
  assert.match(bank, /<MaterialSymbol name=\{symbol\} size=\{size\} color=\{color\}/);
  assert.match(bank, /size = accountFormTokens\.leading\.iconSize/);
  assert.doesNotMatch(bank.slice(bank.indexOf('export function BankModeEditor'), bank.indexOf('export function BankModeFooter')), /<ModeIcon\b|<MaterialSymbol\b/);
  assert.match(bank, /placeholder="Nickname only \(no credentials\)"/);
  assert.match(bank, /accessibilityHint="Do not enter card numbers, UPI IDs, PINs or credentials\."/);
  assert.doesNotMatch(bank, /Use a nickname only\.|>Payment Mode Type</);
  assert.match(fields, /rate: 'percent', tenure: 'schedule', details: 'notes'/);
  assert.match(calendar, /name=\{I18nManager\.isRTL \? 'chevron_right' : 'chevron_left'\}/);
  assert.match(calendar, /name=\{I18nManager\.isRTL \? 'chevron_left' : 'chevron_right'\}/);
  assert.match(selection, /name=\{selected \? 'radio_button_checked' : 'radio_button_unchecked'\}/);
  const options = read('src/shared/ui/option-row.tsx');
  for (const source of [appearance, picker, currency]) {
    assert.match(source, /<OptionRow\b/);
    assert.doesNotMatch(source, /<SelectionControl|styles\.radio|styles\.dot/);
  }
  assert.match(options, /<SelectionControl selected=\{selected\}/);
  assert.match(appearance, /<MaterialSymbol name="check" size=\{iconTokens\.swatchCheck\}/);
  assert.doesNotMatch(appearance, />✓</);
  assert.doesNotMatch(bank + fields + calendar + selection + toolbar + disclosure, /react-native-svg|<Svg\b|<Path\b/);
});

test('currency symbol typography is larger while raw amounts, ISO text and leading width remain unchanged', () => {
  const fields = read('src/features/accounts/account-form-fields.tsx');
  const choices = read('src/shared/ui/currency-selector.tsx');
  const row = read('src/shared/ui/selection-row.tsx');
  const roles = read('src/shared/theme/tokens/typography/roles.ts');
  assert.match(roles, /accountCurrencySymbol: \{ fontSize: fontSize\.sp24/);
  assert.match(roles, /currencySymbol: \{ fontSize: fontSize\.sp24/);
  assert.match(fields, /typographyTokens\.accountCurrencySymbol, fontStyle\('600'\)/);
  assert.match(fields, /symbol: \{ width: '100%', textAlign: 'center', includeFontPadding: false \}/);
  assert.match(fields, /leading: \{ width: accountFormTokens\.leading\.slotWidth/);
  assert.match(roles, /currencyChoiceSymbol: \{ fontSize: fontSize\.sp20/);
  assert.match(choices, /typographyTokens\.currencyChoiceSymbol, fontStyle/);
  assert.match(choices, />\{code\}<\/Text>/);
  assert.match(row, /symbol: \{ \.\.\.typographyTokens\.currencySymbol/);
});

test('form leading uses 20dp and calendar arrows use 24dp light outlines without shrinking the currency column or touch targets', () => {
  const tokens = read('src/shared/theme/tokens/components/account-form.ts');
  const fields = read('src/features/accounts/account-form-fields.tsx');
  const icons = read('src/shared/ui/material-symbol.tsx');
  const calendar = read('src/features/accounts/calendar-date-choices.tsx');
  const disclosure = read('src/shared/ui/disclosure-indicator.tsx');
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  assert.match(tokens, /iconSize: size\.dp20, slotWidth: size\.dp24/);
  assert.match(tokens, /rowMinHeight: size\.dp46, touchSize: size\.dp44/);
  assert.match(fields, /leading: \{ width: accountFormTokens\.leading\.slotWidth/);
  assert.match(icons, /const mediumChevronSymbols = \{[\s\S]*?chevron_left: \{ weight: 300[\s\S]*?chevron_right: \{ weight: 300[\s\S]*?keyboard_arrow_down: \{ weight: 300/);
  assert.match(icons, /props\.weight === 200 \? lightSymbols\[props\.name\] : props\.weight === 300 \? mediumSymbols\[props\.name\] : symbols\[props\.name\]/);
  assert.equal((calendar.match(/weight=\{200\} size=\{accountFormTokens\.date\.arrowIconSize\}/g) ?? []).length, 2);
  assert.match(disclosure, /presentation === 'form'[\s\S]*?weight=\{300\} size=\{accountFormTokens\.leading\.iconSize\}/);
  assert.match(disclosure, /return <MaterialSymbol name=\{name\} size=\{size\}/);
  assert.match(bank, /size = accountFormTokens\.leading\.iconSize/);
  assert.match(bank, /satisfies Record<BankModeKind, LightMaterialSymbolName>/);
});

test('Credit Card dates omit trailing chevrons, calculated values align right and Loan rate keeps only its leading unit', () => {
  const credit = read('src/features/accounts/credit-card-fields.tsx');
  const loan = read('src/features/accounts/loan-fields.tsx');
  const fields = read('src/features/accounts/account-form-fields.tsx');
  const button = read('src/shared/theme/tokens/components/button.ts');
  const settings = read('src/shared/theme/tokens/components/settings.ts');
  const swipe = read('src/shared/ui/swipe-delete-row.tsx');
  assert.match(credit, /<AccountDateValue value=\{value\} suffix="of every month" \/>\s*<\/AccountFieldRow>/);
  assert.doesNotMatch(credit, /AccountDisclosureChevron/);
  assert.match(credit, /accessibilityState=\{\{ expanded, disabled: dayDisabled \}\} disabled=\{dayDisabled\} onPress=\{onOpen\}/);
  assert.match(credit, /calculatedValue: \{ flexShrink: 1, textAlign: 'right' \}/);
  assert.doesNotMatch(credit, /Payment From|label="From"|Auto Pay/);
  assert.match(fields, /row: \{ minHeight: accountFormTokens\.fieldValueMinHeight, flexDirection: 'row', alignItems: 'center'/);
  assert.match(loan, /label="Interest Rate \(%\) \(Optional\)" leading=\{\{ icon: 'rate' \}\}/);
  assert.doesNotMatch(loan, />%<\/Text>/);
  assert.match(button, /toolbar: \{\s*visualSize: size\.dp36,\s*iconSize: size\.dp28/);
  assert.match(settings, /swipeAction = \{ circleSize: size\.dp36, iconSize: size\.dp20/);
  assert.match(swipe, /<MaterialSymbol name="delete" size=\{swipeAction\.iconSize\}/);
});

test('compact bank Add and payment choices preserve access and single-row navigation', () => {
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const nav = read('src/shared/ui/bottom-navigation.tsx');
  assert.match(bank, /export function BankPaymentModeAddButton\(\{ canAdd, onAdd, label = 'Add' \}[\s\S]*?label\?: 'Add' \| 'Link'/);
  assert.match(bank, /accessibilityLabel=\{label \+ ' Payment Mode'\} variant="outline" size="xs" width=\{accountFormTokens\.paymentMode\.addButtonWidth\} disabled=\{!canAdd\} onPress=\{onAdd\}/);
  assert.match(bank, /<BankPaymentModeAddButton canAdd=\{canAdd\} onAdd=\{onAdd\} \/>/);
  assert.match(bank, /<View style=\{styles\.choices\}>/);
  assert.doesNotMatch(bank, /ScrollView/);
  assert.match(bank, /choices: \{ flexDirection: 'row', alignItems: 'stretch'/);
  assert.doesNotMatch(bank, /flexWrap:/);
  assert.match(bank, /choiceTouch: \{ minHeight: accountFormTokens\.touchSize, minWidth: accountFormTokens\.touchSize, flexBasis: 0, flexShrink: 1/);
  assert.match(nav, /tabBarItemStyle: styles\.item/);
  assert.match(nav, /numberOfLines=\{1\}\s*adjustsFontSizeToFit minimumFontScale=\{bottomNavigation\.labelMinimumFontScale\}/);
  assert.match(nav, /label: \{ includeFontPadding: false, width: '100%', textAlign: 'center', flexShrink: 1 \}/);
});

test('compact day grid, side-by-side month and year, and controlled swipe reuse guarded month movement', () => {
  const grid = read('src/features/accounts/date-choice-grid.tsx');
  const calendar = read('src/features/accounts/calendar-date-choices.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  const swipe = read('src/features/accounts/use-calendar-month-swipe.ts');
  assert.match(grid, /minHeight: accountFormTokens\.date\.dayMinHeight/);
  assert.match(grid, /minHeight: accountFormTokens\.date\.dayMinHeight, flex: 1, minWidth: 0/);
  const gridLayout = read('src/features/accounts/date-choice-grid-layout.ts');
  const gridHook = read('src/features/accounts/use-date-choice-grid-layout.ts');
  assert.match(grid, /useDateChoiceGridLayout\(viewportWidth, period\)/);
  assert.match(gridLayout, /typographyTokens\.financialAmount\.fontSize \* scale \* \(period \? date\.periodLabelWidthEm : date\.dayLabelWidthEm\)/);
  assert.match(gridLayout, /const columns = width === 0 \? maximumColumns/);
  assert.match(grid, /const rows = splitDateChoiceRows\(choices, columns, calendarLayout\?\.rows\)/);
  assert.match(grid, /\{rows\.map\(\(row, rowIndex\) => <View key=\{row\[0\]\?\.day \?\? 'empty-row-' \+ rowIndex\}\s*style=\{\[styles\.dayRow, calendarLayout && \{ minHeight: calendarLayout\.minRowHeight \}\]\}>/);
  assert.match(grid, /dayRow: \{ flexDirection: 'row', alignItems: 'stretch', gap: accountFormTokens\.date\.gridGap \}/);
  assert.match(grid, /Array\.from\(\{ length: columns - row\.length \}/);
  assert.match(grid, /<View key=\{'empty-' \+ index\} pointerEvents="none" accessible=\{false\} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"/);
  assert.match(grid, /style=\{\[styles\.day, styles\.emptyDay\]\}/);
  assert.match(grid, /emptyDay: \{ borderWidth: accountFormTokens\.date\.dayBorderWidth, borderColor: 'transparent' \}/);
  assert.equal((grid.match(/<Pressable\b/g) ?? []).length, 1, 'Only actual dates have a press target');
  assert.doesNotMatch(grid + calendar, /paddingBottom:/);
  assert.doesNotMatch(grid, /flexWrap|flexBasis/);
  assert.doesNotMatch(gridLayout, /unmeasuredDayBasis|cellBasis/);
  assert.match(grid, /typographyTokens\.financialAmount, financialFontStyle\('600'\)/);
  assert.doesNotMatch(grid, /adjustsFontSizeToFit|minimumFontScale|fontSize:|allowFontScaling=\{false\}/);
  assert.match(grid, /<View onLayout=\{onGridLayout\} style=\{styles\.days\}>/);
  assert.match(gridLayout, /Math\.min\(maximumColumns, Math\.floor\(\(width \+ date\.gridGap\) \/ \(minWidth \+ date\.gridGap\)\)\)/);
  assert.match(gridHook, /const \{ fontScale \} = useWindowDimensions\(\)/);
  assert.match(gridHook, /resolveDateChoiceGridLayout\(hasViewport \? viewportWidth : measuredWidth, fontScale, period\)/);
  assert.match(gridHook, /calendarLayout: viewportWidth === undefined \? undefined : resolveCivilCalendarGridLayout\(hasViewport \? viewportWidth : measuredWidth, fontScale\)/);
  assert.match(gridLayout, /Math\.max\(Math\.ceil\(31 \/ dayColumns\), Math\.ceil\(date\.yearPageSize \/ periodColumns\)\)/);
  assert.match(gridLayout, /while \(rows\.length < minRows\) rows\.push\(\[\]\)/);
  assert.match(calendar, /<View style=\{styles\.navigationRow\}>[\s\S]*?\{navigation\.map/);
  assert.match(calendar, /navigationRow: \{ flexDirection: 'row'/);
  assert.match(calendar, /<View key=\{part\} style=\{styles\.navigation\}>/);
  assert.match(calendar, /navigation: \{ flex: accountFormTokens\.date\.navigationFlex, minWidth: 0, flexDirection: 'row', alignItems: 'center' \}/);
  assert.doesNotMatch(calendar, /monthFlex|yearFlex/);
  assert.match(calendar, /<Text accessibilityLiveRegion=\{current \? 'polite' : 'none'\} numberOfLines=\{1\}/);
  assert.match(controller, /\.\.\.formatCalendarNavigationLabel\(presentedCalendarDatePicker, part\)/);
  assert.match(calendar, /<View \{\.\.\.panHandlers\} onLayout=\{onViewportLayout\} style=\{styles\.viewport\}>/);
  assert.match(calendar, /<Animated.View style=\{\{ transform: \[\{ translateX \}\] \}\}>/);
  assert.match(calendar, /<CalendarPageTrack track=\{track\} width=\{width\} previous=\{previousChoices\} value=\{choices\} next=\{nextChoices\}/);
  assert.match(calendar, /<DateChoiceGrid choices=\{pageChoices\} interactionBlocked=\{busy \|\| !current\} viewportWidth=\{width\} period=\{period\}/);
  assert.match(calendar, /<View key=\{frame.page\} pointerEvents=\{frame.current \? 'auto' : 'none'\} accessible=\{false\}/);
  assert.match(calendar, /accessibilityElementsHidden=\{!frame.current\} importantForAccessibility=\{frame.current \? 'auto' : 'no-hide-descendants'\}/);
  assert.match(calendar, /viewport: \{ alignSelf: 'stretch', overflow: 'hidden' \}/);
  assert.match(calendar, /onPress=\{part === pagePart \? \(\) => navigatePage\(-1\) : onPrevious\}/);
  assert.match(calendar, /onPress=\{part === pagePart \? \(\) => navigatePage\(1\) : onNext\}/);
  assert.match(swipe, /current\.origin !== start\.origin/);
  assert.match(swipe, /if \(admitted && now\.onStep\(step\)\) return/);
  assert.match(swipe, /position\.setValue\(calendarDragPosition\(current\.home, start\.dx \+ gesture\.dx/);
  assert.match(swipe, /Animated\.timing\(position, \{/);
  assert.match(swipe, /useNativeDriver: true/);
  assert.match(swipe, /if \(sequence\.current !== ticket\) return/);
  assert.match(swipe, /if \(current\.reduceMotion \|\| widthRef\.current <= 0\)/);
  assert.match(swipe, /useLayoutEffect\(\(\) => cancelMotion, \[cancelMotion\]\)/);
  assert.match(controller, /previousChoices: previousPage \? calendarChoices\(previousPage, false\) : null/);
  assert.match(controller, /nextChoices: nextPage \? calendarChoices\(nextPage, false\) : null/);
  assert.match(grid, /disabled=\{disabled \|\| interactionBlocked\}/);
  assert.doesNotMatch(swipe, /useHapticFeedback|expo-haptics|dispatch\(/);
  assert.match(controller, /onStep: \(step: CalendarStep\) => navigateDatePicker\(\{ type: 'step', part: pagePart, step \}\)/);
  assert.match(controller, /calendarMoveOrigin\.current = target;\s*tap\(\); dispatch\(\{ type: 'calendar.navigate', key: origin\.key, revision: origin\.revision, intent \}\)/);
  assert.match(controller, /origin\.key !== presentedCalendarDatePicker\.key \|\| origin\.revision !== presentedCalendarDatePicker\.revision/);
});

test('four text-only payment pills use fitted labels with roomier editor spacing', () => {
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const tokens = read('src/shared/theme/tokens/components/account-form.ts');
  assert.match(bank, /compactModeLabels = \{ debitCard: 'Debit Card', upi: 'UPI', cheque: 'Cheque', internetBanking: 'Net Banking' \}/);
  assert.match(bank, /accessibilityLabel=\{label \+ ', maximum ' \+ limit\}/);
  assert.match(bank, /numberOfLines=\{1\} adjustsFontSizeToFit minimumFontScale=\{accountFormTokens\.paymentMode\.choiceLabelMinimumFontScale\}/);
  assert.match(bank, /editor: \{ gap: accountFormTokens\.paymentMode\.editorGap/);
  assert.match(tokens, /paymentMode: \{ disclosureIconSize: size\.dp32, disclosureGap: size\.dp6, editorGap: spacing\.lg, choiceGap: size\.dp4, choiceVisualHeight: size\.dp32/);
  const paymentMode = tokens.slice(tokens.indexOf('  paymentMode: {'), tokens.indexOf('  date: {'));
  assert.ok(paymentMode.length > 0);
  assert.match(paymentMode, /\beditorGap:\s*spacing\.lg\b/);
  assert.match(paymentMode, /\bchoiceGap:\s*size\.dp4\b/);
  assert.match(paymentMode, /\bchoiceVisualHeight:\s*size\.dp32\b/);
  assert.doesNotMatch(bank, /ScrollView|flexWrap:/);
});

test('payment choices keep icons only on added rows and compact text-only pills in a single non-scrolling row', () => {
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const tokens = read('src/shared/theme/tokens/components/account-form.ts');
  const editor = bank.slice(bank.indexOf('export function BankModeEditor'), bank.indexOf('export function BankModeFooter'));
  assert.ok(editor.length > 0);
  assert.doesNotMatch(editor, /<ModeIcon\b|<MaterialSymbol\b/);
  assert.match(bank, /<ModeIcon name=\{kind\} color=\{colors\.textPrimary\}/);
  assert.match(editor, /styles\.choiceLabel, typographyTokens\.secondary, fontStyle\('400'\)/);
  assert.match(bank, /choicePill: \{ flexDirection: 'row', alignItems: 'center', minHeight: accountFormTokens\.paymentMode\.choiceVisualHeight/);
  assert.match(tokens, /choiceVisualHeight: size\.dp32/);
  assert.match(bank, /choiceTouch: \{ minHeight: accountFormTokens\.touchSize, minWidth: accountFormTokens\.touchSize/);
  assert.match(bank, /choiceLabel: \{ flex: 1, minWidth: 0, textAlign: 'center'/);
  assert.match(bank, /flexGrow: accountFormTokens\.paymentMode\.choiceFlex\[kind\]/);
  assert.match(tokens, /choiceFlex: \{ debitCard: 1\.25, upi: 0\.75, cheque: 1, internetBanking: 1\.4 \}/);
  assert.doesNotMatch(bank, /ScrollView|flexWrap:/);
});

test('added payment modes show only their icon and nickname on one line, preserving type accessibility', () => {
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const list = bank.slice(bank.indexOf('export function BankPaymentModes'), bank.indexOf('export function BankModeEditor'));
  assert.ok(list.length > 0);
  const identity = bank.slice(bank.indexOf('function BankPaymentModeIdentity'), bank.indexOf('export function BankPaymentModes'));
  assert.match(list, /<BankPaymentModeIdentity name=\{name\} kind=\{kind\} label=\{label\} \/>/);
  assert.match(identity, /accessibilityLabel=\{name \+ ', ' \+ label\}/);
  assert.match(identity, /<ModeIcon name=\{kind\} color=\{colors\.textPrimary\} \/>/);
  assert.match(identity, /<Text numberOfLines=\{1\} ellipsizeMode="tail"\s*style=\{\[styles\.rowText, typographyTokens\.body, fontStyle\('400'\), \{ color: colors\.textPrimary \}\]\}>\{name\}<\/Text>/);
  assert.doesNotMatch(identity + list, />\{label\}<\/Text>/);
  assert.match(bank, /rowIdentity: \{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center'/);
  assert.match(bank, /rowText: \{ flex: 1, minWidth: 0 \}/);
  assert.match(list, /accessibilityState=\{\{ expanded: menuExpanded, disabled \}\} disabled=\{disabled\} onPress=\{onOpenMenu\}/);
  assert.match(list, /<MaterialTabIcon name="more_horiz" weight=\{200\} size=\{accountFormTokens\.paymentMode\.menuIconSize\}/);
  assert.doesNotMatch(list, /onPress=\{onEdit\}|onPress=\{onRemove\}|<RowAction/);
});

test('account fields share the caption slot and currency-safe value area except the first Name field', () => {
  const fields = read('src/features/accounts/account-form-fields.tsx');
  const tokens = read('src/shared/theme/tokens/components/account-form.ts');
  const input = read('src/shared/ui/input-field.tsx');
  const screen = read('src/features/accounts/add-account-screen.tsx');
  assert.match(fields, /\{\(label \|\| reserveCaption\) && <View style=\{styles\.captionSlot\}>\s*\{label && <Text/);
  assert.match(fields, /reserveCaption = true/);
  assert.match(fields, /<AccountFieldRow leading=\{\{ icon: 'text_fields_alt' \}\} reserveCaption=\{false\}>/);
  assert.equal((fields.match(/reserveCaption=\{false\}/g) ?? []).length, 1);
  assert.match(fields, /captionSlot: \{ minHeight: accountFormTokens\.captionMinHeight, justifyContent: 'flex-end' \}/);
  assert.match(fields, /row: \{ minHeight: accountFormTokens\.fieldValueMinHeight, flexDirection: 'row', alignItems: 'center'/);
  assert.match(tokens, /fieldValueMinHeight: size\.dp56, captionMinHeight: size\.dp16/);
  assert.match(input, /display: \{ includeFontPadding: false, textAlignVertical: 'center' \}/);
  assert.match(screen, /gap: accountFormTokens\.sectionGap/);
  for (const path of ['add-account-screen.tsx', 'credit-card-fields.tsx', 'loan-fields.tsx', 'investment-fields.tsx']) {
    const source = read('src/features/accounts/' + path);
    assert.match(source, /<AccountNameField label="Name"/);
    assert.doesNotMatch(source, /<AccountNameField label="(?:Account|Loan|Card) Name"/);
  }
});
test('payment overflow has compact shape, accessible overlay, and guarded controller actions', () => {
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const screen = read('src/features/accounts/add-account-screen.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  const tabIcon = read('src/shared/ui/material-tab-icon.tsx');
  assert.match(bank, /menuTouch: \{ width: accountFormTokens\.touchSize, minHeight: accountFormTokens\.touchSize/);
  assert.match(bank, /menuShape: \{ width: accountFormTokens\.paymentMode\.menuVisualSize, height: accountFormTokens\.paymentMode\.menuVisualSize/);
  const popup = read('src/shared/ui/popup-menu.tsx');
  assert.match(bank, /label: 'Edit', accessibilityLabel: 'Edit ' \+ name, icon: actionSymbols\.edit, onPress: onEdit/);
  assert.match(bank, /label: 'Delete', accessibilityLabel: 'Delete ' \+ name, icon: actionSymbols\.remove, tone: 'destructive', onPress: onRemove/);
  assert.match(popup, /accessibilityViewIsModal onAccessibilityEscape=\{onDismiss\}/);
  assert.match(screen, /contentAccessibilityHidden=\{paymentMenu !== null\} scrollEnabled=\{paymentMenu === null\}/);
  assert.match(read('src/shared/ui/screen-scaffold.tsx'), /accessibilityElementsHidden=\{contentAccessibilityHidden\}/);
  assert.match(screen, /\{paymentMenu && <BankPaymentModeMenu \{\.\.\.paymentMenu\} \/>\}/);
  assert.match(controller, /accountEditorInteraction\(sheetRequested, activeMenu !== null, exitRequested\)/);
  assert.match(controller, /usePreventRemove\(preventRemove \|\| \(!exitRequested && saveEditor.locked\), \(\) => \{\s*if \(closing.current \|\| saveEditor.isRunning\(\)\) return;\s*if \(saveEditor.blocksEdits\(\)\) close\(\);\s*else if \(activeMenu\) dismissModeMenu\(\);\s*else dismissSheet\(\);/);
  assert.doesNotMatch(controller, /usePreventRemove\(interactionBlocked|navigation\.dispatch\(data\.action\)|resumedExit/);
  assert.match(controller, /menuOrigin\.current\?\.key !== activeMenu\.key/);
  assert.match(tabIcon, /size = bottomNavigation\.iconSize/);
  assert.doesNotMatch(bank, /<Modal\b|<RowAction\b/);
});

test('compact currency circles, thin unselected calendar borders and title-free payment menu', () => {
  const tokens = read('src/shared/theme/tokens/components/account-form.ts');
  const grid = read('src/features/accounts/date-choice-grid.tsx');
  const selector = read('src/shared/ui/currency-selector.tsx');
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const menu = bank.slice(bank.indexOf('export function BankPaymentModeMenu'), bank.indexOf('export function BankPaymentModeAddButton'));
  assert.match(tokens, /iconSize: size\.dp32, touchSize: size\.dp44, radius: radius\.full/);
  assert.match(selector, /width: currencySelectorTokens\.iconSize, height: currencySelectorTokens\.iconSize/);
  assert.match(tokens, /dayBorderWidth: selectionBorder\.unselected, selectedDayBorderWidth: selectionBorder\.selected/);
  assert.match(grid, /borderWidth: selected \? accountFormTokens\.date\.selectedDayBorderWidth : accountFormTokens\.date\.dayBorderWidth/);
  assert.match(grid, /minHeight: accountFormTokens\.date\.dayMinHeight/);
  assert.match(grid, /minHeight: accountFormTokens\.date\.dayMinHeight, flex: 1, minWidth: 0/);
  const popup = read('src/shared/ui/popup-menu.tsx');
  assert.match(menu, /<PopupMenu anchor=\{anchor\} disabled=\{disabled\}/);
  assert.doesNotMatch(menu + popup, /accessibilityRole="header"|>\{name\}<\/Text>|menuTitle/);
  assert.match(popup, /accessibilityLabel=\{action\.accessibilityLabel\}/);
  assert.match(popup, /onAccessibilityEscape=\{onDismiss\}/);
  assert.match(popup, /onPress=\{onPressDismiss \?\? onDismiss\}/);
});

test('payment popup delegates its full material shell, action rows and placement to shared PopupMenu', () => {
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const popup = read('src/shared/ui/popup-menu.tsx');
  const menu = bank.slice(bank.indexOf('export function BankPaymentModeMenu'), bank.indexOf('export function BankPaymentModeAddButton'));
  assert.match(menu, /<PopupMenu anchor=\{anchor\} disabled=\{disabled\}/);
  assert.doesNotMatch(menu, /SurfaceBackground|useAppTheme|borderColor|useAnchoredPopup|StyleSheet/);
  assert.match(popup, /resolveSurfaceChrome\(resolvedSurfaceStyle\)/);
  assert.match(popup, /backgroundColor: colors\[backdropRole\]/);
  assert.match(popup, /borderColor: colors\[borderRole\]/);
  assert.match(popup, /\{ready && <SurfaceBackground variant="popup" \/>\}/);
  assert.match(popup, /action\.tone === 'destructive' \? colors\.destructive : colors\.textPrimary/);
  assert.match(popup, /fontStyle\('400'\)/);
  assert.match(popup, /menuCard: \{ position: 'absolute'[^}]*overflow: 'hidden'/);
  assert.match(popup, /menuAction: \{ minHeight: popupTokens\.actionMinHeight/);
  assert.match(popup, /menuLabel: \{ flexShrink: 1 \}/);
  assert.match(popup, /accessibilityLabel=\{action\.accessibilityLabel\}/);
  assert.match(menu, /label: 'Edit'[\s\S]*label: 'Delete'/);
});

test('payment popup anchors to the selected visual circle rather than centering', () => {
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const popup = read('src/shared/ui/popup-menu.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  const placement = read('src/shared/ui/use-anchored-popup.ts');
  assert.match(bank, /<View ref=\{anchorRef\} collapsable=\{false\} style=\{\[styles\.menuShape/);
  assert.match(controller, /anchor: menuAnchors\.current\.get\(activeMenu\.id\) \?\? null/);
  assert.match(popup, /useAnchoredPopup\(\{\s*anchor, maxWidth: popupTokens\.maxWidth/);
  assert.match(popup, /onLayout=\{onCardLayout\} pointerEvents=\{ready \? 'auto' : 'none'\}/);
  assert.match(popup, /styles\.menuCard, cardStyle/);
  assert.doesNotMatch(popup, /menuSafeArea|menuOverlay: \{ justifyContent: 'center'/);
  assert.match(placement, /anchor\.measureInWindow/);
  assert.match(placement, /overlay\.measureInWindow/);
  assert.match(placement, /resolveAnchoredPopup/);
  assert.match(placement, /Keyboard\.addListener\('keyboardDidHide'/);
});

test('compact account gutters, calculated Card spacing and investment tenure unit preserve field behavior', () => {
  const screen = read('src/features/accounts/add-account-screen.tsx');
  const credit = read('src/features/accounts/credit-card-fields.tsx');
  const investment = read('src/features/accounts/investment-fields.tsx');
  const tokens = read('src/shared/theme/tokens/components/account-form.ts');
  const hook = read('src/shared/ui/use-anchored-popup.ts');
  const controller = read('src/features/accounts/use-add-account.ts');
  assert.match(tokens, /horizontalPadding: layout\.screenHorizontalPadding, topPadding: spacing\.sm/);
  assert.match(screen, /<ScreenScaffold profile="editor"/);
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  assert.match(scaffold, /paddingHorizontal: accountFormTokens\.horizontalPadding, paddingBottom: accountFormTokens\.verticalPadding/);
  assert.match(scaffold, /const topClearance = topBar\.height \+ insets\.top \+ accountFormTokens\.topPadding/);
  assert.match(scaffold, /paddingTop: topClearance/);
  assert.match(credit, /calculatedContent: \{ gap: accountFormTokens\.calculatedValues\.rowGap \}/);
  assert.match(tokens, /calculatedValues: \{ rowGap: spacing\.lg, trackHeight: size\.dp3, trackRadius: radius\.full \}/);
  assert.match(investment, /<CalendarDateField label="Start Date" value=\{startDate\} expanded=\{dateExpanded\} disabled=\{dateDisabled\} onOpen=\{onOpenDate\}\s*display=\{startDateDisplay\} showChevron=\{false\} \/>/);
  assert.match(investment, /label="Tenure \(Months, Optional\)"/);
  assert.doesNotMatch(investment, />Months<\/Text>/);
  assert.match(investment, /accessibilityLabel="Tenure \(Months\), optional"/);
  assert.match(hook, /export type NativePopupAnchor = ComponentRef<typeof View>/);
  assert.match(hook, /useRef<NativePopupAnchor>\(null\)/);
  assert.match(controller, /new Map<number, NativePopupAnchor>/);
  assert.match(controller, /anchorRef: \(view: NativePopupAnchor \| null\)/);
});

test('icon policy preserves weight-200 linked payment modes and weight-300 account fields', () => {
  const icons = read('src/shared/ui/material-symbol.tsx');
  const more = read('src/features/settings/more-screen.tsx');
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const tabs = read('src/shared/ui/bottom-navigation.tsx');
  const tokens = read('src/shared/theme/tokens/components/account-form.ts');
  // Only owner-approved keypad and Backup glyphs may use weight 400.
  const weight400 = [...icons.matchAll(/^\s*(\w+): \{\s*weight: 400, viewBox: '0 -960 960 960'/gm)].map(match => match[1]).sort();
  assert.deepEqual(weight400, ['add_to_drive', 'backspace', 'cloud', 'cloud_done', 'cloud_lock', 'cloud_off', 'cloud_upload']);
  assert.equal((icons.match(/weight: 400/g) ?? []).length, weight400.length);
  assert.match(more, /name="database" weight=\{200\} size=\{iconTokens.settingsRow\}/);
  assert.match(tabs, /account: 'database'/);
  assert.match(tabs, /weight=\{focused \? 300 : 200\}/);
  for (const name of ['qr_code_2', 'credit_card', 'public', 'checkbook', 'add_link', 'add', 'edit', 'delete', 'edit_line', 'arrow_right', 'arrow_drop_down', 'check', 'radio_button_checked', 'radio_button_unchecked']) {
    assert.ok(icons.includes(name + ": {\n    weight: 200, viewBox: '0 -960 960 960',"));
  }
  assert.match(bank, /satisfies Record<BankModeKind, LightMaterialSymbolName>/);
  assert.doesNotMatch(bank, /weight=\{(?:300|400)\}/);
  assert.match(bank, /<MaterialTabIcon name="more_horiz" weight=\{200\}/);
  assert.match(tokens, /sectionGap: spacing\.sm/);
});

test('bottom sheet radios use real light variants without changing default payment glyphs', () => {
  const icons = read('src/shared/ui/material-symbol.tsx');
  const control = read('src/shared/ui/selection-control.tsx');
  assert.match(icons, /const lightSymbols = \{[\s\S]*?radio_button_checked: symbols\.radio_button_checked,[\s\S]*?radio_button_unchecked: symbols\.radio_button_unchecked,/);
  assert.match(control, /name=\{selected \? 'radio_button_checked' : 'radio_button_unchecked'\} weight=\{200\} size=\{iconTokens\.sheetRadio\}/);
  // Only owner-approved keypad and Backup glyphs may use weight 400.
  const weight400 = [...icons.matchAll(/^\s*(\w+): \{\s*weight: 400, viewBox: '0 -960 960 960'/gm)].map(match => match[1]).sort();
  assert.deepEqual(weight400, ['add_to_drive', 'backspace', 'cloud', 'cloud_done', 'cloud_lock', 'cloud_off', 'cloud_upload']);
  assert.equal((icons.match(/weight: 400/g) ?? []).length, weight400.length);
});

test('linked rows, group typography, credit card icons and investment date share compact form metrics', () => {
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const screen = read('src/features/accounts/add-account-screen.tsx');
  const fields = read('src/features/accounts/account-form-fields.tsx');
  const credit = read('src/features/accounts/credit-card-fields.tsx');
  const investment = read('src/features/accounts/investment-fields.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  const tokens = read('src/shared/theme/tokens/components/account-form.ts');
  assert.match(bank, /row: \{ minHeight: accountFormTokens\.touchSize, flexDirection: 'row', alignItems: 'center' \}/);
  assert.match(bank, /section: \{ gap: accountFormTokens\.paymentMode\.listGap, paddingTop: accountFormTokens\.rowGap \}/);
  assert.match(tokens, /listGap: size\.dp4/);
  assert.match(screen, /<Text style=\{\[typographyTokens\.body, fontStyle\('400'\), \{ color: colors\.textSecondary \}\]\}>Group<\/Text>/);
  assert.match(screen, /styles\.groupLabel, typographyTokens\.body, fontStyle\('400'\)/);
  assert.match(fields, /const color = colors\.textPrimary/);
  assert.match(fields, /<AccountFieldIcon icon=\{leading\.icon\} color=\{color\}/);
  assert.doesNotMatch(credit, /label="From"|Payment From|Auto Pay|icon: '(?:payments|autoPay)'|<Toggle\b/);
  assert.match(credit, /color: colors\.textSecondary \}\]\}>Available Limit<\/Text>/);
  assert.match(credit, /color: colors\.textSecondary \}\]\}>Credit Utilization<\/Text>/);
  assert.match(tokens, /selectedBorderWidth: selectionBorder\.selected, gap: 0, labelGap: size\.dp2/);
  assert.match(controller, /startDateDisplay: formatCalendarDateDisplay\(investmentDraft\.startDate\)/);
  assert.match(investment, /display=\{startDateDisplay\} showChevron=\{false\}/);
});

test('shared glyph rendering and selectable outline policies avoid feature-local overrides', () => {
  const glyph = read('src/shared/ui/material-glyph.tsx');
  const symbols = read('src/shared/ui/material-symbol.tsx');
  const tabs = read('src/shared/ui/material-tab-icon.tsx');
  const radio = read('src/shared/ui/selection-control.tsx');
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const appearance = read('src/features/settings/appearance-options.tsx');
  const picker = read('src/features/accounts/account-group-picker.tsx');
  const currency = read('src/features/currency/currency-option-sheet.tsx');
  assert.match(glyph, /<Svg accessible=\{false\}/);
  assert.match(symbols, /<MaterialGlyph/);
  assert.match(tabs, /<MaterialGlyph/);
  assert.doesNotMatch(symbols + tabs, /react-native-svg|<Svg\b|<Path\b/);
  assert.match(radio, /weight=\{200\} size=\{iconTokens\.sheetRadio\}/);
  const options = read('src/shared/ui/option-row.tsx');
  for (const source of [appearance, picker, currency]) {
    assert.match(source, /<OptionRow\b/);
    assert.doesNotMatch(source, /<SelectionControl/);
  }
  assert.match(options, /<SelectionControl selected=\{selected\}/);
  assert.doesNotMatch(options, /<SelectionControl[^>]*\bsize=/);
  for (const source of [bank, appearance]) {
    assert.match(source, /borderWidth: selected \? selectionBorder\.selected : selectionBorder\.unselected/);
  }
});

test('civil Calendar has leading Date action, equal Month/Year mode targets and one guarded page track', () => {
  const calendar = read('src/features/accounts/calendar-date-choices.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  const reducer = read('src/features/accounts/account-setup-session.ts');
  const nav = read('src/features/accounts/calendar-picker-navigation.ts');
  assert.match(calendar, /<View style=\{styles\.navigationRow\}>\s*\{!periodOnly && <Pressable accessibilityRole="button" accessibilityLabel="Show dates"/);
  assert.match(calendar, /onPress=\{\(\) => onMode\('date'\)\}/);
  assert.match(calendar, /<MaterialSymbol name="calendar_month" weight=\{200\} size=\{accountFormTokens\.date\.iconSize\} color=\{mode === 'date' \? colors\.accent : colors\.textPrimary\}/);
  const materialSymbols = read('src/shared/ui/material-symbol.tsx');
  assert.match(materialSymbols, /calendar_month: \{\s*weight: 300,/);
  assert.match(materialSymbols, /const lightCalendarSymbols = \{\s*calendar_month: \{ weight: 200, viewBox: '0 -960 960 960', d: 'M224\.62-120/);
  assert.match(materialSymbols, /name: keyof typeof lightSymbols; weight: 200; presentation\?: never/);
  assert.match(materialSymbols, /props\.weight === 200 \? lightSymbols\[props\.name\]/);
  assert.match(read('src/features/accounts/account-form-fields.tsx'), /<MaterialSymbol name=\{fieldSymbols\[icon\]\} size=\{accountFormTokens\.leading\.iconSize\} color=\{color\}/);
  assert.match(calendar, /accessibilityLabel=\{'Choose ' \+ part \+ ', ' \+ accessibilityLabel\}/);
  assert.match(calendar, /accessibilityHint=\{part === 'year' && yearRange \? 'Visible years ' \+ yearRange : undefined\}/);
  assert.doesNotMatch(calendar, /\{yearRange && <Text|>\{yearRange\}<\/Text>/);
  const modeSurface = read('src/shared/ui/selection-mode-surface.tsx');
  assert.match(modeSurface, /borderColor: selected \? colors\.accent : colors\.surfaceBorder,\s*borderWidth: selected \? selectionBorder\.selected : selectionBorder\.unselected/);
  assert.match(calendar, /<SelectionModeSurface shape="circle" selected=\{mode === 'date'\}>\s*<MaterialSymbol/);
  assert.match(calendar, /<SelectionModeSurface shape="pill" selected=\{mode === part\}>\s*<CalendarNavigationValue/);
  assert.match(modeSurface, /modeOutline: \{ minHeight: accountFormTokens\.date\.modeVisualSize, borderRadius: accountFormTokens\.date\.modeRadius, justifyContent: 'center', overflow: 'hidden' \}/);
  assert.match(calendar, /import \{ SelectionModeSurface \} from '\.\.\/\.\.\/shared\/ui\/selection-mode-surface'/);
  assert.equal((calendar.match(/<SelectionModeSurface\b/g) ?? []).length, 2);
  assert.doesNotMatch(calendar, /<SurfaceBackground\b/);
  assert.equal((modeSurface.match(/<SurfaceBackground variant="card" \/>/g) ?? []).length, 1);
  assert.match(modeSurface, /dateModeCircle: \{ width: accountFormTokens\.date\.modeVisualSize, height: accountFormTokens\.date\.modeVisualSize, alignItems: 'center' \}/);
  assert.match(modeSurface, /modePill: \{ alignSelf: 'stretch', minWidth: 0 \}/);
  assert.match(calendar, /navigationLabel: \{ flex: 1, minWidth: 0, minHeight: accountFormTokens\.touchSize, justifyContent: 'center' \}/);
  assert.match(calendar, /<View key=\{part\} style=\{styles\.navigation\}>\s*<Pressable accessibilityRole="button" accessibilityLabel=\{'Previous '[\s\S]*?<\/Pressable>\s*<Pressable accessibilityRole="button" accessibilityLabel=\{'Choose '[\s\S]*?<SelectionModeSurface shape="pill" selected=\{mode === part\}>\s*<CalendarNavigationValue[^>]*label=\{label\}[^>]*\/>\s*<\/SelectionModeSurface>\s*<\/Pressable>\s*<Pressable accessibilityRole="button" accessibilityLabel=\{'Next '/);
  assert.match(calendar, /arrow: \{ minWidth: accountFormTokens\.touchSize, minHeight: accountFormTokens\.touchSize, alignItems: 'center', justifyContent: 'center' \}/);
  assert.match(calendar, /previousArrow: \{ alignItems: 'flex-end', paddingEnd: accountFormTokens\.date\.arrowInset \}/);
  assert.match(calendar, /nextArrow: \{ alignItems: 'flex-start', paddingStart: accountFormTokens\.date\.arrowInset \}/);
  assert.match(calendar, /\[styles\.arrow, styles\.previousArrow, \(pressed \|\| previousDisabled\)/);
  assert.match(calendar, /\[styles\.arrow, styles\.nextArrow, \(pressed \|\| nextDisabled\)/);
  assert.equal((calendar.match(/weight=\{200\} size=\{accountFormTokens\.date\.arrowIconSize\}/g) ?? []).length, 2);
  assert.match(calendar, /accessibilityState=\{\{ selected: mode === part, disabled: modeDisabled \}\}/);
  assert.match(calendar, /disabled=\{modeDisabled\} onPress=\{\(\) => onMode\(part\)\}/);
  assert.match(calendar, /const modeDisabled = busy \|\| !swipe\.enabled/);
  assert.match(calendar, /const period = mode !== 'date'/);
  assert.match(calendar, /useCalendarPageSwipe\(swipe\)/);
  assert.match(controller, /origin: presentedCalendarDatePicker\.key \+ ':' \+ presentedCalendarDatePicker\.revision/);
  assert.match(controller, /if \(interactive\) navigateDatePicker\(\{ type: 'choose', part, value: choice\.day \}\)/);
  assert.match(reducer, /picker\.revision !== action\.revision/);
  assert.match(reducer, /if \(picker\.mode !== 'date'\) return current/);
  assert.match(nav, /return mode === 'date' \? 'month' : 'year'/);
  assert.match(nav, /picker\.yearPageStart \+ intent\.step \* yearPageSize/);
  assert.doesNotMatch(calendar, /useState|useHapticFeedback|dispatch\(/);
});

test('calendar changing header values and grids share one normalized track with stable page identities', () => {
  const calendar = read('src/features/accounts/calendar-date-choices.tsx');
  const swipe = read('src/features/accounts/use-calendar-month-swipe.ts');
  const controller = read('src/features/accounts/use-add-account.ts');
  assert.match(calendar, /<CalendarDatePages key=\{props\.swipe\.trackKey\} \{\.\.\.props\}/);
  assert.match(controller, /trackKey: presentedCalendarDatePicker\.key \+ ':' \+ presentedCalendarDatePicker\.mode/);
  assert.match(controller, /page: calendarPageIndex\(presentedCalendarDatePicker\)/);
  assert.match(controller, /labelSpan: calendarHeaderPageSpan\(presentedCalendarDatePicker, part\)/);
  assert.match(controller, /previousLabel: previousPage \? \{ label: formatCalendarNavigationLabel\(previousPage, part\)\.label, span: calendarHeaderPageSpan\(previousPage, part\) \} : null/);
  assert.match(controller, /nextLabel: nextPage \? \{ label: formatCalendarNavigationLabel\(nextPage, part\)\.label, span: calendarHeaderPageSpan\(nextPage, part\) \} : null/);
  assert.match(calendar, /<CalendarHeaderValue key=\{value.label\} track=\{track\} width=\{width\} value=\{value\} current=\{value.label === label\}/);
  assert.match(calendar, /value !== null && value.label !== label/);
  assert.match(calendar, /values.findIndex\(item => item.label === value.label\) === index/);
  assert.match(calendar, /useCalendarLabelTranslation\(track.position, width, track.anchor, track.rtl, value.span\)/);
  assert.match(swipe, /calendarLabelTrackFrame\(anchor, first, last, rtl\)/);
  assert.match(swipe, /position\.interpolate\(\{ \.\.\.frame, extrapolate: 'clamp' \}\)/);
  assert.match(calendar, /accessibilityElementsHidden=\{!current\}/);
  assert.doesNotMatch(calendar, /const stationary =/);
  assert.match(calendar, /useCalendarTrackTranslation\(track\.position, width\)/);
  assert.match(calendar, /page: track\.page - 1, offset: track\.previousOffset/);
  assert.match(calendar, /page: track\.page, offset: track\.currentOffset/);
  assert.match(calendar, /page: track\.page \+ 1, offset: track\.nextOffset/);
  assert.match(calendar, /frame\.offset \* width/);
  assert.match(swipe, /const \[anchor\] = useState\(swipe\.page\)/);
  assert.match(swipe, /const frame = calendarTrackFrame\(anchor, swipe\.page, rtl\)/);
  assert.match(swipe, /position\.setValue\(latest\.current\.home\)/);
  assert.match(swipe, /const destination = current\.home - \(admitted \? calendarPageOffset\(step, 1, direction\) : 0\)/);
  assert.match(swipe, /Animated\.multiply\(position, width\)/);
  assert.doesNotMatch(calendar, /useState|dispatch\(|useHapticFeedback/);
  assert.doesNotMatch(swipe, /position\.setValue\(0\)/);
});

test('shared display name limit is wired through native input, draft and write admission; list clipping is presentation-only', () => {
  const policy = read('src/domain/accounts/account-validation.ts');
  const fields = read('src/features/accounts/account-form-fields.tsx');
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const rename = read('src/features/accounts/manage-accounts-screen.tsx');
  const row = read('src/shared/ui/selection-row.tsx');
  assert.match(policy, /export const ACCOUNT_NAME_MAX_LENGTH = 30;/);
  const presentation = read('src/features/accounts/account-form-presentation.ts');
  assert.match(presentation, /maxLength: ACCOUNT_NAME_MAX_LENGTH,/);
  assert.match(presentation, /accessibilityHint: 'Maximum ' \+ ACCOUNT_NAME_MAX_LENGTH \+ ' characters'/);
  assert.match(fields, /\{\.\.\.accountNameInput\}/);
  assert.match(rename, /\{\.\.\.accountNameInput\}/);
  assert.doesNotMatch(fields + rename, /from '[^']*domain\//);
  assert.match(bank, /maxLength=\{BANK_MODE_NAME_MAX_LENGTH\}/);
  assert.match(read('src/features/accounts/bank-payment-mode-draft.ts'), /BANK_MODE_NAME_MAX_LENGTH = ACCOUNT_NAME_MAX_LENGTH/);
  assert.match(read('src/features/accounts/account-setup-session.ts'), /isAccountNameDraft\(action.value\)/);
  assert.match(read('src/features/accounts/use-integrated-manage-accounts.ts'), /!currentEditor\(current\) \|\| !isAccountNameDraft\(name\)\) return;/);
  assert.match(read('src/features/accounts/groups/cash/cash-form.ts'), /normalizeNewAccountName\(name\)/);
  assert.match(row, /numberOfLines=\{accountList \? 1 : undefined\} ellipsizeMode=\{accountList \? 'tail' : undefined\}/);
  assert.match(row, /accessibilityLabel=\{accessibilityLabel \?\? \[label, subtitle, value\]/);
});

test('amount field rejects whole invalid edits and retains signed Bank policy without native paste truncation', () => {
  const field = read('src/features/accounts/account-form-fields.tsx');
  const session = read('src/features/accounts/account-setup-session.ts');
  const controller = read('src/features/accounts/use-add-account.ts');
  const screen = read('src/features/accounts/add-account-screen.tsx');
  const policy = read('src/domain/money/amount-policy.ts');
  const money = field.slice(field.indexOf('export function AccountMoneyField'), field.indexOf('const styles'));
  assert.match(policy, /ACCOUNT_AMOUNT_INTEGER_DIGITS = 7/);
  assert.match(money, /accountAmountHint\(currencyCode, allowNegative\)/);
  assert.match(read('src/features/accounts/account-form-presentation.ts'), /const \{ precision \} = accountAmountLimits\(currency\);/);
  assert.match(money, /keyboardType=\{keypad.control \? 'default' : allowNegative \? Platform.OS === 'ios' \? 'numbers-and-punctuation' : 'numeric' : 'decimal-pad'\}/);
  assert.doesNotMatch(money, /maxLength=/);
  assert.match(session, /isAccountAmountDraft\(action.currency, action.value, target === 'bank'\)/);
  assert.match(session, /if \(!accepted\) return current;/);
  assert.match(read('src/features/accounts/application/shared-account-form.ts'), /!session.moneyInputErrors\[group\]\?\.length/);
  assert.match(controller, /allowNegativeOpening: group === 'bank'/);
  assert.match(screen, /allowNegative=\{allowNegativeOpening\}/);
  assert.match(screen, /amountError && <Text accessibilityRole="alert"/);
  assert.match(read('src/features/accounts/groups/cash/cash-form.ts'), /parseNewOpeningAmount\('cash', currency, commandOpeningAmount\)/);
});

test('Account Name callback carries its rendered form revision and checks it before group-specific draft writes', () => {
  const hook = read('src/features/accounts/use-add-account.ts');
  const reducer = read('src/features/accounts/account-setup-session.ts');
  assert.match(hook, /onName: \(value: string\) => dispatch\(\{ type: 'name', group, formRevision: current.formRevision, value \}\)/);
  assert.match(reducer, /if \(action.type === 'name' && \(action.formRevision !== current.formRevision \|\| !isAccountNameDraft\(action.value\)\)\) return current;/);
});

test('Add Account always presents the main currency and an eligible trailing add action in the same token geometry', () => {
  const selector = read('src/shared/ui/currency-selector.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  assert.match(controller, /currencyChoices: codes\.map\(\(code\)/);
  assert.doesNotMatch(controller, /codes\.length > 1/);
  assert.match(controller, /const canAddSubCurrency = available && getAvailableSubCurrencies\(preferences\)\.length > 0/);
  assert.match(controller, /onAddCurrency: canAddSubCurrency \? openSubCurrency : undefined/);
  assert.match(selector, /const itemCount = choices\.length \+ \(onAddCurrency \? 1 : 0\)/);
  assert.match(selector, /\{onAddCurrency && <Pressable accessibilityRole="button" accessibilityLabel="Add Sub Currency"/);
  assert.match(selector, /<View style=\{\[styles\.icon, \{ borderColor: colors\.surfaceBorder, borderWidth: currencySelectorTokens\.borderWidth/);
  assert.match(selector, /<MaterialSymbol name="add" size=\{typographyTokens\.currencyChoiceSymbol\.fontSize\}/);
});

test('Add Sub Currency is routed only through the primary monetary field of each account form', () => {
  const root = 'src/features/accounts/';
  const fields = read(root + 'account-form-fields.tsx');
  assert.match(fields, /<CurrencySelector choices=\{currencyChoices\} disabled=\{disabled\} onAddCurrency=\{onAddCurrency\}/);
  for (const [file, label] of [['add-account-screen.tsx', 'Opening Amount'], ['credit-card-fields.tsx', 'Total Credit Limit'], ['loan-fields.tsx', 'Loan Amount'], ['investment-fields.tsx', 'Amount']]) {
    const source = read(root + file);
    const controls = source.match(/<AccountMoneyField\b[^]*?\/>/g) ?? [];
    const withAdd = controls.filter(field => field.includes('onAddCurrency={onAddCurrency}'));
    assert.equal(withAdd.length, 1);
    assert.ok(withAdd[0].includes('label="' + label + '"'));
  }
});

test('Add Sub Currency reuses the AccountSetupSheet host and existing option-row presentation', () => {
  const picker = read('src/features/accounts/account-group-picker.tsx');
  const view = read('src/features/accounts/add-account-screen.tsx');
  assert.equal((picker.match(/<BottomSheet\b/g) ?? []).length, 1);
  assert.equal((view.match(/<AccountSetupSheet\b/g) ?? []).length, 1);
  assert.match(view, /subCurrencyAdd=\{subCurrencyAdd\}/);
  assert.match(picker, /subCurrencyAdd \? 'Add Sub Currency'/);
  assert.match(picker, /headerGap="compact" actionPresentation="center" footerSpacing=\{modeEditor \? "roomy" : "standard"\}/);
  assert.match(picker, /<OptionRow key=\{code\} profile="emphasis" label=\{label\} selected=\{false\}/);
  assert.match(picker, /dismissDisabled=\{subCurrencyAdd\?\.isSaving === true\}/);
  assert.doesNotMatch(view + picker, /<CurrencyOptionSheet\b|<Modal\b/);
});

test('Add Sub Currency commits only current eligible display preferences and blocks competing form actions', () => {
  const controller = read('src/features/accounts/use-add-account.ts');
  assert.match(controller, /subCurrencyOrigin\.current = origin;[\s\S]*?setActiveSubCurrencyPicker\(origin\)/);
  assert.match(controller, /if \(subCurrencyOrigin\.current !== origin \|\| subCurrencyPending\.current/);
  assert.match(controller, /latest\.preferences !== origin\.expected[\s\S]*?!getAvailableSubCurrencies\(latest\.preferences\)\.some/);
  assert.match(controller, /subCurrencyPending\.current = true;[\s\S]*?await commitCurrencyPreference\(\{ type: 'add', code \}, origin\.expected\)/);
  assert.match(controller, /if \(saved\) \{\s*subCurrencyOrigin\.current = null;\s*setActiveSubCurrencyPicker\(null\);/);
  assert.match(controller, /if \(subCurrencyOrigin\.current \|\| subCurrencyPending\.current\) return;/);
  assert.match(controller, /const baseSheetRequested = [^\n]+activeSubCurrencyPicker !== null/);
  assert.match(controller, /const sheetRequested = [^\n]+activeSubCurrencyPicker !== null/);
  assert.match(controller, /!sheetRequested && !subCurrencyOrigin\.current && !subCurrencyPending\.current/);
  assert.match(controller, /if \(subCurrencyOrigin\.current !== activeSubCurrencyPicker \|\| subCurrencyPending\.current\) return;/);
  const add = controller.slice(controller.indexOf('async function addSubCurrency('), controller.indexOf('  const commonForm'));
  assert.doesNotMatch(add, /dispatch\(|setDraftState\(|type: 'currency'/);
});
