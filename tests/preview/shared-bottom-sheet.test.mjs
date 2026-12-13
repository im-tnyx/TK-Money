import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const read = (file) => readFileSync(path.join(process.cwd(), file), 'utf8');

test('BottomSheet owns native Modal, theme material, safe area and keyboard/scroll composition', () => {
  const shell = read('src/shared/ui/bottom-sheet.tsx');
  const policy = read('src/shared/ui/bottom-sheet-policy.ts');
  assert.equal((shell.match(/<Modal\b/g) ?? []).length, 1);
  assert.match(shell, /<Modal visible=\{visible\} transparent animationType=\{reduceMotion \? 'none' : 'fade'\}\s*onRequestClose=\{requestDismiss\} statusBarTranslucent navigationBarTranslucent/);
  assert.match(shell, /contentMounted = true/);
  assert.match(shell, /\{contentMounted && \(keyboardAvoiding/);
  assert.match(shell, /<KeyboardAvoidingView behavior="padding" enabled=\{visible\} style=\{styles\.keyboardHost\}/);
  assert.match(shell, /<ScrollView bounces=\{false\} keyboardShouldPersistTaps=\{keyboardAvoiding \? 'handled' : undefined\}/);
  assert.match(shell, /const \{ glass, backdropRole \} = resolveSurfaceChrome\(resolvedSurfaceStyle\)/);
  assert.match(shell, /backgroundColor: colors\[backdropRole\]/);
  assert.match(shell, /backgroundColor: glass \? 'transparent' : colors\.canvas, \.\.\.resolveBottomSheetInsets\(insets, keyboardOpen\)/);
  assert.match(shell, /\{glass && <SurfaceBackground variant="sheet" \/>\}/);
  assert.match(shell, /maxHeight: sheetTokens\.maxHeight, borderTopLeftRadius: sheetTokens\.radius, borderTopRightRadius: sheetTokens\.radius/);
  assert.match(policy, /resolveSheetHorizontalPadding\(insets\)/);
  assert.match(shell, /<Text accessibilityRole="header"/);
  assert.doesNotMatch(shell, /useState\(|useEffect\(|useRouter|useHapticFeedback|AsyncStorage|PanResponder|BlurView/);
});

test('all dismissal routes are controlled, disabled while hidden or saving, and preserve callback ownership', () => {
  const shell = read('src/shared/ui/bottom-sheet.tsx');
  assert.match(shell, /const blocked = isSheetDismissBlocked\(visible, dismissDisabled\)/);
  assert.match(shell, /const requestDismiss = \(\) => dispatchSheetDismissal\(visible, dismissDisabled, onDismiss\)/);
  assert.match(shell, /const pressDismiss = \(\) => dispatchSheetDismissal\(visible, dismissDisabled, onPressDismiss \?\? onDismiss\)/);
  assert.match(shell, /accessibilityViewIsModal onAccessibilityEscape=\{requestDismiss\}/);
  assert.match(shell, /accessibilityLabel=\{backdropLabel\}\s*accessibilityState=\{\{ disabled: blocked \}\} disabled=\{blocked\} onPress=\{pressDismiss\}/);
  assert.equal((shell.match(/disabled=\{blocked\} onPress=\{pressDismiss\}/g) ?? []).length, 3);
  assert.match(shell, /actionPresentation === 'ghost'/);
});

test('each existing feature retains one controlled shared sheet and its content-specific options', () => {
  const account = read('src/features/accounts/account-group-picker.tsx');
  const custom = read('src/features/accounts/custom-group-sheet.tsx');
  const currency = read('src/features/currency/currency-option-sheet.tsx');
  const appearance = read('src/features/settings/appearance-sheet.tsx');
  for (const view of [account, custom, currency, appearance]) {
    assert.match(view, /import \{ BottomSheet \} from '\.\.\/\.\.\/shared\/ui\/bottom-sheet'/);
    assert.equal((view.match(/<BottomSheet\b/g) ?? []).length, 1);
    assert.doesNotMatch(view, /<Modal\b|<ScrollView\b|<KeyboardAvoidingView\b|useSafeAreaInsets|resolveSheetHorizontalPadding/);
  }
  assert.match(account, /<BottomSheet visible=\{sheetVisible\}/);
  assert.match(account, /onDismiss=\{onDismissSheet\} onPressDismiss=\{onPressDismissSheet\} reduceMotion=\{reduceMotion\} keyboardAvoiding/);
  assert.match(account, /headerGap="compact" actionPresentation="center"/);
  assert.match(account, /modeEditor \? <BankModeEditor \{\.\.\.modeEditor\} \/> : dayPicker \? <CardDayChoices \{\.\.\.dayPicker\} \/> : calendarPicker \? <CalendarDateChoices \{\.\.\.calendarPicker\} \/>/);
  assert.match(custom, /visible=\{sheet !== null\} contentMounted=\{sheet !== null\}/);
  assert.match(custom, /dismissDisabled=\{disabled\} onDismiss=\{sheet\?\.onDismiss\}/);
  assert.match(custom, /keyboardAvoiding headerGap="compact" contentGap="roomy" actionPresentation="ghost"/);
  assert.match(custom, /<InputField key=\{sheet\.key\}/);
  assert.match(currency, /visible=\{visible\} contentMounted=\{sheet !== null\}/);
  assert.match(currency, /dismissDisabled=\{interactionDisabled\} onDismiss=\{onDismiss\} onPressDismiss=\{onPressDismiss\}/);
  assert.match(currency, /<OptionRow key=\{key\} profile="emphasis" label=\{label\} action=\{confirmation\}/);
  assert.match(read('src/shared/ui/option-row.tsx'), /accessibilityRole=\{action \? 'button' : 'radio'\}/);
  assert.match(appearance, /visible=\{group !== null\}/);
  assert.match(appearance, /dismissDisabled=\{isSaving\} onDismiss=\{onDismiss\} onPressDismiss=\{onPressDismiss\}/);
  assert.match(appearance, /contentGap="none" actionPresentation="right-text"/);
  assert.match(appearance, /\{group && <AppearanceOptionsContainer key=\{group\} group=\{group\} \/>\}/);
});

test('keyboard-aware sheet owns docked underlay and a non-scrolling footer within the shared gutter', () => {
  const shell = read('src/shared/ui/bottom-sheet.tsx');
  const keyboard = read('src/shared/ui/use-bottom-sheet-keyboard.ts');
  const account = read('src/features/accounts/account-group-picker.tsx');
  const custom = read('src/features/accounts/custom-group-sheet.tsx');
  assert.match(shell, /useBottomSheetKeyboard\(visible && keyboardAvoiding, reduceMotion\)/);
  assert.match(shell, /Platform\.OS === 'ios' && keyboardOpen && <View pointerEvents="none"/);
  assert.match(shell, /height: keyboardOverlap, backgroundColor: colors\.canvas/);
  assert.match(shell, /<\/ScrollView>\s*\{edgeFooter \? <Animated.View/);
  assert.match(shell, /: footer && <View style=\{\[styles\.footer, footerSpacing === 'roomy' && styles\.roomyFooter\]\}>/);
  assert.match(shell, /paddingBottom: footer \|\| keyboardOpen \? 0/);
  assert.match(keyboard, /keyboardWillChangeFrame/);
  assert.match(keyboard, /subscription\.remove\(\)/);
  assert.match(account, /footer=\{loanReview \? <LoanConfirmationFooter \{\.\.\.loanReview\} \/> : investmentReview \? <InvestmentConfirmationFooter \{\.\.\.investmentReview\} \/> : modeEditor \? <BankModeFooter canApply=\{modeEditor.canApply\} onApply=\{modeEditor.onApply\} \/>/);
  assert.match(custom, /footer=\{sheet && <Button label=/);
});

test('short sheets have no duplicated scroll bottom padding and long sheets may shrink above the keyboard', () => {
  const shell = read('src/shared/ui/bottom-sheet.tsx');
  const tokens = read('src/shared/theme/tokens/components/sheet.ts');
  assert.match(tokens, /contentBottomPadding: 0/);
  assert.match(shell, /sheet: \{[^}]*flexShrink: 1/);
  assert.match(shell, /footer: \{ flexShrink: 0/);
});

test('closed and keyboard-open sheets share one additive 16dp content gutter for footers and selection rows', () => {
  const account = read('src/features/accounts/account-group-picker.tsx');
  const tokens = read('src/shared/theme/tokens/components/sheet.ts');
  const policy = read('src/shared/ui/bottom-sheet-policy.ts');
  const shell = read('src/shared/ui/bottom-sheet.tsx');
  assert.match(tokens, /bottomContentGap: spacing\.lg/);
  assert.match(policy, /paddingBottom: keyboardOpen \? sheetTokens\.bottomContentGap : insets\.bottom \+ sheetTokens\.bottomContentGap/);
  assert.doesNotMatch(tokens + policy, /minimumBottomInset|keyboardBottomGap/);
  assert.match(shell, /\.\.\.resolveBottomSheetInsets\(insets, keyboardOpen\)/);
  assert.match(shell, /paddingBottom: footer \|\| keyboardOpen \? 0 : sheetTokens\.contentBottomPadding/);
  assert.match(shell, /footer: \{ flexShrink: 0, paddingTop: sheetTokens\.footerGap \}/);
  assert.match(shell, /roomyFooter: \{ paddingTop: sheetTokens\.roomyFooterGap \}/);
  assert.match(account, /footerSpacing=\{modeEditor \? "roomy" : "standard"\}/);
  for (const file of ['src/features/accounts/account-group-picker.tsx', 'src/features/accounts/custom-group-sheet.tsx', 'src/features/currency/currency-option-sheet.tsx', 'src/features/settings/appearance-sheet.tsx']) {
    assert.doesNotMatch(read(file), /bottomContentGap|minimumBottomInset|keyboardBottomGap|useSafeAreaInsets|resolveBottomSheetInsets/, file + ': the shared shell owns bottom spacing');
  }
});

test('keyboard-aware sheets use animated residual overlap on Android and preserve iOS avoidance', () => {
  const shell = read('src/shared/ui/bottom-sheet.tsx');
  const account = read('src/features/accounts/account-group-picker.tsx');
  const custom = read('src/features/accounts/custom-group-sheet.tsx');
  const payment = read('src/features/accounts/bank-payment-modes.tsx');
  const keyboard = read('src/shared/ui/use-bottom-sheet-keyboard.ts');
  assert.match(shell, /\{contentMounted && \(keyboardAvoiding\s*\? androidKeyboardAware/);
  assert.match(shell, /<Animated.View onLayout=\{onAndroidHostLayout\} style=\{\[styles\.keyboardHost, \{ paddingBottom: androidOffset \}\]\}>\{panel\}<\/Animated.View>/);
  assert.match(shell, /: <KeyboardAvoidingView behavior="padding" enabled=\{visible\}/);
  assert.match(shell, /androidKeyboardAware && \{ paddingBottom: androidBottomPadding \}/);
  assert.match(keyboard, /resolveAndroidKeyboardHostOverlap\(viewportBottom\.current, keyboardTop\.current\)/);
  assert.match(keyboard, /viewportBottom\.current = layout\.y \+ layout\.height/);
  assert.match(keyboard, /if \(enabled\) applyAndroidTarget\(null\)/);
  assert.match(keyboard, /value\.stopAnimation\(\)/);
  assert.match(keyboard, /Animated\.timing\(value, \{ toValue: to, duration, easing: Easing\.out\(Easing\.cubic\), useNativeDriver: false \}\)/);
  assert.match(keyboard, /resolveAndroidKeyboardAnimationDuration\(eventDuration, reduceMotion\)/);
  assert.match(keyboard, /androidOffset\.setValue\(0\)/);
  assert.match(shell, /keyboardHost: \{ flex: 1, justifyContent: 'flex-end' \}/);
  assert.doesNotMatch(shell, /<KeyboardAvoidingView[^>]*behavior=\{Platform/);
  assert.doesNotMatch(shell, /paddingBottom: keyboardOverlap|marginBottom: keyboardOverlap|translateY: -keyboardOverlap/);
  assert.match(account, /onDismiss=\{onDismissSheet\} onPressDismiss=\{onPressDismissSheet\} reduceMotion=\{reduceMotion\} keyboardAvoiding/);
  assert.match(account, /footer=\{loanReview \? <LoanConfirmationFooter \{\.\.\.loanReview\} \/> : investmentReview \? <InvestmentConfirmationFooter \{\.\.\.investmentReview\} \/> : modeEditor \? <BankModeFooter canApply=\{modeEditor.canApply\} onApply=\{modeEditor.onApply\} \/>/);
  assert.match(payment, /<InputField accessibilityLabel="Payment Mode Name"/);
  assert.match(custom, /keyboardAvoiding headerGap="compact"/);
  assert.match(custom, /footer=\{sheet && <Button label=/);
});

test('edge-to-edge footer moves the existing safe-area and keyboard gutter inside the material without changing inset sheets', () => {
  const shell = read('src/shared/ui/bottom-sheet.tsx');
  const material = read('src/shared/ui/surface-background.tsx');
  assert.match(shell, /footerPresentation = 'inset'/);
  assert.match(shell, /const edgeFooter = footerPresentation === 'edge-to-edge' && !!footer/);
  assert.match(shell, /edgeSheet: \{ paddingLeft: 0, paddingRight: 0, paddingBottom: 0 \}/);
  assert.match(shell, /edgeContentGutter = \{ marginLeft: contentInsets.paddingLeft, marginRight: contentInsets.paddingRight \}/);
  assert.match(shell, /!edgeFooter && androidKeyboardAware && \{ paddingBottom: androidBottomPadding \}/);
  assert.match(shell, /paddingLeft: insets.left, paddingRight: insets.right,\s*paddingBottom: androidKeyboardAware \? androidBottomPadding : contentInsets.paddingBottom/);
  assert.match(shell, /<SurfaceBackground variant="card" cardCorners="top" \/>/);
  assert.match(shell, /edgeFooter: \{ flexShrink: 0, borderTopLeftRadius: sheetTokens.radius, borderTopRightRadius: sheetTokens.radius, overflow: 'hidden' \}/);
  assert.match(material, /cardCorners = 'all'/);
  assert.match(material, /topCard: \{ borderTopLeftRadius: surfaceShape.cornerRadius, borderTopRightRadius: surfaceShape.cornerRadius \}/);
});

test('edge-to-edge footer abuts the scroll viewport without a fixed spacer', () => {
  const shell = read('src/shared/ui/bottom-sheet.tsx');
  const edge = shell.slice(shell.indexOf('{edgeFooter ? <Animated.View'), shell.indexOf(': footer && <View style={[styles.footer'));
  assert.match(shell, /<\/ScrollView>\s*\{edgeFooter \? <Animated.View/);
  assert.match(edge, /<Animated.View style=\{\[styles.edgeFooter, \{/);
  assert.doesNotMatch(edge, /marginTop|paddingTop|footerGap|roomyFooterGap/);
  assert.match(shell, /edgeFooter: \{ flexShrink: 0, borderTopLeftRadius: sheetTokens.radius, borderTopRightRadius: sheetTokens.radius, overflow: 'hidden' \}/);
  assert.match(shell, /paddingBottom: footer \|\| keyboardOpen \? 0 : sheetTokens.contentBottomPadding/);
  assert.match(shell, /footer: \{ flexShrink: 0, paddingTop: sheetTokens.footerGap \}/);
  assert.match(shell, /roomyFooter: \{ paddingTop: sheetTokens.roomyFooterGap \}/);
});

test('edge-to-edge footer gives the entire scroll body a trailing 16dp gutter without a fixed spacer', () => {
  const shell = read('src/shared/ui/bottom-sheet.tsx');
  assert.match(shell, /contentContainerStyle=\{\[\{[\s\S]*?paddingBottom: footer \|\| keyboardOpen \? 0 : sheetTokens.contentBottomPadding,\s*\}, edgeFooter && styles.edgeScrollContent\]\}/);
  assert.match(shell, /edgeScrollContent: \{ paddingBottom: sheetTokens.bottomContentGap \}/);
  const edge = shell.slice(shell.indexOf('{edgeFooter ? <Animated.View'), shell.indexOf(': footer && <View style={[styles.footer'));
  assert.doesNotMatch(edge, /marginTop|paddingTop|footerGap|roomyFooterGap/);
});
