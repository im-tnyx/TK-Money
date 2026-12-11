import assert from 'node:assert/strict';
import test from 'node:test';
import { createMoney } from '../../src/domain/money/money';
import { projectCreditCardLimitUsage } from '../../src/domain/accounts/credit-card/limit-usage';

test('Calculated limit usage preserves exact currency minor units', () => {
  const limit = createMoney('INR',5000000);
  const result = projectCreditCardLimitUsage(limit,createMoney('INR',750000));
  assert.deepEqual(result,{availableLimit:createMoney('INR',4250000),utilizationBasisPoints:1500});
  assert.equal(Object.isFrozen(result),true);
  assert.equal(Object.isFrozen(result.availableLimit),true);
});
test('Utilization rounds half up to hundredths of one percent without floating-point money arithmetic', () => {
  const usage = (limit:number,debt:number) => projectCreditCardLimitUsage(createMoney('INR',limit),createMoney('INR',debt));
  assert.equal(usage(6,1).utilizationBasisPoints,1667);
  assert.equal(usage(3,1).utilizationBasisPoints,3333);
  assert.equal(usage(20000,1).utilizationBasisPoints,1);
  assert.equal(usage(20001,1).utilizationBasisPoints,0);
  assert.equal(usage(100,0).utilizationBasisPoints,0);
  assert.equal(usage(100,100).utilizationBasisPoints,10000);
  const max = Number.MAX_SAFE_INTEGER;
  assert.equal(usage(max,max-1).availableLimit.minorUnits,1);
  assert.equal(usage(max,max-1).utilizationBasisPoints,10000);
});
test('Calculated values reject mixed currencies, zero/negative limit, overlimit, negative debt and invalid units', () => {
  const money = createMoney('INR',100);
  for (const [limit,debt] of [[money,createMoney('USD',10)],[createMoney('INR',0),money],
    [createMoney('INR',-1),money],[money,createMoney('INR',101)],[money,createMoney('INR',-1)],
    [{currency:'INR',minorUnits:0.5},money],[money,{currency:'INR',minorUnits:Infinity}]]) {
    assert.throws(()=>projectCreditCardLimitUsage(limit as typeof money,debt as typeof money));
  }
});
