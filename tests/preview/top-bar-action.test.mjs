import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const read = (file) => readFileSync(path.join(process.cwd(), file), 'utf8');

test('Main Currency Change retains the themed toolbar pill, symmetric slots and text fit', () => {
  const bar = read('src/shared/ui/top-bar.tsx');
  const button = read('src/shared/ui/button.tsx');
  const main = read('src/features/currency/main-currency-screen.tsx');
  assert.match(main, /label: 'Change', accessibilityLabel: 'Change Main Currency', disabled, onPress: onChange/);
  assert.match(bar, /<Button presentation="toolbar" variant="outline" tone="accent"\s*label=\{rightAction\.label\}/);
  assert.equal((bar.match(/hasTextAction && styles\.sideWithAction/g) ?? []).length, 2);
  assert.match(bar, /sideWithAction: \{ width: topBar\.textActionSideWidth \}/);
  assert.match(bar, /leadingAction: \{ width: topBar\.backButtonSize \+ topBar\.sidePadding \* 2, height: '100%' \}/);
  assert.match(button, /toolbarTextSlot: \{ alignItems: 'flex-end', paddingEnd: buttonTokens\.toolbar\.endPadding \}/);
  assert.match(button, /toolbarTextVisual: \{ width: '100%', paddingHorizontal: buttonTokens\.toolbar\.textHorizontalPadding \}/);
  assert.match(button, /numberOfLines=\{toolbar \? 1 : undefined\} adjustsFontSizeToFit=\{toolbar \? true : undefined\}/);
  assert.match(button, /minimumFontScale=\{toolbar \? buttonTokens\.toolbar\.minimumFontScale : undefined\}/);
});

test('Saved Sub Currency detail uses the shared toolbar delete icon and existing confirmation', () => {
  const bar = read('src/shared/ui/top-bar.tsx');
  const detail = read('src/features/currency/currency-detail-screen.tsx');
  const controller = read('src/features/currency/use-currency-settings.ts');
  assert.match(bar, /icon\?: 'add' \| 'delete' \| 'save'/);
  assert.match(bar, /const isIconAction = rightAction\?\.icon === 'add' \|\| rightAction\?\.icon === 'delete' \|\| rightAction\?\.icon === 'save'/);
  assert.match(bar, /if \(icon === 'delete'\) return \(\{ color, size \}\) => <MaterialSymbol name="delete" size=\{size\} color=\{color\} \/>/);
  assert.match(bar, /<Button presentation="toolbar" variant="outline" iconOnly\s*tone=\{rightAction\.icon === 'delete' \? 'destructive' : 'neutral'\}/);
  assert.match(bar, /icon=\{toolbarIcon\(rightAction\.icon\)\}/);
  assert.match(detail, /rightAction=\{isReady && detailCode \? \{\s*label: 'Remove Currency', icon: 'delete', accessibilityLabel: 'Remove ' \+ detailCode \+ ' currency',\s*disabled, onPress: onRemove,\s*\} : undefined\}/);
  assert.doesNotMatch(detail, /CurrencyRemoveButton/);
  assert.match(controller, /function remove\(\) \{ requestRemove\(detailCode\); \}/);
  assert.match(controller, /const target = savedSubCode\(selected, expected\)/);
  assert.match(controller, /state\.getSnapshot\(\)\.preferences !== expected/);
  assert.match(controller, /setActiveSheet\(\{ kind: 'confirm-remove', code: target, expected \}\)/);
  assert.match(controller, /if \(action\.type === 'remove' && mode === 'detail'\) setReturnAfterRemove\(true\)/);
  assert.match(controller, /type: 'remove', code: selected, confirmed: true/);
});

