import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
const read = (path) => readFileSync(path, 'utf8');
test('only saved Sub rows render the controlled swipe action; no direct deletion from gesture', () => {
  const screen = read('src/features/currency/sub-currency-screen.tsx');
  const main = read('src/features/currency/main-currency-screen.tsx');
  const detail = read('src/features/currency/currency-detail-screen.tsx');
  const hook = read('src/shared/ui/use-swipe-reveal.ts');
  const row = read('src/shared/ui/swipe-delete-row.tsx');
  const currencyRow = read('src/features/currency/currency-ui.tsx');
  assert.match(screen, /subCurrencies\.map\([\s\S]*?<SwipeDeleteRow key=\{code\}/);
  assert.doesNotMatch(main + detail, /SwipeDeleteRow/);
  assert.match(hook, /state\.onRevealEnd\(reveal\)/);
  assert.doesNotMatch(hook, /onDelete|commit\(|removeCurrency/);
  assert.match(row, /onPress=\{onDelete\}/);
  assert.match(row, /pointerEvents=\{actionAvailable \? 'auto' : 'none'\}/);
  assert.match(row, /colors\.destructive/);
  assert.match(currencyRow, /accessibilityActions=\{onDelete && !disabled/);
});
test('list and detail share validated removal and only detail navigates back after successful save', () => {
  const controller = read('src/features/currency/use-currency-settings.ts');
  const list = read('src/features/currency/use-sub-currency.ts');
  assert.match(list, /view\.requestRemove\(item\.code, true\)/);
  assert.match(controller, /requestRemove\(detailCode\)/);
  assert.match(controller, /savedSubCode\(selected, preferences\)/);
  assert.match(controller, /kind: 'confirm-remove', code: target, expected: preferences/);
  assert.match(controller, /type: 'remove', code: selected, confirmed: true/);
  assert.match(controller, /action\.type === 'remove' && mode === 'detail'/);
});

test('individual cards move with their surface and expose a labelled progressive action', () => {
  const screen = read('src/features/currency/sub-currency-screen.tsx');
  const row = read('src/shared/ui/swipe-delete-row.tsx');
  const hook = read('src/shared/ui/use-swipe-reveal.ts');
  assert.match(screen, /<SwipeDeleteRow[\s\S]*?<CurrencyCard><CurrencyRow[\s\S]*?<\/CurrencyCard>\s*<\/SwipeDeleteRow>/);
  assert.match(row, /<Animated\.View \{\.\.\.panHandlers\}[\s\S]*?\{children\}/);
  assert.match(row, />Delete<\/Text>/);
  assert.match(row, /opacity: actionOpacity, transform: \[\{ scale: actionScale \}\]/);
  assert.match(hook, /start\.current = currentOffset\.current/);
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
  assert.match(scaffold, /onTouchStart=\{onContentTouchStart\}/);
  assert.match(scaffold, /onScrollBeginDrag=\{onScrollBeginDrag\}/);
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
  assert.match(row, /actionAnchor: \{ position: 'absolute', top: 0, bottom: 0, end: 0, width: SWIPE_REVEAL\.actionWidth \}/);
  assert.match(row, /button: \{ flex: 1, alignItems: 'flex-end', justifyContent: 'center' \}/);
  assert.match(row, /actionContent: \{ width: swipeAction\.circleSize, alignItems: 'center'/);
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
  assert.match(hook, /SWIPE_ACTION_REVEAL_STOPS\.map\(stop => stop\.progress \* SWIPE_REVEAL\.actionWidth\)/);
  assert.match(hook, /SWIPE_ACTION_REVEAL_STOPS\.map\(stop => stop\.scale\)/);
  assert.match(hook, /SWIPE_ACTION_REVEAL_STOPS\.map\(stop => stop\.opacity\)/);
  assert.match(hook, /offset\.interpolate\(\{\s*inputRange: actionRevealInputRange, outputRange: actionRevealScaleRange, extrapolate: 'clamp'/);
  assert.match(hook, /offset\.interpolate\(\{\s*inputRange: actionRevealInputRange, outputRange: actionRevealOpacityRange, extrapolate: 'clamp'/);
  assert.doesNotMatch(hook, /outputRange: \[0\.55, 1\]/);
  assert.match(row, /opacity: actionOpacity, transform: \[\{ scale: actionScale \}\]/);
  assert.match(row, /width: revealWidth/);
});
