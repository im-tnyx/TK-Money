import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => readFileSync(path, 'utf8');

test('all primary tabs share one persistent chrome owner instead of navigator or feature-local headers', () => {
  const tabs = read('src/app/(tabs)/_layout.tsx');
  assert.match(tabs, /screenOptions=\{\{ headerShown: false \}\}/);
  assert.equal((tabs.match(/<BottomNavigation\b/g) ?? []).length, 1);
  assert.equal((tabs.match(/<TabToolbarProvider\b/g) ?? []).length, 1);
  assert.match(tabs, /<BackdropTargetProvider>\s*<TabToolbarProvider>\s*<BottomNavigation/);
  assert.doesNotMatch(tabs, /<TopBar\b|headerTransparent|header:\s*\(/);
  const transactions = read('src/app/(tabs)/transactions.tsx');
  const stats = read('src/app/(tabs)/stats.tsx');
  const account = read('src/features/accounts/account-screen.tsx');
  assert.match(transactions, /<ScreenScaffold profile="tab" toolbar=\{\{ title: 'Trans\.' \}\}/);
  assert.match(stats, /<ScreenScaffold profile="tab" toolbar=\{\{ title: 'Stats' \}\}/);
  assert.match(account, /<ScreenScaffold profile="tab" toolbar=\{\{ title: 'Account', rightAction: \{ \.\.\.accountAddAction\(onAdd\), disabled: addDisabled \} \}\}/);
  assert.doesNotMatch(transactions + stats + account, /<TopBar\b|<BlurTargetView\b|useFocusedBackdrop/);
  assert.match(read('src/features/settings/more-screen.tsx'), /<SettingsScaffold title="More">/);
  assert.match(read('src/features/settings/settings-scaffold.tsx'), /<ScreenScaffold profile="settings"/);
  assert.match(read('src/features/accounts/add-account-screen.tsx'), /<ScreenScaffold profile="editor"/);
});

test('static tabs keep a real full-width themed backdrop and one safe-area owner for each surface', () => {
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  assert.match(scaffold, /type TabProfile = \{ profile: 'tab'; scroll\?: \{ refresh\?: \{ refreshing: boolean; onRefresh: \(\) => void \} \} \}/);
  assert.match(scaffold, /props\.profile === 'tab' \? \(\s*<View style=\{\[styles\.tabContent, \{ paddingTop: topBar\.height \+ insets\.top,\s*paddingBottom: glass \? bottomNavigation\.height \+ insets\.bottom : 0 \}\]\}>/);
  assert.match(scaffold, /tabContent: \{ flex: 1, paddingHorizontal: layout\.screenHorizontalPadding \}/);
  assert.match(scaffold, /<ScrollBackdrop ref=\{backdropRef\} style=\{styles\.screen\}>[\s\S]*?<View pointerEvents="none" style=\{\[StyleSheet\.absoluteFill, \{ backgroundColor: colors\.canvas \}\]\} \/>/);
  assert.match(scaffold, /props\.profile === 'editor' \? content : \(\s*<SafeAreaView edges=\{\['left', 'right'\]\} style=\{styles\.screen\}>\{content\}<\/SafeAreaView>/);
  assert.match(scaffold, /<\/ScrollBackdrop>\s*\{!usesTabToolbar && <View style=\{styles\.topBar\}><TopBar \{\.\.\.toolbar\} \/><\/View>\}/);
  assert.equal((scaffold.match(/<TopBar\b/g) ?? []).length, 1);
  assert.match(read('src/shared/ui/top-bar.tsx'), /<SafeAreaView edges=\{\['top', 'left', 'right'\]\}>/);
  assert.match(read('src/shared/ui/backdrop-target.tsx'), /if \(nativeTarget\) setTarget\(backdropRef\)/);
});

test('tab bar keeps one material, full bottom inset and no competing item backgrounds or default shadows', () => {
  const nav = read('src/shared/ui/bottom-navigation.tsx');
  assert.match(nav, /height: bottomNavigation\.height \+ insets\.bottom/);
  assert.match(nav, /borderTopWidth: 0,[\s\S]*?elevation: 0,\s*shadowOpacity: 0,/);
  assert.match(nav, /backgroundColor: 'transparent',\s*\.\.\.\(resolvedSurfaceStyle === 'glass' && \{ position: 'absolute' as const \}\)/);
  assert.match(nav, /sceneStyle: \{ backgroundColor: colors\.canvas \}/);
  assert.match(nav, /tabBarActiveBackgroundColor: 'transparent',\s*tabBarInactiveBackgroundColor: 'transparent'/);
  assert.equal((nav.match(/<SurfaceBackground\b/g) ?? []).length, 1);
  assert.match(nav, /tabBarBackground: \(\) => <SurfaceBackground variant="bar" borderEdge="top" \/>/);
  assert.doesNotMatch(nav, /route\.name\s*===|backgroundColor:\s*route\.name/);
  const root = read('src/app/_layout.tsx');
  assert.match(root, /background: colors\.canvas,\s*card: colors\.surface/);
  assert.match(root, /SystemUI\.setBackgroundColorAsync\(colors\.canvas\)/);
});

test('Account scrolls inside the shared full-height backdrop with More geometry and shared Liquid materials', () => {
  const account = read('src/features/accounts/account-screen.tsx');
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  const settings = read('src/shared/theme/tokens/components/settings.ts');
  const geometry = read('src/shared/theme/tokens/foundation/geometry.ts');
  const card = read('src/shared/ui/card.tsx');
  const detail = read('src/features/accounts/account-detail-screen.tsx');
  const manage = read('src/features/accounts/manage-accounts-screen.tsx');
  const more = read('src/features/settings/more-screen.tsx');
  const top = read('src/shared/ui/top-bar.tsx');
  const bottom = read('src/shared/ui/bottom-navigation.tsx');
  assert.match(account, /<ScreenScaffold profile="tab" toolbar=\{\{ title: 'Account', rightAction: \{ \.\.\.accountAddAction\(onAdd\), disabled: addDisabled \} \}\}\s*scroll=\{\{/);
  assert.doesNotMatch(account, /<ScrollView|<SurfaceBackground|<BlurView|<TopBar|<BottomNavigation/);
  const branch = scaffold.split("props.profile === 'tab' && props.scroll ? (")[1].split(") : props.profile === 'tab' ? (")[0];
  assert.match(branch, /<ScrollView style=\{styles.screen\} contentInsetAdjustmentBehavior="never" automaticallyAdjustContentInsets=\{false\}/);
  assert.match(branch, /contentContainerStyle=\{\[styles.scrollTabContent, \{ paddingTop: topBar.height \+ insets.top \+ settingsLayoutTokens.screenTopGap,\s*paddingBottom: glass \? bottomNavigation.height \+ insets.bottom \+ settingsLayoutTokens.screenBottomGap : settingsLayoutTokens.screenBottomGap \}\]\}/);
  assert.match(scaffold, /scrollTabContent: \{ flexGrow: 1, paddingHorizontal: layout.screenHorizontalPadding \}/);
  assert.match(settings, /screenTopGap: spacing.lg/);
  assert.match(geometry, /lg: size.dp16/);
  assert.match(geometry, /screenHorizontalPadding: spacing.lg/);
  for (const screen of [account, detail, manage, more]) {
    assert.match(screen, /import \{ Card \} from/);
    assert.match(screen, /<Card\b/);
    assert.doesNotMatch(screen, /<SurfaceBackground|<BlurView/);
  }
  assert.match(card, /<SurfaceBackground \/>/);
  assert.match(top, /<SurfaceBackground variant="bar" borderEdge="bottom" \/>/);
  assert.match(bottom, /<SurfaceBackground variant="bar" borderEdge="top" \/>/);
});

test('persistent TopBar is outside animated scenes and standalone profiles retain their own toolbar', () => {
  const shell = read('src/shared/ui/tab-toolbar-provider.tsx');
  const scaffold = read('src/shared/ui/screen-scaffold.tsx');
  const root = read('src/app/_layout.tsx');
  const nav = read('src/shared/ui/bottom-navigation.tsx');
  assert.equal((shell.match(/<TopBar\b/g) ?? []).length, 1);
  assert.match(shell, /\{children\}\s*<PersistentTabTopBar store=\{store\} \/>/);
  assert.match(shell, /topBar: \{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 1 \}/);
  assert.doesNotMatch(shell, /key=|<Animated\.|animation=/);
  assert.match(shell, /useSyncExternalStore\(store.subscribe, store.getSnapshot, store.getSnapshot\)/);
  assert.match(shell, /useLayoutEffect\(\(\) => \{\s*latest.current = toolbar;\s*store\?\.publish\(owner, toolbar, isFocused\)/);
  assert.match(shell, /navigation.addListener\('focus', publish\)/);
  assert.match(shell, /navigation.addListener\('blur', release\)/);
  assert.match(shell, /unsubscribeFocus\(\); unsubscribeBlur\(\); release\(\)/);
  assert.match(shell, /store.invoke\(entry, onBack\)/);
  assert.match(shell, /store.invoke\(entry, \(\) => \{ if \(!rightAction.disabled\) rightAction.onPress\(\); \}\)/);
  assert.match(scaffold, /useTabToolbar\(toolbar, props.profile === 'tab' \|\| props.profile === 'settings'\)/);
  assert.match(scaffold, /\{!usesTabToolbar && <View style=\{styles.topBar\}><TopBar/);
  assert.doesNotMatch(root, /TabToolbarProvider/);
  assert.match(root, /<Stack.Screen name="account-detail"/);
  assert.match(root, /<Stack.Screen name="add-account"/);
  assert.match(nav, /animation: reduceMotion \? 'none' : 'fade'/);
});
