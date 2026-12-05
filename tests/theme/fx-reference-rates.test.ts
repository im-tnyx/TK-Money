import assert from 'node:assert/strict';
import test from 'node:test';
import { getReferenceRate, parseReferenceRate } from '../../src/data/market/fx-reference-rates';
import { formatCurrencyReferencePreview, formatCurrencyPreview } from '../../src/shared/currency/currency-formatter';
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

test('reference display retains up to six fraction digits without changing ordinary preview precision', () => {
  const d = DEFAULT_CURRENCY_DISPLAY;
  assert.equal(formatCurrencyPreview('USD', d), '$1.00');
  assert.equal(formatCurrencyReferencePreview('INR', d, sample.rate), '₹92.98049');
  assert.equal(formatCurrencyReferencePreview('INR', { ...d, position: 'end', decimalDigits: 0 }, sample.rate), '92.98049 ₹');
  assert.equal(formatCurrencyReferencePreview('INR', { ...d, position: 'none' }, 92), '92.00');
  assert.throws(() => formatCurrencyReferencePreview('INR', d, 0));
  assert.throws(() => formatCurrencyReferencePreview('INR', d, NaN));
});
