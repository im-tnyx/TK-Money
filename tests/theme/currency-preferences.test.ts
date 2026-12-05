import assert from 'node:assert/strict';
import test from 'node:test';
import { CURRENCY_CATALOG, formatSubCurrencySummary, isCurrencyCode, MAX_SUB_CURRENCIES } from '../../src/shared/currency/currency-catalog';
import { applyCurrencyAction, defaultCurrencyPreferences, DEFAULT_CURRENCY_DISPLAY, isCurrencyPreferences, NUMBER_FORMAT_OPTIONS, parseCurrencyPreferences, resolveNumberGrouping, savedSubCode, subCurrencyDisplay } from '../../src/shared/currency/currency-preference';
import { formatCurrencyPreview } from '../../src/shared/currency/currency-formatter';
import { createCurrencyController } from '../../src/shared/currency/currency-controller';

test('catalog, defaults, ordered optional sub currencies and limit', () => {
  assert.deepEqual(CURRENCY_CATALOG.map(({ code, minorDigits }) => [code, minorDigits]), [['INR', 2], ['USD', 2], ['EUR', 2], ['GBP', 2]]);
  assert.equal(MAX_SUB_CURRENCIES, 3);
  assert.equal(isCurrencyCode('JPY'), false);
  assert.equal(isCurrencyCode(['USD']), false);
  const start = defaultCurrencyPreferences();
  assert.equal(start.mainCode, 'INR');
  assert.deepEqual(start.subCodes, []);
  const usd = applyCurrencyAction(start, { type: 'add', code: 'USD' });
  assert.throws(() => applyCurrencyAction(usd, { type: 'add', code: 'USD' }));
  assert.throws(() => applyCurrencyAction(usd, { type: 'add', code: 'INR' }));
  const eur = applyCurrencyAction(usd, { type: 'add', code: 'EUR' });
  const all = applyCurrencyAction(eur, { type: 'add', code: 'GBP' });
  assert.deepEqual(all.subCodes, ['USD', 'EUR', 'GBP']);
  assert.equal(isCurrencyPreferences(all), true);
  assert.throws(() => applyCurrencyAction(all, { type: 'add', code: 'GBP' }));
});

test('confirmed Main collision removes only promoted sub, preserves settings, cancel is no-op', () => {
  let current = defaultCurrencyPreferences();
  current = applyCurrencyAction(current, { type: 'display', target: 'main', patch: { position: 'none', decimalDigits: 3, grouping: 'international' } });
  current = applyCurrencyAction(current, { type: 'add', code: 'USD' });
  current = applyCurrencyAction(current, { type: 'add', code: 'EUR' });
  current = applyCurrencyAction(current, { type: 'display', target: 'EUR', patch: { position: 'end' } });
  assert.equal(applyCurrencyAction(current, { type: 'main', code: 'USD' }), current);
  assert.equal(applyCurrencyAction(current, { type: 'main', code: 'INR' }), current);
  const next = applyCurrencyAction(current, { type: 'main', code: 'USD', confirmedCollision: true });
  assert.equal(next.mainCode, 'USD');
  assert.deepEqual(next.mainDisplay, { position: 'none', decimalDigits: 3, grouping: 'auto' });
  assert.deepEqual(next.subCodes, ['EUR']);
  assert.equal(next.subDisplay.USD, undefined);
  assert.equal(subCurrencyDisplay(next, 'EUR').position, 'end');
  assert.equal(applyCurrencyAction(next, { type: 'remove', code: 'EUR', confirmed: false }), next);
  assert.deepEqual(applyCurrencyAction(next, { type: 'remove', code: 'EUR', confirmed: true }).subDisplay, {});
});

