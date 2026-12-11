import assert from 'node:assert/strict';
import test from 'node:test';
import { CREDIT_CARD_OUTSTANDING_PAYLOAD_VERSION, captureNewOutstandingCreditCardCreate, captureOutstandingCreditCardCreateSnapshot,
  decodeOutstandingCreditCardCreateSnapshot, verifyOutstandingCreditCardCreateEvidence, verifyOutstandingCreditCardCreateReplay,
  type CreditCardOutstandingCreateCommand } from '../../src/domain/accounts/credit-card/outstanding-create-codec';
import { captureNewCreditCardCreate, decodeCreditCardCreateSnapshot } from '../../src/domain/accounts/credit-card/create-codec';
import { projectCreditCardLimitUsage } from '../../src/domain/accounts/credit-card/limit-usage';
import { projectCardOpeningHistory } from '../../src/domain/ledger/card-opening-history';

const opening = { eventId:'card-event', entryId:'card-entry', operationKey:'card-opening', recordedAt:'2026-12-09T00:00:00.000Z' };
const card: CreditCardOutstandingCreateCommand = {kind:'credit-card',payloadVersion:4,accountId:'card',name:' Card ',currency:'INR',
  creditLimit:'50000',outstandingAmount:'7500',billingDay:1,dueDay:15,effectiveDate:'2026-12-09',operationKey:'card-create',opening};

