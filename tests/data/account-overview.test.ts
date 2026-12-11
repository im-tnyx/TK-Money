import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildAccountOverview, formatAccountAmount, formatExactAccountAmount } from '../../src/features/accounts/account-overview';
import { buildSampleAccountOverview, sampleAccountOverview } from '../../src/features/accounts/account-overview-preview';
import { createMoney } from '../../src/domain/money/money';
import { applyCurrencyAction, defaultCurrencyPreferences, type DecimalDigits } from '../../src/shared/currency/currency-preference';
import type { AccountBalanceRow } from '../../src/features/accounts/account-overview';
const format = (value: ReturnType<typeof createMoney>) => formatExactAccountAmount(value, { grouping: 'indian', position: 'none', symbol: '' });
const row = (id: string, amount: number, currency: 'INR' | 'USD' = 'INR', status: 'active' | 'archived' = 'active'): AccountBalanceRow => ({ account: { id, name: id, type: 'cash', currency, status }, balance: createMoney(currency, amount) });

test('synthetic six groups show gross assets, positive liabilities, net and signed group totals', () => {
  const view = buildAccountOverview(sampleAccountOverview(), 'INR', format);
  assert.deepEqual(view.summaries, [{ currency: 'INR', assets: 'INR 1,25,000.00', liabilities: 'INR 28,000.00', netWorth: 'INR 97,000.00', total: 'INR 97,000.00', totalTone: 'positive' }]);
  assert.equal(view.groups.length, 6);
  assert.deepEqual(view.groups[0].totals, [{ currency: 'INR', amount: 'INR 12,500.00', tone: 'positive' }]);
  assert.equal(view.groups[0].rows.length, 2);
  assert.equal(view.groups.find(group => group.id === 'credit-card')?.totals[0].amount, 'INR -8,000.00');
});
test('active Cash rows aggregate separately per currency and omit archived accounts', () => {
  const view = buildAccountOverview([row('one', 1234), row('two', 200), row('usd', 100, 'USD'), row('old', 50000, 'INR', 'archived')], 'INR', format);
  assert.deepEqual(view.summaries.map(x => [x.currency, x.assets, x.liabilities, x.netWorth, x.total]), [['INR','INR 14.34','INR 0.00','INR 14.34','INR 14.34'], ['USD','USD 1.00','USD 0.00','USD 1.00','USD 1.00']]);
  assert.deepEqual(view.groups[0].rows.map(x => x.id), ['one','two','usd']);
});
test('unexpected asset or liability sign never invents debt classification', () => {
  const view = buildAccountOverview([row('negative', -200), row('positive', 500), row('usd', 100, 'USD')], 'INR', format);
  assert.deepEqual(view.summaries[0], { currency: 'INR', assets: null, liabilities: null, netWorth: null, total: 'INR 3.00', totalTone: 'positive' });
  assert.equal(view.summaries[1].netWorth, 'USD 1.00');
  const card = sampleAccountOverview().find(x => x.account.type === 'credit-card')!;
  assert.equal(buildAccountOverview([{ ...card, balance: createMoney('INR', 100) }], 'INR', format).summaries[0].assets, null);
});
test('known empty data is zero only within its supplied scope', () => {
  const view = buildAccountOverview([], 'USD', format);
  assert.equal(view.summaries[0].netWorth, 'USD 0.00'); assert.deepEqual(view.groups, []);
});
test('invalid duplicate, currency mismatch, and gross overflow reject', () => {
  assert.throws(() => buildAccountOverview([row('a', 1), row('a', 1)], 'INR', format));
  assert.throws(() => buildAccountOverview([{ ...row('a', 1), balance: createMoney('USD', 1) }], 'INR', format));
  assert.throws(() => buildAccountOverview([row('a', Number.MAX_SAFE_INTEGER), row('b', 1)], 'INR', format));
  const debt = sampleAccountOverview().find(x => x.account.type === 'loan')!;
  assert.throws(() => buildAccountOverview([row('a', Number.MAX_SAFE_INTEGER), row('b', 1), debt], 'INR', format));
});
test('exact formatter preserves maximum safe minor units and selected grouping/position', () => {
  const value = createMoney('INR', Number.MAX_SAFE_INTEGER);
  assert.equal(formatExactAccountAmount(value, { grouping: 'none', position: 'front', symbol: 'Rs' }), 'Rs90071992547409.91');
  assert.equal(formatExactAccountAmount(createMoney('USD', -123456789), { grouping: 'international', position: 'end', symbol: '$' }), '-1,234,567.89 $');
  assert.equal(format(createMoney('INR', 123456789)), 'INR 12,34,567.89');
});