test('TopBar delegates rendering and touch guards to Button but retains semantic icons and one haptic', () => {
  const bar = read('src/shared/ui/top-bar.tsx');
  const button = read('src/shared/ui/button.tsx');
  assert.equal((bar.match(/<Button\b/g) ?? []).length, 3);
  assert.doesNotMatch(bar, /<Pressable\b|borderRadius:|styles\.iconCircle|styles\.textPill/);
  assert.match(bar, /<Button presentation="toolbar" variant="outline" tone="neutral" iconOnly\s*icon=\{toolbarIcon\(backIcon\)\}/);
  assert.match(bar, /if \(icon === 'back'\) return \(\{ color, size \}\) => <MaterialSymbol name=\{I18nManager\.isRTL \? 'chevron_right' : 'chevron_left'\} size=\{size\} color=\{color\} presentation="toolbar"/);
  assert.match(bar, /if \(icon === 'close'\) return \(\{ color, size \}\) => <MaterialSymbol name="close" size=\{size\} color=\{color\}/);
  assert.doesNotMatch(bar, /react-native-svg|<Svg\b|<Path\b/);
  assert.match(bar, /onPress=\{\(\) => \{ tap\(\); onBack\(\); \}\}/);
  assert.equal((bar.match(/if \(rightAction\.disabled\) return; tap\(\); rightAction\.onPress\(\);/g) ?? []).length, 2);
  assert.match(button, /toolbarSlot: \{ flex: 1, alignItems: 'center', justifyContent: 'center' \}/);
  assert.match(button, /toolbarVisual: \{\s*height: buttonTokens\.toolbar\.visualSize, borderWidth: StyleSheet\.hairlineWidth/);
  assert.match(button, /toolbarCircle: \{ width: buttonTokens\.toolbar\.visualSize \}/);
  assert.match(button, /<SurfaceBackground variant="toolbar" \/>\s*\{content\}/);
  assert.doesNotMatch(button, /useHapticFeedback/);
});

test('Add Account keeps the disabled circular Save symbol visible and guards current synthetic or isolated editor admission', () => {
  const bar = read('src/shared/ui/top-bar.tsx');
  const button = read('src/shared/ui/button.tsx');
  const screen = read('src/features/accounts/add-account-screen.tsx');
  const controller = read('src/features/accounts/use-add-account.ts');
  const cash = read('src/features/accounts/groups/cash/use-synthetic-cash-editor.ts');
  const shared = read('src/features/accounts/use-synthetic-shared-editor.ts');
  const form = read('src/features/accounts/application/shared-account-form.ts');
  assert.match(controller, /saveAction: \{ label: 'Save', icon: 'save' as const, accessibilityLabel: 'Save Account', disabled: !saveEditor.canSave \|\| exitRequested \|\| sheetRequested \|\| activeMenu !== null \|\| !entryCurrent\(\),\s*onPress: \(\) => \{ if \(!closing.current && !sheetRequested && activeMenu === null && navigation.isFocused\(\) && entryCurrent\(\)\) \{ Keyboard.dismiss\(\); saveEditor.save\(\); \} \} \}/);
  assert.match(controller, /const saveEditor = v9Runtime \|\| isolated \? v9Editor : legacySaveEditor/);
  assert.match(controller, /const allowLegacy = !v9Runtime && !isolated;/);
  assert.match(controller, /const entryCurrent = \(\) => !integrated \|\| integrated.isCurrent\(\);/);
  assert.match(controller, /const legacySaveEditor = useSyntheticSharedEditor\(\s*sharedFormContext\(current, available \? accountCurrencies\(preferences\) : \[\], editRevision, available && sceneReady && !formOverlayBlocked && allowLegacy\)/);
  assert.match(controller, /const legacySaveEditor = useSyntheticSharedEditor\([\s\S]*?\}, allowLegacy,\s*\);/);
  assert.match(shared, /const enabled = __DEV__ && synthetic && allowLegacy;/);
  assert.match(shared, /const canSave = !!runtime && state\?\.status === 'ready' && !state.busy && !state.recovery && !state.bankRecovery &&\s*!!state.rows && \(!state.editor \|\| !!owned\) && !locked && !!validateSharedForm\(rendered\)/);
  assert.match(shared, /now\.runtime !== runtime \|\|\s*now\.value.status !== 'ready' \|\| now\.value.busy \|\| now\.value.recovery \|\| now\.value.bankRecovery \|\| blocksEdits\(\)/);
  assert.match(shared, /if \(!expected \|\| !current \|\| expected.origin !== current.origin\) return;/);
  assert.match(form, /return validateBalanceForm\(context, \['cash', 'bank'\] as const\);/);
  assert.match(cash, /const enabled = __DEV__ && synthetic/);
  assert.match(cash, /const canSave = !!runtime && !pending && !list\?\.busy && listReady\(list\?\.read.status\) && \(!editor \|\| !!owned\) && !locked && valid.ok/);
  assert.match(cash, /now.runtime !== runtime \|\| now.recovery/);
  assert.match(screen, /toolbar=\{\{ title: 'Add Account'[^\n]*rightAction: saveAction/);
  assert.match(bar, /const disabledSave = rightAction\?\.icon === 'save' && rightAction\.disabled === true/);
  assert.match(bar, /disabled=\{rightAction\.disabled\}\s*keepDisabledVisible=\{disabledSave\}\s*accessibilityHint=\{disabledSave \? 'Saving is not available yet' : undefined\}/);
  assert.match(bar, /if \(icon === 'save'\) return \(\{ color, size \}\) => <MaterialSymbol name="save" size=\{size\} color=\{color\} presentation="toolbar" \/>/);
  assert.doesNotMatch(bar, /M3 10 L8 15 L17 5/);
  assert.match(button, /const visibleDisabled = toolbar && props\.keepDisabledVisible === true && disabled && !loading/);
  assert.match(button, /resolveToolbarButtonAppearance\(colors, tone, visibleDisabled, resolvedSurfaceStyle === 'glass'\)/);
  assert.match(button, /shouldMuteButton\(pressed, blocked, visibleDisabled\) && styles\.muted/);
  assert.match(button, /accessibilityState=\{\{ disabled: blocked, busy: loading \}\}/);
  assert.match(button, /disabled=\{blocked\}/);
  assert.match(button, /onPress=\{\(\) => \{ if \(!blocked\) onPress\(\); \}\}/);
});

test('navigation material has a single theme-driven layer and route-local scroll backdrop', () => {
  const surface = read('src/shared/ui/surface-background.tsx');
  const targets = read('src/shared/ui/backdrop-target.tsx');
  const navigation = read('src/shared/ui/bottom-navigation.tsx');
  const tabs = read('src/app/(tabs)/_layout.tsx');
  const route = read('src/app/add-account.tsx');
  const screen = read('src/features/accounts/add-account-screen.tsx');
  const settings = read('src/features/settings/settings-scaffold.tsx');
  const settingsController = read('src/features/settings/use-settings-scaffold.ts');
  const top = read('src/shared/ui/top-bar.tsx');
  assert.match(navigation, /backgroundColor: 'transparent',\s*\.\.\.\(resolvedSurfaceStyle === 'glass' && \{ position: 'absolute' as const \}\)/);
  assert.doesNotMatch(navigation, /route\.name === 'more'|backgroundColor: route\.name/);
  assert.match(navigation, /sceneStyle: \{ backgroundColor: colors\.canvas \}/);
  assert.match(navigation, /tabBarBackground: \(\) => <SurfaceBackground variant="bar" borderEdge="top" \/>/);
  assert.match(top, /<SurfaceBackground variant="bar" borderEdge="bottom" \/>/);
  assert.match(tabs, /<BackdropTargetProvider>/);
  assert.match(route, /<BackdropTargetProvider><NativeV10AccountEntryRoute kind="add" \/><\/BackdropTargetProvider>/);
  assert.match(targets, /export function useFocusedBackdrop\(\)/);
  assert.match(targets, /Platform\.OS === 'android' && glassEffect === 'native'/);
  assert.match(targets, /if \(nativeTarget\) setTarget\(backdropRef\)/);
  assert.match(targets, /if \(nativeTarget\) clearTarget\(backdropRef\)/);
  assert.match(targets, /clearOwnedTarget\(current, previous\)/);
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  assert.match(screen, /<ScreenScaffold profile="editor"/);
  assert.match(settings, /<ScreenScaffold profile="settings"/);
  assert.doesNotMatch(screen + settings + settingsController, /BlurTargetView|useFocusedBackdrop|<ScrollView|<KeyboardAvoidingView/);
  assert.match(scaffold, /const \{ backdropRef, nativeTarget \} = useFocusedBackdrop\(\)/);
  assert.match(scaffold, /const ScrollBackdrop = nativeTarget \? BlurTargetView : View/);
  assert.match(scaffold, /<ScrollBackdrop ref=\{backdropRef\} style=\{styles\.screen\}>/);
  assert.match(scaffold, /<\/ScrollBackdrop>\s*\{!usesTabToolbar && <View style=\{styles\.topBar\}><TopBar/);
  assert.match(read('src/shared/ui/tab-toolbar-provider.tsx'), /\{children\}\s*<PersistentTabTopBar store=\{store\} \/>/);
  assert.match(scaffold, /topBar: \{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 \}/);
  assert.match(scaffold, /const topClearance = topBar\.height \+ insets\.top \+ accountFormTokens\.topPadding/);
  assert.match(scaffold, /paddingTop: topClearance/);
  assert.match(scaffold, /contentInsetAdjustmentBehavior="never"/);
  assert.match(scaffold, /edges=\{\['left', 'right'\]\}/);
  assert.match(scaffold, /paddingBottom: glass \? bottomNavigation\.height \+ insets\.bottom \+ settingsLayoutTokens\.screenBottomGap/);
  assert.match(scaffold, /scrollEnabled=\{props\.scrollEnabled\}/);
  assert.match(surface, /resolveSurfaceMaterial\(variant, resolvedSurfaceStyle, glassEffect, Platform\.OS, contentTarget\?\.current != null\)/);
  assert.match(surface, /backgroundColor = colors\[material\.fillRole\]/);
  assert.match(surface, /material\.nativeBlur &&/);
});

test('popup uses the same overlay profile as the sheet; only bars sample the focused Android scene', () => {
  const surface = read('src/shared/ui/surface-background.tsx');
  const popup = read('src/shared/ui/popup-menu.tsx');
  const sheet = read('src/shared/ui/bottom-sheet.tsx');
  const material = read('src/shared/theme/surface-material.ts');
  assert.match(surface, /const contentTarget = variant === 'bar' && borderEdge \? target : null/);
  assert.match(material, /const profile = variant === 'popup' \|\| variant === 'sticky' \? 'sheet' : variant/);
  assert.match(material, /!chrome\.glass \? \(profile === 'sheet' \? 'canvas' : 'surface'\)/);
  assert.match(sheet, /backgroundColor: glass \? 'transparent' : colors\.canvas/);
  assert.match(material, /platform === 'android' && hasContentTarget && profile === 'bar'/);
  assert.match(popup, /<SurfaceBackground variant="popup" \/>/);
  assert.match(sheet, /<SurfaceBackground variant="sheet" \/>/);
  for (const shell of [popup, sheet]) {
    assert.match(shell, /resolveSurfaceChrome\(resolvedSurfaceStyle\)/);
    assert.match(shell, /backgroundColor: colors\[backdropRole\]/);
  }
  assert.match(surface, /blurTarget=\{Platform\.OS === 'android' \? contentTarget \?\? undefined : undefined\}/);
  assert.match(surface, /intensity=\{surfaceMaterialTokens\.blurIntensity\}/);
});

test('all shared toolbar icons inherit the same larger size', () => {
  const account = read('src/features/accounts/account-screen.tsx');
  const bar = read('src/shared/ui/top-bar.tsx');
  const tokens = read('src/shared/theme/tokens/components/button.ts');
  const nav = read('src/shared/theme/tokens/components/navigation.ts');
  const accountEntry = read('src/features/accounts/account-entry-navigation.ts');
  const manage = read('src/features/accounts/manage-accounts-screen.tsx');
  assert.match(account, /rightAction: \{ \.\.\.accountAddAction\(onAdd\), disabled: addDisabled \}/);
  assert.match(manage, /rightAction=\{\{ \.\.\.accountAddAction\(onAdd\), disabled: addDisabled \}\}/);
  assert.match(accountEntry, /icon: 'add', accessibilityLabel: 'Add Account'/);
  assert.match(bar, /function toolbarIcon\(icon: TopBarIcon\)/);
  assert.match(bar, /name="add" size=\{size\}/);
  assert.match(tokens, /toolbar: \{\s*visualSize: size\.dp36,\s*iconSize: size\.dp28/);
  assert.match(nav, /backIconSize: buttonTokens\.toolbar\.iconSize/);
  assert.doesNotMatch(account + bar + nav, /largeAddIcon/);
});

test('Back/Add and compact Close/Save share the optical size policy', () => {
  const bar = read('src/shared/ui/top-bar.tsx');
  const icons = read('src/shared/ui/material-symbol.tsx');
  const tokens = read('src/shared/theme/tokens/components/button.ts');
  assert.match(icons, /resolveToolbarOpticalViewBox\(props\.name, size\)/);
  assert.match(icons, /name: ToolbarOpticalSymbolName; weight\?: never; presentation: 'toolbar'/);
  assert.equal((bar.match(/presentation="toolbar" \/>/g) ?? []).length, 4);
  for (const name of ['add', 'close', 'save']) {
    assert.ok(bar.includes('name="' + name + '" size={size} color={color} presentation="toolbar"'));
  }
  assert.match(bar, /name=\{I18nManager\.isRTL \? 'chevron_right' : 'chevron_left'\} size=\{size\} color=\{color\} presentation="toolbar"/);
  assert.match(bar, /name="delete" size=\{size\} color=\{color\} \/>/);
  assert.match(tokens, /toolbar: \{\s*visualSize: size\.dp36,\s*iconSize: size\.dp28,\s*visibleIconSize: size\.dp18,\s*compactVisibleIconSize: size\.dp16/);
});

test('toolbar text selection uses a trailing official disclosure glyph and symmetric wider slots without another button', () => {
  const bar = read('src/shared/ui/top-bar.tsx');
  const button = read('src/shared/ui/button.tsx');
  const tokens = read('src/shared/theme/tokens/components/navigation.ts');
  assert.match(bar, /trailingIcon\?: 'arrow_drop_down'/);
  assert.match(bar, /const hasTrailingIcon = hasTextAction && rightAction\?\.trailingIcon === 'arrow_drop_down'/);
  assert.equal((bar.match(/hasTrailingIcon && styles.sideWithTrailingIcon/g) ?? []).length, 2);
  assert.match(bar, /sideWithTrailingIcon: \{ width: topBar.trailingIconActionSideWidth \}/);
  assert.match(bar, /label=\{rightAction.label\} iconPosition="end"\s*icon=\{hasTrailingIcon \? \(\{ color, size \}\) => <MaterialSymbol name="arrow_drop_down" size=\{size\} color=\{color\}/);
  assert.match(tokens, /trailingIconActionSideWidth: size.dp88 \+ size.dp16/);
  assert.match(button, /toolbar && props.icon && styles.toolbarLabelWithIcon/);
  assert.match(button, /toolbarLabelWithIcon: \{ flexShrink: 1 \}/);
  assert.equal((bar.match(/<Button\b/g) ?? []).length, 3);
});

