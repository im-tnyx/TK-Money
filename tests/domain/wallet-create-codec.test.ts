import assert from 'node:assert/strict';
import test from 'node:test';
import { captureNewWalletCreate, captureWalletCreateSnapshot, decodeWalletCreateSnapshot, verifyWalletCreateEvidence,
  verifyWalletCreateReplay, WALLET_CREATE_PAYLOAD_VERSION, type WalletCreateCommand } from '../../src/domain/accounts/wallet/create-codec';
import { prepareCashCreate } from '../../src/domain/accounts/cash/create-command';
import { captureNewOutstandingCreditCardCreate, decodeOutstandingCreditCardCreateSnapshot } from '../../src/domain/accounts/credit-card/outstanding-create-codec';
import { planAccountOpening } from '../../src/domain/ledger/opening';
import { projectCardOpeningHistory } from '../../src/domain/ledger/card-opening-history';

const at = '2026-12-09T00:00:00.000Z', date = '2026-12-09';
const opening = { eventId:'wallet-event', entryId:'wallet-entry', operationKey:'wallet-opening', recordedAt:at };
const wallet: WalletCreateCommand = { kind:'wallet', payloadVersion:5, accountId:'wallet', name:' Travel Wallet ', currency:'INR',
  openingAmount:'25.67', effectiveDate:date, operationKey:'wallet-create', opening };

