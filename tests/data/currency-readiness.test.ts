import assert from 'node:assert/strict';
import test from 'node:test';
import { createCurrencyReadinessLane } from '../../src/shared/currency/currency-readiness';
import { defaultCurrencyPreferences } from '../../src/shared/currency/currency-preference';

test('D04.10a absent preference uses the catalog default and a saved Main Currency wins', async () => {
  let raw: string | null = null;
  const lane = createCurrencyReadinessLane({ read: async () => raw, write: async value => { raw = value; } });
  assert.equal(await lane.withVerifiedInitialMainCurrency(async currency => currency), defaultCurrencyPreferences().mainCode);
  await lane.store.write({ ...defaultCurrencyPreferences(), mainCode: 'USD' });
  assert.equal(await lane.withVerifiedInitialMainCurrency(async currency => currency), 'USD');
});

test('D04.10a malformed or unreadable preference cannot permanently select fallback currency', async () => {
  let raw: string | null = '{invalid';
  const lane = createCurrencyReadinessLane({ read: async () => raw, write: async value => { raw = value; } });
  await assert.rejects(lane.withVerifiedInitialMainCurrency(async () => 'unexpected'), /explicit recovery/);
  const failed = createCurrencyReadinessLane({ read: async () => { throw Error('read failed'); }, write: async () => {} });
  await assert.rejects(failed.withVerifiedInitialMainCurrency(async () => 'unexpected'), /read failed/);
});

test('D04.10a currency preference writes serialize around the frozen bootstrap snapshot', async () => {
  let raw: string | null = JSON.stringify({ ...defaultCurrencyPreferences(), mainCode: 'EUR' });
  const lane = createCurrencyReadinessLane({ read: async () => raw, write: async value => { raw = value; } });
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const boot = lane.withVerifiedInitialMainCurrency(async currency => { await gate; return currency; });
  const write = lane.store.write({ ...defaultCurrencyPreferences(), mainCode: 'GBP' });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(JSON.parse(raw!).mainCode, 'EUR');
  release();
  assert.equal(await boot, 'EUR');
  await write;
  assert.equal(await lane.withVerifiedInitialMainCurrency(async currency => currency), 'GBP');
});