test('Outstanding-first v4 canonical bytes store independent debt and limit, never availability or utilization observations',()=>{
  const value=captureNewOutstandingCreditCardCreate(card);
  assert.equal(CREDIT_CARD_OUTSTANDING_PAYLOAD_VERSION,4);
  assert.equal(value.json,'{"kind":"credit-card","payloadVersion":4,"accountId":"card","name":"Card","currency":"INR","creditLimit":"50000.00","outstandingAmount":"7500.00","billingDay":1,"dueDay":15,"effectiveDate":"2026-12-09","operationKey":"card-create","opening":{"eventId":"card-event","entryId":"card-entry","operationKey":"card-opening","recordedAt":"2026-12-09T00:00:00.000Z"}}');
  assert.equal(value.canonicalPayload,'{"version":4,"kind":"credit-card","accountId":"card","name":"Card","currency":"INR","creditLimitMinorUnits":5000000,"outstandingAmountMinorUnits":750000,"billingDay":1,"dueDay":15,"effectiveDate":"2026-12-09","operationKey":"card-create","opening":{"eventId":"card-event","entryId":"card-entry","operationKey":"card-opening","recordedAt":"2026-12-09T00:00:00.000Z"}}');
  assert.deepEqual(value.plan.metadata,{creditLimit:{currency:'INR',minorUnits:5000000},billingDay:1,dueDay:15});
  assert.equal(value.plan.opening?.entries[0].money.minorUnits,-750000);
  assert.deepEqual(verifyOutstandingCreditCardCreateEvidence(4,value.canonicalPayload,value.json),value);
});
test('Explicit zero creates durable candidate evidence without any opening entry',()=>{
  const value=captureNewOutstandingCreditCardCreate({...card,outstandingAmount:'0',opening:null});
  assert.equal(value.command.outstandingAmount,'0.00');assert.equal(value.plan.opening,null);
  assert.equal(JSON.parse(value.canonicalPayload).outstandingAmountMinorUnits,0);
  assert.throws(()=>captureNewOutstandingCreditCardCreate({...card,outstandingAmount:'0'}));
  assert.throws(()=>captureNewOutstandingCreditCardCreate({...card,opening:null}));
  assert.throws(()=>captureNewOutstandingCreditCardCreate({...card,outstandingAmount:'',opening:null}));
});
test('Exact v4 replay preserves identities, normalizes decimals and rejects changes to any fact',()=>{
  const value=captureNewOutstandingCreditCardCreate(card);
  const equivalent={...card,name:'Card',creditLimit:'050000.0',outstandingAmount:'7500.00'};
  assert.deepEqual(verifyOutstandingCreditCardCreateReplay(4,value.canonicalPayload,value.json,equivalent),value);
  for(const next of [{...card,accountId:'other'},{...card,name:'Other'},{...card,currency:'USD'},
    {...card,creditLimit:'50001'},{...card,outstandingAmount:'7500.01'},{...card,billingDay:2},{...card,dueDay:16},
    {...card,effectiveDate:'2026-12-08'},{...card,operationKey:'other'},
    {...card,opening:{...opening,eventId:'other'}},{...card,opening:{...opening,entryId:'other'}},
    {...card,opening:{...opening,operationKey:'other'}},{...card,opening:{...opening,recordedAt:'2026-12-09T00:01:00.000Z'}}]){
    assert.throws(()=>verifyOutstandingCreditCardCreateReplay(4,value.canonicalPayload,value.json,next),/replay conflict/);
  }
});
test('New caps and structural retained v4 limits remain separate',()=>{
  const retained={...card,name:'x'.repeat(31),creditLimit:'90071992547409.91',outstandingAmount:'90071992547409.91'};
  assert.throws(()=>captureNewOutstandingCreditCardCreate(retained));
  const value=captureOutstandingCreditCardCreateSnapshot(retained);
  assert.equal(value.plan.metadata.creditLimit.minorUnits,Number.MAX_SAFE_INTEGER);
  assert.equal(value.plan.opening?.entries[0].money.minorUnits,Number.MIN_SAFE_INTEGER);
  assert.deepEqual(decodeOutstandingCreditCardCreateSnapshot(4,value.json),value);
  assert.throws(()=>captureOutstandingCreditCardCreateSnapshot({...retained,outstandingAmount:'90071992547409.92'}));
});
test('V3 manual observation remains independent and never gets recoded as v4',()=>{
  const original=captureNewCreditCardCreate({kind:'credit-card',accountId:'legacy',name:'Legacy',currency:'INR',
    creditLimit:'50000',availableLimit:{amount:'40000',observedAt:'2026-12-08T00:00:00.000Z',source:'manual-confirmed'},
    confirmedOpeningDebt:'7500',billingDay:1,dueDay:15,effectiveDate:'2026-12-09',operationKey:'legacy-create',opening});
  assert.equal(original.plan.metadata.availableLimit.amount.minorUnits,4000000);
  assert.deepEqual(decodeCreditCardCreateSnapshot(3,original.json),original);
  assert.throws(()=>decodeOutstandingCreditCardCreateSnapshot(4,original.json));
  const value=captureNewOutstandingCreditCardCreate(card);
  assert.throws(()=>decodeCreditCardCreateSnapshot(3,value.json));
  assert.throws(()=>verifyOutstandingCreditCardCreateEvidence(3,original.canonicalPayload,original.json));
});
test('Both v4 representations reject wrong versions, extra fields, duplicate keys and alternate canonical bytes',()=>{
  const value=captureNewOutstandingCreditCardCreate(card);
  for(const version of [1,2,3,5,'4',null]) assert.throws(()=>decodeOutstandingCreditCardCreateSnapshot(version,value.json));
  for(const json of [null,{},'null',' '+value.json,value.json+'\n',value.json.replace('"7500.00"','"7500"'),
    value.json.replace('"accountId":"card"','"accountId":"other","accountId":"card"'),
    value.json.replace('"payloadVersion":4','"payloadVersion":4.0'),
    value.json.replace('"dueDay":15','"dueDay":15,"availableLimit":"42500.00"')]){
    assert.throws(()=>decodeOutstandingCreditCardCreateSnapshot(4,json));
  }
  for(const payload of [null,{},value.canonicalPayload+' ',value.canonicalPayload.replace('"version":4','"version":3')]){
    assert.throws(()=>verifyOutstandingCreditCardCreateEvidence(4,payload,value.json));
  }
});
test('Invalid amounts, dates, currency, days and unsupported secret or derived fields are rejected',()=>{
  for(const input of [{...card,outstandingAmount:''},{...card,outstandingAmount:'0.'},{...card,outstandingAmount:'-1'},
    {...card,outstandingAmount:'50000.01'},{...card,outstandingAmount:'7500.001'},{...card,creditLimit:'0'},
    {...card,creditLimit:'10000000'},{...card,currency:'JPY'},{...card,billingDay:0},{...card,dueDay:32},
    {...card,effectiveDate:'2026-02-29'},{...card,opening:{...opening,operationKey:card.operationKey}},
    {...card,opening:{...opening,recordedAt:'2026-12-09'}},{...card,availableLimit:'42500'},
    {...card,creditUtilization:15},{...card,cvv:'synthetic'},{...card,opening:{...opening,pin:'synthetic'}}]){
    assert.throws(()=>captureNewOutstandingCreditCardCreate(input));
  }
});
test('V4 exact signed opening projects without income or expense, across all four currencies',()=>{
  for(const currency of ['INR','USD','EUR','GBP'] as const){
    const {plan}=captureNewOutstandingCreditCardCreate({...card,currency,creditLimit:'9999999.99',outstandingAmount:'9999999.99'});
    assert.ok(plan.opening);
    const projection=projectCardOpeningHistory([plan.account],[plan.opening],
      [{account:plan.account,operationKey:plan.operationKey,opening:plan.opening}]);
    const balance=projection.accounts[0].balance;
    assert.deepEqual(balance,{currency,minorUnits:-999999999});
    assert.equal(projection.currencies[0].income.minorUnits,0);assert.equal(projection.currencies[0].expense.minorUnits,0);
    assert.deepEqual(projectCreditCardLimitUsage(plan.metadata.creditLimit,{currency,minorUnits:-balance.minorUnits}),
      {availableLimit:{currency,minorUnits:0},utilizationBasisPoints:10000});
  }
});
test('Captured outstanding command, metadata and opening are detached and deeply immutable',()=>{
  const input={...card,opening:{...opening}};
  const value=captureNewOutstandingCreditCardCreate(input);
  input.outstandingAmount='0';input.opening.eventId='changed';
  assert.equal(value.command.outstandingAmount,'7500.00');assert.equal(value.command.opening?.eventId,'card-event');
  assert.ok(value.plan.opening);
  for(const item of [value,value.command,value.command.opening,value.plan,value.plan.account,value.plan.metadata,
    value.plan.metadata.creditLimit,value.plan.opening,value.plan.opening.header,value.plan.opening.entries,
    value.plan.opening.entries[0],value.plan.opening.entries[0].money]) assert.ok(Object.isFrozen(item));
});