test('display formatter supports all positions, grouping and precision without changing identity', () => {
  const d = DEFAULT_CURRENCY_DISPLAY;
  assert.equal(formatCurrencyPreview('INR', d), '₹1.00');
  assert.equal(formatCurrencyPreview('USD', d), '$1.00');
  assert.equal(formatCurrencyPreview('EUR', d), '€1.00');
  assert.equal(formatCurrencyPreview('GBP', d), '£1.00');
  assert.equal(formatCurrencyPreview('INR', { ...d, position: 'end' }), '1.00 ₹');
  assert.equal(formatCurrencyPreview('INR', { ...d, position: 'none' }), '1.00');
  assert.equal(formatCurrencyPreview('INR', { ...d, decimalDigits: 0 }), '₹1');
  assert.equal(formatCurrencyPreview('INR', { ...d, decimalDigits: 1 }), '₹1.0');
  assert.equal(formatCurrencyPreview('INR', { ...d, decimalDigits: 3 }), '₹1.000');
  assert.equal(formatCurrencyPreview('INR', d, 1234567.89), '₹12,34,567.89');
  assert.equal(formatCurrencyPreview('USD', d, 1234567.89), '$1,234,567.89');
  assert.equal(formatCurrencyPreview('EUR', { ...d, position: 'end' }, 1234.5), '1,234.50 €');
  assert.equal(formatCurrencyPreview('GBP', { ...d, position: 'none' }, 1234.5), '1,234.50');
  assert.equal(formatCurrencyPreview('USD', { ...d, grouping: 'indian' }, 1234567.89), '$12,34,567.89');
  assert.equal(formatCurrencyPreview('INR', { ...d, grouping: 'international' }, 1234567.89), '₹1,234,567.89');
  assert.equal(formatCurrencyPreview('INR', { ...d, grouping: 'none' }, 1234567.89), '₹1234567.89');
  assert.equal(formatCurrencyPreview('INR', { ...d, decimalDigits: 0 }, 1234.5), '₹1,235');
  assert.equal(formatCurrencyPreview('INR', { ...d, decimalDigits: 1 }, 1234.5), '₹1,234.5');
  assert.equal(formatCurrencyPreview('INR', { ...d, decimalDigits: 2 }, -1234.5), '-₹1,234.50');
  assert.equal(formatCurrencyPreview('INR', { ...d, decimalDigits: 3 }, 0), '₹0.000');
  assert.throws(() => formatCurrencyPreview('INR', d, Infinity));
});

test('corrupted or incompatible preference records recover without legacy alias; detail requires a saved scalar code', () => {
  const start = defaultCurrencyPreferences();
  assert.deepEqual(parseCurrencyPreferences(null), { preferences: start, recovered: false });
  for (const invalid of ['{', 'null', JSON.stringify({ ...start, version: 2 }),
    JSON.stringify({ ...start, subCodes: ['INR'] }), JSON.stringify({ ...start, subCodes: ['USD', 'USD'] }),
    JSON.stringify({ ...start, subDisplay: { USD: DEFAULT_CURRENCY_DISPLAY } }),
    JSON.stringify({ ...start, mainDisplay: { ...start.mainDisplay, decimalDigits: 4 } })]) {
    assert.deepEqual(parseCurrencyPreferences(invalid), { preferences: start, recovered: true });
  }
  const saved = applyCurrencyAction(start, { type: 'add', code: 'USD' });
  assert.deepEqual(parseCurrencyPreferences(JSON.stringify(saved)).preferences, saved);
  assert.equal(savedSubCode('USD', saved), 'USD');
  for (const bad of [undefined, 'INR', 'EUR', 'JPY', ['USD'], {}]) assert.equal(savedSubCode(bad, saved), null);
});

test('read errors block saves, retry restores data, corrupt read does not write', async () => {
  let attempts = 0, writes = 0;
  const saved = applyCurrencyAction(defaultCurrencyPreferences(), { type: 'add', code: 'EUR' });
  const controller = createCurrencyController({
    read: async () => { if (++attempts === 1) throw Error('read'); return JSON.stringify(saved); },
    write: async () => { writes++; },
  });
  await controller.hydrate();
  assert.equal(controller.getSnapshot().hasReadError, true);
  assert.equal(await controller.commit({ type: 'add', code: 'USD' }, controller.getSnapshot().preferences), false);
  assert.equal(writes, 0);
  await controller.hydrate();
  assert.deepEqual(controller.getSnapshot().preferences, saved);
  const corrupt = createCurrencyController({ read: async () => '{', write: async () => { writes++; } });
  await corrupt.hydrate();
  assert.equal(corrupt.getSnapshot().recovered, true);
  assert.equal(writes, 0);
});

