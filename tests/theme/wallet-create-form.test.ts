import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccountSetupSession, updateAccountSetup, type AccountSetupSession } from '../../src/features/accounts/account-setup-session';
import { defaultCurrencyPreferences, type CurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { walletFormContext, validateWalletForm, sharedFormContext, validateSharedForm } from '../../src/features/accounts/application/shared-account-form';
import { createSyntheticWalletIdentityFactory } from '../../src/features/accounts/application/synthetic-shared-identity';
import { captureNewWalletCreate } from '../../src/domain/accounts/wallet/create-codec';
import { sharedV7FormContext, validateSharedV7Form } from '../../src/features/accounts/application/shared-v7-account-runtime';

const prefs: CurrencyPreferences = { ...defaultCurrencyPreferences(), subCodes:['USD','EUR'] };
const clock=()=>new Date('2026-12-09T08:00:00.000Z');
function setup(amount='25.67'): AccountSetupSession {
  let state=updateAccountSetup(createAccountSetupSession(),{type:'group.select',group:'wallet'},prefs);
  state=updateAccountSetup(state,{type:'name',group:'wallet',formRevision:state.formRevision,value:' Travel Wallet '},prefs);
  return updateAccountSetup(state,{type:'amount',group:'wallet',value:amount,currency:'INR',
    formRevision:state.formRevision,moneyRevision:state.moneyRevisions.wallet},prefs);
}
const context=(state=setup(),revision=1,ready=true)=>walletFormContext(state,['INR','USD','EUR'],revision,ready);

test('Existing Wallet Name and Opening Amount draft prepares independent v5 command, not Cash or Bank',()=>{
  const state=setup(), value=validateWalletForm(context(state));assert.ok(value);
  const prepare=createSyntheticWalletIdentityFactory(clock),command=prepare(value);
  assert.equal(command.name,'Travel Wallet');assert.equal(command.kind,'wallet');assert.equal(command.payloadVersion,5);
  assert.equal(command.openingAmount,'25.67');assert.equal(captureNewWalletCreate(command).plan.amount.minorUnits,2567);
  assert.equal(Object.hasOwn(command,'paymentModes'),false);assert.equal(Object.hasOwn(command,'provider'),false);
  assert.notEqual(prepare(value).operationKey,command.operationKey);
  assert.equal(validateSharedForm(sharedFormContext(state,['INR'],1,true)),null);
  assert.equal(validateSharedForm(context(state)),null);
  assert.equal(validateSharedV7Form(sharedV7FormContext(state,['INR'],1,true)),null);
});
test('Blank basic Wallet opening maps to explicit zero; zero has no event and incomplete text is not zero',()=>{
  for(const amount of ['','0','0.00']){
    const value=validateWalletForm(context(setup(amount)));assert.ok(value);assert.equal(value.minorUnits,0);
    assert.equal(createSyntheticWalletIdentityFactory(clock)(value).opening,null);
  }
  for(const amount of ['.','0.','-1','1.001','10000000']){
    assert.equal(validateWalletForm(context(setup(amount))),null);
  }
});
test('Wallet raw origin changes for edit/form/money revisions, decimal formatting or currency preferences',()=>{
  const original=context(),value=validateWalletForm(original);assert.ok(value);assert.ok(original.draft);
  assert.ok(Object.isFrozen(original.draft));assert.ok(Object.isFrozen(original.allowedCurrencies));
  for(const changed of [{...original,editRevision:2},{...original,formRevision:original.formRevision+1},
    {...original,moneyRevision:original.moneyRevision+1},{...original,allowedCurrencies:['INR','USD']},
    {...original,draft:{...original.draft,openingAmount:'025.67'}}]){
    const next=validateWalletForm(changed);assert.ok(next);assert.notEqual(next.origin,value.origin);
  }
});
test('Rejected Wallet edit, overlays, invalid name/revisions and Bank modes fail closed',()=>{
  const state=setup(),original=context(state);assert.ok(original.draft);
  const rejected=updateAccountSetup(state,{type:'amount',group:'wallet',value:'10000000',currency:'INR',
    formRevision:state.formRevision,moneyRevision:state.moneyRevisions.wallet},prefs);
  assert.equal(rejected.drafts.wallet?.openingAmount,'25.67');
  assert.equal(validateWalletForm(context(rejected)),null);
  const picker=updateAccountSetup(state,{type:'picker.open'},prefs);
  assert.equal(validateWalletForm(context(picker)),null);
  assert.equal(validateWalletForm(context(state,1,false)),null);
  for(const changed of [{...original,group:'cash'},{...original,allowedCurrencies:['USD']},
    {...original,editRevision:-1},{...original,formRevision:NaN},{...original,moneyRevision:Number.MAX_SAFE_INTEGER+1},
    {...original,draft:{...original.draft,name:' '}},{...original,draft:{...original.draft,provider:'unexpected'}},
    {...original,appliedModes:[{id:1,name:'Bank',kind:'upi' as const}]}]){
    assert.equal(validateWalletForm(changed),null);
  }
});
test('Wallet currency change requires confirmation, clears amount and invalidates old callbacks without conversion',()=>{
  let state=setup();
  const oldOrigin={currency:'INR' as const,formRevision:state.formRevision,moneyRevision:state.moneyRevisions.wallet};
  state=updateAccountSetup(state,{type:'currency',group:'wallet',value:'USD',...oldOrigin},prefs);
  assert.ok(state.currencyChange);assert.equal(validateWalletForm(context(state)),null);
  state=updateAccountSetup(state,{type:'currency.confirm',key:state.currencyChange.key},prefs);
  assert.equal(state.drafts.wallet?.currency,'USD');assert.equal(state.drafts.wallet?.openingAmount,'');
  state=updateAccountSetup(state,{type:'amount',group:'wallet',value:'100',...oldOrigin},prefs);
  assert.equal(state.drafts.wallet?.openingAmount,'');
  const current=validateWalletForm(context(state));assert.ok(current);assert.equal(current.currency,'USD');assert.equal(current.minorUnits,0);
});
test('Wallet identity rejects invalid clock, mismatched amount and applied Bank modes',()=>{
  const value=validateWalletForm(context());assert.ok(value);
  assert.throws(()=>createSyntheticWalletIdentityFactory(()=>new Date(NaN))(value));
  assert.throws(()=>createSyntheticWalletIdentityFactory(clock)({...value,minorUnits:1}));
  assert.throws(()=>createSyntheticWalletIdentityFactory(clock)({...value,minorUnits:0}));
  assert.throws(()=>createSyntheticWalletIdentityFactory(clock)({...value,appliedModes:[{id:1,name:'Mode',kind:'upi'}]}));
});
