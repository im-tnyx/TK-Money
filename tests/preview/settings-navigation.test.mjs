import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { getRoutes } = require('../../node_modules/expo-router/build/getRoutes');

function routeKeys(directory, root = directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const current = path.join(directory, entry.name);
    if (entry.isDirectory()) return routeKeys(current, root);
    return /\.[jt]sx?$/.test(entry.name) ? [`./${path.relative(root, current)}`] : [];
  });
}

test('Expo Router keeps App and Currency settings inside the More tab Stack', () => {
  const keys = routeKeys(path.join(process.cwd(), 'src/app'));
  const context = () => ({ default: () => null });
  context.keys = () => keys;
  context.resolve = (key) => key;
  context.id = 'settings-route-test';
  const root = getRoutes(context, { skipGenerated: true });
  const tabs = root.children.find((route) => route.route === '(tabs)');
  assert.equal(tabs.type, 'layout');
  assert.deepEqual(tabs.children.map((route) => route.route).sort(), ['account', 'more', 'stats', 'transactions']);
  const more = tabs.children.find((route) => route.route === 'more');
  assert.equal(more.type, 'layout');
  assert.deepEqual(more.children.map((route) => route.route).sort(), ['currency-detail', 'currency-main', 'currency-sub', 'index', 'settings']);
});

test('More shows Currency and Settings headings in order, with App settings below Settings', () => {
  const source = readFileSync(path.join(process.cwd(), 'src/features/settings/more-screen.tsx'), 'utf8');
  const currencyHeading = source.indexOf('<CurrencyHeading>Currency</CurrencyHeading>');
  const main = source.indexOf('label="Main Currency"');
  const sub = source.indexOf('label="Sub Currency"');
  const settings = source.indexOf('accessibilityLabel="App settings"');
  const settingsHeading = source.indexOf('<CurrencyHeading>Settings</CurrencyHeading>');
  assert.ok(currencyHeading >= 0 && currencyHeading < main && main < sub && sub < settingsHeading && settingsHeading < settings);
});

test('Sub Currency renders its list heading and card only when saved Sub Currencies exist', () => {
  const source = readFileSync(path.join(process.cwd(), 'src/features/currency/sub-currency-screen.tsx'), 'utf8');
  assert.match(source, /\{subCurrencies\.length > 0 && <>\s*<CurrencyHeading>Sub Currencies<\/CurrencyHeading>\s*<CurrencyCard>\{subCurrencies\.map\([\s\S]*?<\/CurrencyCard>\s*<\/>\}/);
  assert.doesNotMatch(source, /label="None"|Use Add to select an optional Sub Currency/);
  assert.match(source, /<CurrencyHeading>Main Currency<\/CurrencyHeading>/);
  assert.match(source, /accessibilityLabel: 'Add Sub Currency'/);
});
