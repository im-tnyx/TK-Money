import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
const read = (path) => readFileSync(path, 'utf8');
test('only saved Sub rows opt into direct full-swipe completion; shared UI never persists', () => {
  const screen = read('src/features/currency/sub-currency-screen.tsx');
  const main = read('src/features/currency/main-currency-screen.tsx');
  const detail = read('src/features/currency/currency-detail-screen.tsx');
  const hook = read('src/shared/ui/use-swipe-reveal.ts');
  const row = read('src/shared/ui/swipe-delete-row.tsx');
  const currencyRow = read('src/shared/ui/selection-row.tsx');
  assert.match(screen, /subCurrencies\.map\([\s\S]*?<SwipeDeleteRow key=\{code\}/);
  assert.doesNotMatch(main + detail, /SwipeDeleteRow/);
  assert.match(screen, /completeActionOnRelease actionPending=\{actionPending\}/);
  assert.doesNotMatch(read('src/features/accounts/account-groups-screen.tsx'), /completeActionOnRelease|actionPending/);
  assert.match(hook, /state\.onRevealEnd\(result\)/);
  assert.doesNotMatch(hook, /onDelete|commit\(|removeCurrency/);
  assert.match(row, /onPress=\{onDelete\}/);
  assert.match(row, /pointerEvents=\{actionAvailable \? 'auto' : 'none'\}/);
  assert.match(row, /colors\.destructive/);
  assert.match(currencyRow, /accessibilityActions=\{onDelete && !disabled/);
});
test('list removes directly after explicit action; detail retains confirmation and only detail navigates back', () => {
  const controller = read('src/features/currency/use-currency-settings.ts');
  const list = read('src/features/currency/use-sub-currency.ts');
  assert.match(list, /view\.requestRemove\(item\.code, true\)/);
  assert.match(controller, /requestRemove\(detailCode\)/);
  assert.match(controller, /savedSubCode\(selected, expected\)/);
  assert.match(controller, /state\.getSnapshot\(\)\.preferences !== expected/);
  assert.match(controller, /if \(mode === 'sub'\) \{\s*setRemovingCode\(target\);[\s\S]*?save\(\{ type: 'remove', code: target, confirmed: true \}, expected\)[\s\S]*?return true;\s*\}\s*setActiveSheet\(\{ kind: 'confirm-remove'/);
  assert.match(controller, /kind: 'confirm-remove', code: target, expected/);
  assert.match(controller, /type: 'remove', code: selected, confirmed: true/);
  assert.match(controller, /action\.type === 'remove' && mode === 'detail'/);
});

test('individual cards move with their surface and expose a labelled progressive action', () => {
  const screen = read('src/features/currency/sub-currency-screen.tsx');
  const row = read('src/shared/ui/swipe-delete-row.tsx');
  const hook = read('src/shared/ui/use-swipe-reveal.ts');
  assert.match(screen, /<SwipeDeleteRow[\s\S]*?<Card><SelectionRow[\s\S]*?<\/Card>\s*<\/SwipeDeleteRow>/);
  assert.match(row, /<Animated\.View \{\.\.\.panHandlers\}[\s\S]*?\{children\}/);
  assert.match(row, />Delete<\/Text>/);
  assert.match(row, /opacity: actionOpacity, transform: \[\{ scale: actionScale \}\]/);
  assert.match(hook, /start\.current = swipeRevealOffset\(currentOffset\.current, capturedDx\.current, state\.rtl, measuredWidth\.current\)/);
  assert.match(hook, /actionScale = useMemo/);
  assert.match(hook, /actionOpacity = useMemo/);
});

test('list controller owns outside touch, scroll dismissal and existing setting-controlled haptic', () => {
  const screen = read('src/features/currency/sub-currency-screen.tsx');
  const row = read('src/shared/ui/swipe-delete-row.tsx');
  const scaffold = read('src/features/settings/settings-scaffold.tsx');
  const list = read('src/features/currency/use-sub-currency.ts');
  assert.match(row, /onTouchStart=\{onRowTouchStart\}/);
  assert.match(screen, /onContentTouchStart=\{onOutsideTouch\} onScrollBeginDrag=\{onScrollBeginDrag\}/);
  assert.match(scaffold, /onContentTouchStart=\{onContentTouchStart\}/);
  assert.match(scaffold, /onScrollBeginDrag=\{onScrollBeginDrag\}/);
  const sharedScaffold = read('src/shared/ui/screen-scaffold.tsx');
  assert.match(sharedScaffold, /onTouchStart=\{props\.onContentTouchStart\}/);
  assert.match(sharedScaffold, /onScrollBeginDrag=\{props\.onScrollBeginDrag\}/);
  assert.match(list, /useHapticFeedback\(\)/);
  assert.match(list, /createSwipeRevealCoordinator<CurrencyCode>\(setOpenCode, tap\)/);
  assert.match(list, /touchBoundary\.markInside\(event\.nativeEvent\)/);
  assert.match(list, /touchBoundary\.isOutside\(event\.nativeEvent\)/);
  assert.match(list, /onScrollBeginDrag: \(\) => swipe\.close\(\)/);
  assert.doesNotMatch(list + row, /stopPropagation|expo-haptics|Vibration\.vibrate/);
});

test('Delete is fixed to the trailing edge beneath the card and genuinely clipped by the exposed width', () => {
  const row = read('src/shared/ui/swipe-delete-row.tsx');
  const hook = read('src/shared/ui/use-swipe-reveal.ts');
  assert.match(row, /style=\{\[styles\.revealMask, \{ width: revealWidth \}\]\}/);
  assert.match(row, /revealMask: \{ position: 'absolute', top: 0, bottom: 0, end: 0, overflow: 'hidden' \}/);
  assert.match(row, /actionAnchor: \{ position: 'absolute', top: 0, bottom: 0, end: 0 \}/);
  assert.match(row, /style=\{\[styles\.actionAnchor, \{ width: actionAnchorWidth \}\]\}/);
  assert.match(row, /button: \{ flex: 1, alignItems: 'flex-end', justifyContent: 'center' \}/);
  assert.match(row, /actionContent: \{ alignItems: 'center'/);
  assert.match(row, /width: actionPillWidth, opacity: actionOpacity/);
  assert.match(row, /pill: \{ width: '100%', height: swipeAction\.circleSize, borderRadius: swipeAction\.circleSize \/ 2/);
  assert.ok(row.indexOf('style={[styles.revealMask') < row.indexOf('<Animated.View {...panHandlers}'));
  assert.match(hook, /const revealWidth = offset;/);
  assert.match(hook, /Animated\.multiply\(offset, direction\)/);
  assert.match(hook, /Animated\.timing\(offset, \{ toValue, duration: SWIPE_REVEAL\.durationMs, useNativeDriver: false \}\)/);
  assert.doesNotMatch(hook + row, /revealMaskTranslation|actionAnchorTranslation|actionTranslation|translateY/);
  assert.match(row, /opacity: actionOpacity, transform: \[\{ scale: actionScale \}\]/);
});

test('progressive Delete appearance is driven by the shared reveal stops and the same reversible swipe value', () => {
  const hook = read('src/shared/ui/use-swipe-reveal.ts');
  const row = read('src/shared/ui/swipe-delete-row.tsx');
  assert.match(hook, /SWIPE_ACTION_REVEAL_STOPS\.map\(stop => stop\.progress \* geometry\.roundWidth\)/);
  assert.match(hook, /SWIPE_ACTION_REVEAL_STOPS\.map\(stop => stop\.scale\)/);
  assert.match(hook, /SWIPE_ACTION_REVEAL_STOPS\.map\(stop => stop\.opacity\)/);
  assert.match(hook, /offset\.interpolate\(\{\s*inputRange: actionRevealInputRange, outputRange: actionRevealScaleRange, extrapolate: 'clamp'/);
  assert.match(hook, /offset\.interpolate\(\{\s*inputRange: actionRevealInputRange, outputRange: actionRevealOpacityRange, extrapolate: 'clamp'/);
  assert.doesNotMatch(hook, /outputRange: \[0\.55, 1\]/);
  assert.match(row, /opacity: actionOpacity, transform: \[\{ scale: actionScale \}\]/);
  assert.match(row, /width: revealWidth/);
});

test('long swipe stretches across measured card width and settles to round or completes guarded action', () => {
  const row = read('src/shared/ui/swipe-delete-row.tsx');
  const hook = read('src/shared/ui/use-swipe-reveal.ts');
  const policy = read('src/shared/ui/swipe-reveal.ts');
  const screen = read('src/features/currency/sub-currency-screen.tsx');
  const list = read('src/features/currency/use-sub-currency.ts');
  assert.match(row, /onLayout=\{onLayout\}/);
  assert.match(screen, /onActionThreshold=\{onActionThreshold\}/);
  assert.match(hook, /event\.nativeEvent\.layout\.width/);
  assert.match(hook, /swipeRevealOffset\(start\.current, dx, state\.rtl, measuredWidth\.current\)/);
  assert.match(hook, /const toValue = reveal \? swipeRoundWidth\(measuredWidth\.current\) : 0/);
  assert.match(policy, /actionThresholdFraction: 0\.6/);
  assert.match(policy, /directActionThresholdFraction: 0\.7/);
  assert.match(policy, /offset > rowWidth \* thresholdFraction/);
  assert.match(hook, /completeActionOnRelease \? SWIPE_REVEAL\.directActionThresholdFraction : SWIPE_REVEAL\.actionThresholdFraction/);
  assert.match(hook, /if \(isSwipeActionArmed\(currentOffset\.current, measuredWidth\.current, state\.thresholdFraction\)\) state\.onActionThreshold\(\)/);
  assert.match(hook, /resolveSwipeRelease\(distance, measuredWidth\.current, state\.thresholdFraction\)/);
  assert.match(hook, /settle\(accepted && result === 'revealed'\)/);
  assert.match(hook, /outputRange: geometry\.pillRange/);
  assert.match(list, /onActionThreshold: \(\) => \{ if \(!swipeDisabled\) swipe\.arm\(item\.code\); \}/);
  assert.match(list, /const accepted = swipe\.finish\(item\.code, release\)/);
  assert.match(list, /if \(!accepted\) return false/);
  assert.match(list, /gestureOrigin\.current = \{ code: item\.code, expected: preferences \}/);
  assert.match(list, /if \(release === 'action'\) return origin\?\.code === item\.code && view\.requestRemove\(item\.code, false, origin\.expected\)/);
  assert.match(hook, /if \(result === 'action' && state\.completeActionOnRelease\) \{\s*state\.onActionThreshold\(\);\s*completeAction\(\);\s*return;/);
  assert.match(hook, /const toValue = measuredWidth\.current/);
  assert.match(hook, /else if \(!state\.onRevealEnd\('action'\)\)/);
  assert.match(hook, /if \(!finished \|\| state\.disabled \|\| measuredWidth\.current === 0\)/);
  assert.match(hook, /if \(actionPending && rowWidth > 0\)[\s\S]*?offset\.setValue\(rowWidth\)/);
  assert.match(list, /actionPending: view\.removingCode === item\.code/);
  assert.match(screen, /\{removeError && <CurrencyMessage message=\{removeError\} \/>\}/);
  assert.doesNotMatch(hook + row + list, /confirmed: true|removeCurrency\(|expo-haptics|Vibration\.vibrate/);
});

test('saved Sub reference amounts use regular financial typography without changing other row weights', () => {
  const row = read('src/shared/ui/selection-row.tsx');
  const screen = read('src/features/currency/sub-currency-screen.tsx');
  assert.match(row, /financialLabel \? typographyTokens\.body : undefined, financialLabel \? financialFontStyle\('400'\) : fontStyle\('600'\)/);
  assert.match(row, /subtitle && <Text style=\{\[styles\.value, fontStyle\('400'\)/);
  assert.match(screen, /financialLabel compact onPress=\{onPress\}/);
  assert.match(read('src/features/currency/currency-ui.tsx'), /financialFontStyle\('700'\)/);
});