test('visible currency symbols never repeat their ISO code; hidden symbols retain identity', () => {
  for (const [currency, symbol] of [['INR', '₹'], ['USD', '$'], ['EUR', '€'], ['GBP', '£']] as const) {
    const grouping = 'international' as const;
    assert.equal(formatExactAccountAmount(createMoney(currency, 0), { grouping, position: 'front', symbol }), symbol + '0.00');
    assert.equal(formatExactAccountAmount(createMoney(currency, -1234), { grouping, position: 'front', symbol }), '-' + symbol + '12.34');
    assert.equal(formatExactAccountAmount(createMoney(currency, 1234), { grouping, position: 'end', symbol }), '12.34 ' + symbol);
    assert.equal(formatExactAccountAmount(createMoney(currency, 1234), { grouping, position: 'none', symbol }), currency + ' 12.34');
  }
});

test('configured decimal points apply only to displayed values and preserve exact minor units', () => {
  const value = createMoney('INR', 12345678);
  const expected = [[0, '₹1,23,457'], [1, '₹1,23,456.8'], [2, '₹1,23,456.78'], [3, '₹1,23,456.780'], ['currency', '₹1,23,456.78']] as const;
  for (const [decimalDigits, text] of expected) {
    const preferences = applyCurrencyAction(defaultCurrencyPreferences(), { type: 'display', target: 'main', patch: { decimalDigits } });
    assert.equal(formatAccountAmount(value, preferences), text);
    assert.equal(value.minorUnits, 12345678);
  }
  const view = buildAccountOverview([row('a', 49), row('b', 49)], 'INR',
    money => formatAccountAmount(money, applyCurrencyAction(defaultCurrencyPreferences(), { type: 'display', target: 'main', patch: { decimalDigits: 0 } })));
  assert.equal(view.summaries[0].assets, '₹1');
  assert.deepEqual(view.groups[0].rows.map(item => item.amount), ['₹0', '₹0']);
  assert.deepEqual(view.groups[0].rows.map(item => item.tone), ['positive', 'positive']);
});

test('main and sub amounts follow their own saved grouping, decimals and symbol position', () => {
  let preferences = defaultCurrencyPreferences();
  preferences = applyCurrencyAction(preferences, { type: 'add', code: 'USD' });
  preferences = applyCurrencyAction(preferences, { type: 'add', code: 'EUR' });
  preferences = applyCurrencyAction(preferences, { type: 'display', target: 'main', patch: { grouping: 'international', position: 'end', decimalDigits: 1 } });
  preferences = applyCurrencyAction(preferences, { type: 'display', target: 'USD', patch: { grouping: 'none', position: 'none', decimalDigits: 3 } });
  preferences = applyCurrencyAction(preferences, { type: 'display', target: 'EUR', patch: { grouping: 'indian', position: 'front', decimalDigits: 0 } });
  assert.equal(formatAccountAmount(createMoney('INR', 12345678), preferences), '123,456.8 ₹');
  assert.equal(formatAccountAmount(createMoney('USD', 12345678), preferences), 'USD 123456.780');
  assert.equal(formatAccountAmount(createMoney('EUR', 12345678), preferences), '€1,23,457');
  assert.equal(formatAccountAmount(createMoney('GBP', 12345678), preferences), '£123,456.78');
});

test('display rounding is exact at ties, carry boundaries and maximum safe minor units', () => {
  const formatWith = (minorUnits: number, decimalDigits: DecimalDigits) => formatAccountAmount(createMoney('INR', minorUnits),
    applyCurrencyAction(defaultCurrencyPreferences(), { type: 'display', target: 'main', patch: { grouping: 'none', decimalDigits } }));
  assert.equal(formatWith(125, 1), '₹1.3');
  assert.equal(formatWith(-125, 1), '-₹1.3');
  assert.equal(formatWith(995, 1), '₹10.0');
  assert.equal(formatWith(-1, 0), '-₹0');
  assert.equal(formatWith(Number.MAX_SAFE_INTEGER, 0), '₹90071992547410');
  assert.equal(formatWith(Number.MAX_SAFE_INTEGER, 3), '₹90071992547409.910');
  assert.equal(formatWith(-Number.MAX_SAFE_INTEGER, 2), '-₹90071992547409.91');
});

