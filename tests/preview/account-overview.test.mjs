import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = file => readFileSync(file, 'utf8');

test('Account tab keeps shared scaffold/add action and renders the requested ordered overview', () => {
  const screen = read('src/features/accounts/account-screen.tsx');
  assert.match(screen, /<ScreenScaffold profile="tab" toolbar=\{\{ title: 'Account', rightAction: accountAddAction\(onAdd\) \}\}/);
  assert.match(screen, /<ScrollView[\s\S]*?>Assets<[\s\S]*?>Liabilities<[\s\S]*?>Net Worth \(Assets minus Liabilities\)<[\s\S]*?>Accounts<[\s\S]*?>Total balance<[\s\S]*?overview\?\.groups\.map[\s\S]*?group\.totals\.map[\s\S]*?group\.rows\.map/);
  assert.match(screen, /<SelectionRow key=\{row.id\} label=\{row.name\} subtitle=\{row.currency\}[\s\S]*?row.amount/);
  assert.match(screen, /summary\.netWorth \?\?/);
  assert.doesNotMatch(screen, /useState\(|useEffect\(|expo-sqlite|\/data\/|\/domain\//);
});

test('Account tab subscribes to shared read-only list and sample is an explicit blocked-dev opt-in', () => {
  const hook = read('src/features/accounts/use-account-tab.ts');
  assert.match(hook, /useAccountsRoot\(\)/);
  assert.match(hook, /snapshot\.status === 'ready' \? snapshot\.runtime\.list : null/);
  assert.match(hook, /useSyncExternalStore<CashListSnapshot \| null>/);
  assert.match(hook, /useState\(false\)/);
  assert.match(hook, /__DEV__ && snapshot\.status === 'blocked'/);
  assert.match(hook, /preview \? sampleAccountOverview\(\) : model && current\?\.read.status !== 'error' \? model.active : null/);
  assert.match(hook, /Sample accounts only\. These are not saved financial records\./);
  assert.doesNotMatch(hook, /\.create\(|\.manage\(|\.commit\(|expo-sqlite|\/data\//);
});
