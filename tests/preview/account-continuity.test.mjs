import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(path, 'utf8');
const feature = path => read('src/features/accounts/' + path);

test('Manage retains verified structure while current-list and exact-zero action gates remain separate', () => {
  const hook = feature('use-integrated-manage-accounts.ts'), binding = feature('integrated-manage-accounts-binding.ts'), screen = feature('manage-accounts-screen.tsx');
  assert.match(hook, /const list: IntegratedManagementList \| null = display && !display.retained \? display.value.list : null/);
  assert.match(hook, /const displayedList = display\?\.value.list/);
  assert.match(hook, /showRows: display !== null/);
  assert.match(hook, /disabled: !list \|\| editor !== null \|\| isSubmitting/);
  assert.match(hook, /if \(list && !hasArchived\) setArchivedExpanded\(false\)/);
  assert.match(binding, /!issued.has\(displayed\) \|\| !currentList\(displayed.list\)/);
  assert.match(hook, /kind === 'archive' && displayed.target.target.row.balance.minorUnits !== 0/);
  assert.match(screen, /active.map\(\(row, index\) => <View key=\{row.id\}/);
  assert.match(screen, /<Text numberOfLines=\{1\} accessibilityLiveRegion="polite" accessibilityState=\{\{ busy: processing \}\}/);
  assert.doesNotMatch(hook, /message = 'Saving|scrollTo\(|setTimeout|setInterval/);
});

test('Detail and Overview consume display-only continuity without granting retained actions or another refresh', () => {
  const detail = feature('use-integrated-account-detail.ts'), overview = feature('integrated-account-overview-presentation.ts');
  assert.match(detail, /const reading = !!binding\?\.eligible\(shown\) && \(!current \|\| current.status === 'loading'\)/);
  assert.match(detail, /const model = display\?\.value.model/);
  assert.match(detail, /verified && projection \? binding\?\.modeTarget\(verified\)/);
  assert.match(detail, /binding\?\.clearDisplay\(\)/);
  assert.match(overview, /options.continuity\?\.select/);
  assert.match(overview, /const addDisabled = options.entryRoutesReady === false \|\| !status.entryAllowed \|\| overview === null/);
  assert.match(feature('account-screen.tsx'), /disabled=\{!entryRoutesReady \|\| addDisabled\}/);
  assert.doesNotMatch(detail + overview, /setTimeout|setInterval|scrollTo\(/);
});

test('existing BottomSheet host retains its complete closing body and disables closing controls without extra animation', () => {
  const manage = feature('manage-accounts-screen.tsx'), detail = feature('account-detail-screen.tsx'), shared = read('src/shared/ui/use-retained-sheet-body.ts');
  assert.match(manage, /useRetainedSheetBody\(visible, activeSheet, scope\)/);
  assert.match(manage, /<BottomSheet visible=\{visible\} contentMounted=\{sheet !== null\}/);
  assert.match(manage, /disabled=\{!visible \|\| !sheet.canConfirm\}/);
  assert.match(detail, /useRetainedSheetBody\(visible, props, props.sheetScope\)/);
  assert.match(detail, /<BottomSheet visible=\{visible\} contentMounted/);
  assert.match(detail, /pointerEvents=\{visible \? 'auto' : 'none'\}/);
  assert.match(detail, /canApply=\{visible && modeEditor.canApply\}/);
  assert.doesNotMatch(shared, /setTimeout|setInterval|Animated|react-native/);
});