test('list tones come from numeric signed money, not formatted text', () => {
  const view = buildAccountOverview([row('positive', 100), row('negative', -200), row('zero', 0)], 'INR', () => 'same');
  assert.deepEqual(view.groups[0].rows.map(item => item.tone), ['positive', 'negative', 'zero']);
  assert.equal(view.groups[0].totals[0].tone, 'negative');
  assert.equal(view.summaries[0].totalTone, 'negative');
  assert.equal(buildAccountOverview([], 'USD', format).summaries[0].totalTone, 'zero');
});

test('credit card split is explicit sample presentation only; ordinary projection does not invent it', () => {
  const plain = buildAccountOverview(sampleAccountOverview(), 'INR', format);
  const sample = buildSampleAccountOverview('INR', format);
  assert.deepEqual(sample.summaries, plain.summaries);
  const liveGroup = plain.groups.find(group => group.id === 'credit-card')!;
  const sampleGroup = sample.groups.find(group => group.id === 'credit-card')!;
  assert.equal(liveGroup.totals[0].creditColumns, undefined);
  assert.equal(liveGroup.rows[0].creditColumns, undefined);
  const expected = { payable: { amount: 'INR 8,000.00', tone: 'negative' }, outstanding: { amount: 'INR 0.00', tone: 'zero' } };
  assert.deepEqual(sampleGroup.totals[0].creditColumns, expected);
  assert.deepEqual(sampleGroup.rows[0].creditColumns, expected);
  assert.equal(sampleGroup.rows[0].amount, liveGroup.rows[0].amount);
  assert.deepEqual(sample.groups.filter(group => group.id !== 'credit-card'), plain.groups.filter(group => group.id !== 'credit-card'));
});

test('negative Bank position contributes liabilities without changing Bank group or net total', () => {
  const negative = { ...row('bank-negative', -50000), account: { ...row('bank-negative', -50000).account, type: 'bank' as const } };
  const positive = { ...row('bank-positive', 20000), account: { ...row('bank-positive', 20000).account, type: 'bank' as const } };
  const only = buildAccountOverview([negative], 'INR', format);
  assert.deepEqual(only.summaries[0], { currency: 'INR', assets: 'INR 0.00', liabilities: 'INR 500.00',
    netWorth: 'INR -500.00', total: 'INR -500.00', totalTone: 'negative' });
  const mixed = buildAccountOverview([negative, positive, row('cash', 10000)], 'INR', format);
  assert.deepEqual(mixed.summaries[0], { currency: 'INR', assets: 'INR 300.00', liabilities: 'INR 500.00',
    netWorth: 'INR -200.00', total: 'INR -200.00', totalTone: 'negative' });
  assert.equal(mixed.groups.find(group => group.id === 'bank')?.totals[0].amount, 'INR -300.00');
});

test('Verified saved Card columns show positive outstanding, unknown payable and no double-counting across currencies',()=>{
  const card=(id:string,amount:number,currency:'INR'|'USD'='INR'):AccountBalanceRow=>({
    account:{id,name:id,type:'credit-card',currency,status:'active'},balance:createMoney(currency,-amount),
    cardDebt:{outstanding:createMoney(currency,amount),balancePayable:null},
  });
  const view=buildAccountOverview([row('cash',10000),card('a',2500),card('b',0),card('usd',300,'USD')],'INR',format);
  const group=view.groups.find(g=>g.id==='credit-card');assert.ok(group);
  assert.deepEqual(group.totals.map(total=>total.creditColumns),[
    {payable:null,outstanding:{amount:'INR 25.00',tone:'negative'}},
    {payable:null,outstanding:{amount:'USD 3.00',tone:'negative'}},
  ]);
  assert.equal(group.rows.find(item=>item.id==='b')?.creditColumns?.outstanding.tone,'zero');
  assert.equal(view.summaries[0].liabilities,'INR 25.00');assert.equal(view.summaries[0].netWorth,'INR 75.00');
  const valid=card('a',2500), plain=card('b',0);
  assert.throws(()=>buildAccountOverview([valid,{...plain,cardDebt:undefined}],'INR',format));
  assert.throws(()=>buildAccountOverview([{...valid,cardDebt:{outstanding:createMoney('INR',1),balancePayable:null}}],'INR',format));
  assert.throws(()=>buildAccountOverview([{...row('cash',100),cardDebt:valid.cardDebt}],'INR',format));
});