test('Wallet v5 reuses basic positive opening and binds every canonical receipt fact',()=>{
  const value=captureNewWalletCreate(wallet);
  assert.equal(WALLET_CREATE_PAYLOAD_VERSION,5);
  assert.equal(value.json,'{"kind":"wallet","payloadVersion":5,"accountId":"wallet","name":"Travel Wallet","currency":"INR","openingAmount":"25.67","effectiveDate":"2026-12-09","operationKey":"wallet-create","opening":{"eventId":"wallet-event","entryId":"wallet-entry","operationKey":"wallet-opening","recordedAt":"2026-12-09T00:00:00.000Z"}}');
  assert.equal(value.canonicalPayload,'{"version":5,"kind":"wallet","accountId":"wallet","name":"Travel Wallet","currency":"INR","openingMinorUnits":2567,"effectiveDate":"2026-12-09","operationKey":"wallet-create","opening":{"eventId":"wallet-event","entryId":"wallet-entry","operationKey":"wallet-opening","recordedAt":"2026-12-09T00:00:00.000Z"}}');
  assert.deepEqual(value.plan.account,{id:'wallet',name:'Travel Wallet',type:'wallet',currency:'INR',status:'active'});
  assert.deepEqual(value.plan.opening?.entries[0].money,{currency:'INR',minorUnits:2567});
  assert.deepEqual(verifyWalletCreateEvidence(5,value.canonicalPayload,value.json),value);
});
test('Explicit zero has candidate receipt and no event; command does not accept a blank default',()=>{
  const value=captureNewWalletCreate({...wallet,openingAmount:'0',opening:null});
  assert.equal(value.command.openingAmount,'0.00');assert.equal(value.plan.opening,null);
  assert.equal(JSON.parse(value.canonicalPayload).openingMinorUnits,0);
  for(const input of [{...wallet,openingAmount:'0'},{...wallet,opening:null},{...wallet,openingAmount:'',opening:null}]){
    assert.throws(()=>captureNewWalletCreate(input));
  }
});
test('Exact replay normalizes equivalent input and rejects every changed identity or financial fact',()=>{
  const value=captureNewWalletCreate(wallet);
  assert.deepEqual(verifyWalletCreateReplay(5,value.canonicalPayload,value.json,{...wallet,name:'Travel Wallet',openingAmount:'025.67'}),value);
  for(const input of [{...wallet,accountId:'other'},{...wallet,name:'Other'},{...wallet,currency:'USD'},{...wallet,openingAmount:'25.68'},
    {...wallet,effectiveDate:'2026-12-08'},{...wallet,operationKey:'other'},
    {...wallet,opening:{...opening,eventId:'other'}},{...wallet,opening:{...opening,entryId:'other'}},
    {...wallet,opening:{...opening,operationKey:'other'}},{...wallet,opening:{...opening,recordedAt:'2026-12-09T00:01:00.000Z'}}]){
    assert.throws(()=>verifyWalletCreateReplay(5,value.canonicalPayload,value.json,input),/replay conflict/);
  }
});
test('Current product limits and retained technical bounds remain separate',()=>{
  const retained={...wallet,name:'x'.repeat(31),openingAmount:'90071992547409.91'};
  assert.throws(()=>captureNewWalletCreate(retained));
  const value=captureWalletCreateSnapshot(retained);
  assert.equal(value.plan.amount.minorUnits,Number.MAX_SAFE_INTEGER);
  assert.deepEqual(decodeWalletCreateSnapshot(5,value.json),value);
  assert.throws(()=>captureWalletCreateSnapshot({...retained,openingAmount:'90071992547409.92'}));
  assert.throws(()=>captureWalletCreateSnapshot({...retained,openingAmount:'-1'}));
});
test('Wallet new admission uses the exact approved unsigned seven-digit envelope in all four currencies',()=>{
  for(const currency of ['INR','USD','EUR','GBP'] as const){
    const value=captureNewWalletCreate({...wallet,currency,openingAmount:'9999999.99'});
    assert.equal(value.plan.amount.minorUnits,999999999);
    assert.deepEqual(value.plan.opening?.entries[0].money,{currency,minorUnits:999999999});
  }
  for(const input of [{...wallet,openingAmount:'-1'},{...wallet,openingAmount:'0.'},{...wallet,openingAmount:'.5'},
    {...wallet,openingAmount:'1.001'},{...wallet,openingAmount:'10000000'},{...wallet,openingAmount:'00000001'},
    {...wallet,openingAmount:'1,000'},{...wallet,currency:'JPY'},{...wallet,name:' '},{...wallet,name:'x'.repeat(31)},
    {...wallet,effectiveDate:'2026-02-29'},{...wallet,opening:{...opening,recordedAt:date}},
    {...wallet,opening:{...opening,operationKey:wallet.operationKey}},{...wallet,paymentModes:[]},{...wallet,provider:'Synthetic'},
    {...wallet,opening:{...opening,extra:'field'}}]){
    assert.throws(()=>captureNewWalletCreate(input));
  }
});
test('Cross-version, wrong kind and noncanonical bytes are rejected; Cash/Card codecs remain separate',()=>{
  const value=captureNewWalletCreate(wallet);
  for(const version of [1,2,3,4,6,'5',null])assert.throws(()=>decodeWalletCreateSnapshot(version,value.json));
  for(const json of [' '+value.json,value.json+'\n',value.json.replace('"25.67"','"025.67"'),
    value.json.replace('"payloadVersion":5','"payloadVersion":5.0'),value.json.replace('"kind":"wallet"','"kind":"cash"'),
    value.json.replace('"accountId":"wallet"','"accountId":"other","accountId":"wallet"')]){
    assert.throws(()=>decodeWalletCreateSnapshot(5,json));
  }
  assert.throws(()=>verifyWalletCreateEvidence(5,value.canonicalPayload+' ',value.json));
  assert.throws(()=>prepareCashCreate(value.command));assert.throws(()=>decodeOutstandingCreditCardCreateSnapshot(4,value.json));
});
test('Wallet joins the existing mixed basic/Card projection without income or duplicated balances',()=>{
  const w=captureNewWalletCreate(wallet).plan;
  const c=captureNewOutstandingCreditCardCreate({kind:'credit-card',payloadVersion:4,accountId:'card',name:'Card',currency:'INR',
    creditLimit:'1000',outstandingAmount:'12.34',billingDay:1,dueDay:15,effectiveDate:date,operationKey:'card-create',
    opening:{eventId:'card-event',entryId:'card-entry',operationKey:'card-opening',recordedAt:at}}).plan;
  assert.ok(w.opening);assert.ok(c.opening);
  const projection=projectCardOpeningHistory([w.account,c.account],[w.opening,c.opening],
    [{account:c.account,operationKey:c.operationKey,opening:c.opening}]);
  assert.deepEqual(projection.accounts.map(row=>row.balance.minorUnits),[2567,-1234]);
  assert.equal(projection.currencies[0].income.minorUnits,0);assert.equal(projection.currencies[0].expense.minorUnits,0);
  const {id,name,type,currency}=w.account;
  assert.throws(()=>planAccountOpening({id,name,type,currency},w.amount,{...opening,effectiveDate:date},[w.account],[w.opening]));
});
test('Wallet captures detached, immutable exact command and plan',()=>{
  const input={...wallet,opening:{...opening}}, value=captureNewWalletCreate(input);
  input.openingAmount='0';input.opening.eventId='changed';
  assert.equal(value.command.openingAmount,'25.67');assert.equal(value.command.opening?.eventId,'wallet-event');
  assert.ok(value.plan.opening);
  for(const item of [value,value.command,value.command.opening,value.plan,value.plan.account,value.plan.amount,
    value.plan.opening,value.plan.opening.header,value.plan.opening.entries,value.plan.opening.entries[0],value.plan.opening.entries[0].money]){
    assert.ok(Object.isFrozen(item));
  }
});
