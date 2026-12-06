import assert from 'node:assert/strict';
import test from 'node:test';
import { getReferenceRate, parseReferenceRate } from '../../src/data/market/fx-reference-rates';
import { formatCurrencyReferencePreview, formatCurrencyReferenceRow, formatCurrencyPreview } from '../../src/shared/currency/currency-formatter';
import { DEFAULT_CURRENCY_DISPLAY } from '../../src/shared/currency/currency-preference';

const sample = { base: 'USD', quote: 'INR', rate: 92.98049, date: '2025-01-03' } as const;
const now = Date.UTC(2025, 0, 4);
test('reference quote validates pair, finite positive value and calendar publication date', () => {
  assert.deepEqual(parseReferenceRate('USD', 'INR', sample, now), sample);
  for (const bad of [null, [], {}, { ...sample, base: 'EUR' }, { ...sample, quote: 'GBP' },
    { ...sample, rate: 0 }, { ...sample, rate: -1 }, { ...sample, rate: Infinity },
    { ...sample, rate: '92' }, { ...sample, date: '2024-02-30' },
    { ...sample, date: '2025-01-05' }, { ...sample, date: '2025-1-3' }])
    assert.equal(parseReferenceRate('USD', 'INR', bad, now), null);
  assert.equal(parseReferenceRate('USD', 'USD', { ...sample, quote: 'USD' }, now), null);
});

test('reference lookup sends only pair codes; rejects HTTP failure, malformed response and cancellation', async () => {
  const controller = new AbortController();
  const rate = await getReferenceRate('USD', 'INR', controller.signal, async (url, init) => {
    assert.equal(url, 'https://api.frankfurter.dev/v2/rate/USD/INR');
    assert.equal(init.method, 'GET');
    assert.equal(init.body, undefined);
    assert.equal(init.credentials, 'omit');
    assert.deepEqual(init.headers, { Accept: 'application/json' });
    return { ok: true, json: async () => sample };
  });
  assert.deepEqual(rate, sample);
  await assert.rejects(getReferenceRate('USD', 'INR', controller.signal, async () => ({ ok: false, json: async () => sample })));
  await assert.rejects(getReferenceRate('USD', 'INR', controller.signal, async () => ({ ok: true, json: async () => ({ ...sample, quote: 'EUR' }) })));
  await assert.rejects(getReferenceRate('USD', 'INR', controller.signal, async () => { throw Error('offline'); }));
  await assert.rejects(getReferenceRate('USD', 'USD', controller.signal, async () => { assert.fail('same currency must not request'); }));
  await assert.rejects(getReferenceRate('USD', 'INR', controller.signal, async (_url, init) => {
    controller.abort();
    assert.equal(init.signal?.aborted, true);
    return { ok: true, json: async () => sample };
  }));
});

test('reference display retains up to eight fraction digits without changing ordinary preview precision', () => {
  const d = DEFAULT_CURRENCY_DISPLAY;
  assert.equal(formatCurrencyPreview('USD', d), '$1.00');
  assert.equal(formatCurrencyReferencePreview('INR', d, sample.rate), '₹92.98049');
  assert.equal(formatCurrencyReferencePreview('INR', { ...d, position: 'end', decimalDigits: 0 }, sample.rate), '92.98049 ₹');
  assert.equal(formatCurrencyReferencePreview('INR', { ...d, position: 'none' }, 92), '92.00');
  assert.throws(() => formatCurrencyReferencePreview('INR', d, 0));
  assert.throws(() => formatCurrencyReferencePreview('INR', d, NaN));
});

test('saved Sub list uses ISO codes, one unit and the current Main reference value', () => {
  const d = DEFAULT_CURRENCY_DISPLAY;
  assert.equal(formatCurrencyReferenceRow('USD', 'INR', d, 92.98049), 'USD 1.00 = INR 92.98049');
  assert.equal(formatCurrencyReferenceRow('EUR', 'INR', d, 100.6792293), 'EUR 1.00 = INR 100.6792293');
  assert.equal(formatCurrencyReferenceRow('INR', 'GBP', d, 0.0087), 'INR 1.00 = GBP 0.0087');
  assert.equal(formatCurrencyReferenceRow('USD', 'EUR', d, null, true), 'USD 1.00 → EUR …');
  assert.equal(formatCurrencyReferenceRow('USD', 'EUR', d, null), 'USD 1.00 → EUR —');
  assert.equal(formatCurrencyReferenceRow('USD', 'INR', { ...d, position: 'end', decimalDigits: 0 }, 92.98049), 'USD 1.00 = INR 92.98049');
});

test('reference precision preserves available digits, rounds only display above eight, and retains ordinary amount settings', () => {
  const d = DEFAULT_CURRENCY_DISPLAY;
  assert.equal(formatCurrencyReferencePreview('USD', d, 0.01075495), '$0.01075495');
  assert.equal(formatCurrencyReferencePreview('INR', d, 100.67922935), '₹100.67922935');
  assert.equal(formatCurrencyReferencePreview('INR', d, 100.679229356), '₹100.67922936');
  assert.equal(formatCurrencyReferencePreview('INR', d, 92.5), '₹92.50');
  assert.equal(formatCurrencyReferenceRow('INR', 'USD', d, 0.01075495), 'INR 1.00 = USD 0.01075495');
  for (const decimalDigits of [0, 1, 2, 3] as const) {
    assert.equal(formatCurrencyReferencePreview('INR', { ...d, decimalDigits }, 92.12345678), '₹92.12345678');
  }
  assert.equal(formatCurrencyPreview('USD', { ...d, decimalDigits: 3 }), '$1.000');
});