test('write failure retains committed state; concurrent or stale writes cannot overwrite it', async () => {
  let release!: () => void;
  let fail = true;
  let raw = JSON.stringify(applyCurrencyAction(defaultCurrencyPreferences(), { type: 'add', code: 'USD' }));
  const controller = createCurrencyController({
    read: async () => raw,
    write: async (next) => {
      if (fail) throw Error('write');
      await new Promise<void>((resolve) => { release = resolve; });
      raw = JSON.stringify(next);
    },
  });
  await controller.hydrate();
  const previous = controller.getSnapshot().preferences;
  assert.equal(await controller.commit({ type: 'main', code: 'USD', confirmedCollision: true }, previous), false);
  assert.equal(controller.getSnapshot().preferences, previous);
  assert.equal(controller.getSnapshot().hasSaveError, true);
  fail = false;
  const pending = controller.commit({ type: 'add', code: 'EUR' }, previous);
  assert.equal(controller.getSnapshot().isSaving, true);
  assert.equal(await controller.commit({ type: 'main', code: 'GBP' }, previous), false);
  release();
  assert.equal(await pending, true);
  assert.deepEqual(controller.getSnapshot().preferences.subCodes, ['USD', 'EUR']);
  assert.equal(await controller.commit({ type: 'main', code: 'GBP' }, previous), false);
  const restarted = createCurrencyController({ read: async () => raw, write: async () => {} });
  await restarted.hydrate();
  assert.deepEqual(restarted.getSnapshot().preferences, controller.getSnapshot().preferences);
});

test('Number Format exposes three explicit choices and resolves the internal default', () => {
  assert.deepEqual(NUMBER_FORMAT_OPTIONS, [
    { value: 'indian', label: 'Lakhs' },
    { value: 'international', label: 'Millions' },
    { value: 'none', label: 'None' },
  ]);
  for (const { code } of CURRENCY_CATALOG) {
    assert.equal(resolveNumberGrouping(code, 'auto'), code === 'INR' ? 'indian' : 'international');
    for (const { value } of NUMBER_FORMAT_OPTIONS) assert.equal(resolveNumberGrouping(code, value), value);
  }
  const previous = applyCurrencyAction(defaultCurrencyPreferences(), { type: 'add', code: 'USD' });
  const restored = parseCurrencyPreferences(JSON.stringify(previous));
  assert.equal(restored.recovered, false);
  assert.equal(resolveNumberGrouping(restored.preferences.mainCode, restored.preferences.mainDisplay.grouping), 'indian');
  assert.equal(resolveNumberGrouping('USD', subCurrencyDisplay(restored.preferences, 'USD').grouping), 'international');
  const explicit = applyCurrencyAction(restored.preferences, { type: 'display', target: 'main', patch: { grouping: 'international' } });
  assert.equal(resolveNumberGrouping(explicit.mainCode, explicit.mainDisplay.grouping), 'international');
  const changed = applyCurrencyAction(explicit, { type: 'main', code: 'EUR' });
  assert.equal(resolveNumberGrouping(changed.mainCode, changed.mainDisplay.grouping), 'international');
  const back = applyCurrencyAction(changed, { type: 'main', code: 'INR' });
  assert.equal(resolveNumberGrouping(back.mainCode, back.mainDisplay.grouping), 'indian');
});

test('Sub Currency summary shows names and symbols in saved order instead of count', () => {
  assert.equal(formatSubCurrencySummary([]), 'None');
  assert.equal(formatSubCurrencySummary(['USD']), 'US$');
  assert.equal(formatSubCurrencySummary(['EUR', 'USD']), 'Euro €, US$');
  assert.equal(formatSubCurrencySummary(['USD', 'EUR', 'GBP']), 'US$, Euro €, Pound £');
  assert.equal(formatSubCurrencySummary(['INR']), 'Rupee ₹');
  let current = defaultCurrencyPreferences();
  current = applyCurrencyAction(current, { type: 'add', code: 'USD' });
  current = applyCurrencyAction(current, { type: 'add', code: 'EUR' });
  assert.equal(formatSubCurrencySummary(current.subCodes), 'US$, Euro €');
  current = applyCurrencyAction(current, { type: 'main', code: 'USD', confirmedCollision: true });
  assert.equal(formatSubCurrencySummary(current.subCodes), 'Euro €');
  current = applyCurrencyAction(current, { type: 'remove', code: 'EUR', confirmed: true });
  assert.equal(formatSubCurrencySummary(current.subCodes), 'None');
});

test('Number Format examples use a common whole-number reference for all supported currencies', () => {
  for (const { code } of CURRENCY_CATALOG) {
    const labels = NUMBER_FORMAT_OPTIONS.map(({ value, label }) =>
      label + ' (' + formatCurrencyPreview(code, { position: 'none', decimalDigits: 0, grouping: value }, 1_000_000) + ')');
    assert.deepEqual(labels, ['Lakhs (10,00,000)', 'Millions (1,000,000)', 'None (1000000)']);
    assert.deepEqual(NUMBER_FORMAT_OPTIONS.map(({ label }) => label), ['Lakhs', 'Millions', 'None']);
  }
});
