import assert from 'node:assert/strict';
import test from 'node:test';
import { createAccountSetupSession, updateAccountSetup, type AccountSetupSession } from '../../src/features/accounts/account-setup-session';
import { defaultCurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { outstandingCardFormContext, validateOutstandingCardForm, createSyntheticOutstandingCardIdentityFactory } from '../../src/features/accounts/application/outstanding-card-form';
import { captureNewOutstandingCreditCardCreate } from '../../src/domain/accounts/credit-card/outstanding-create-codec';
import { sharedV6FormContext, validateSharedV6Form } from '../../src/features/accounts/application/shared-v6-account-form';

const prefs=defaultCurrencyPreferences();
const clock=()=>new Date('2026-12-09T08:00:00.000Z');
function setup(debt='7500'): AccountSetupSession {
  let state=updateAccountSetup(createAccountSetupSession(),{type:'group.select',group:'credit-card'},prefs);
  state=updateAccountSetup(state,{type:'name',group:'credit-card',formRevision:state.formRevision,value:' Synthetic Card '},prefs);
  const origin={currency:'INR' as const,formRevision:state.formRevision,moneyRevision:state.moneyRevisions['credit-card']};
  state=updateAccountSetup(state,{type:'card.money',field:'creditLimit',value:'50000',...origin},prefs);
  return updateAccountSetup(state,{type:'card.money',field:'outstandingAmount',value:debt,...origin},prefs);
}
const context=(state=setup(),revision=1,ready=true)=>outstandingCardFormContext(state,['INR'],revision,ready);

test('Actual existing Card draft directly prepares a v4 Save command, without a confirmation or observation field',()=>{
  const state=setup(), value=validateOutstandingCardForm(context(state));assert.ok(value);
  const prepare=createSyntheticOutstandingCardIdentityFactory(clock), command=prepare(value);
  assert.equal(command.name,'Synthetic Card');assert.equal(command.payloadVersion,4);
  assert.equal(command.outstandingAmount,'7500.00');assert.equal(command.creditLimit,'50000.00');
  const snapshot=captureNewOutstandingCreditCardCreate(command);
  assert.equal(snapshot.plan.opening?.entries[0].money.minorUnits,-750000);
  assert.equal(Object.hasOwn(command,'availableLimit'),false);
  assert.equal(Object.hasOwn(command,'observedAt'),false);
  assert.equal(Object.hasOwn(command,'confirmation'),false);
  assert.notEqual(prepare(value).operationKey,command.operationKey);
  // Existing V6 runtime still fails closed until the v4 persistence lane exists.
  assert.equal(validateSharedV6Form(sharedV6FormContext(state,['INR'],1,true)),null);
});
test('Blank outstanding is not zero; explicit zero, full limit and exact fractional input are supported',()=>{
  for(const amount of ['','0.','50000.01','-1','1.001','10000000']){
    assert.equal(validateOutstandingCardForm(context(setup(amount))),null);
  }
  for(const [amount,minor] of [['0',0],['50000',5000000],['12.34',1234]] as const){
    const value=validateOutstandingCardForm(context(setup(amount)));assert.ok(value);
    assert.equal(value.debtMinorUnits,minor);
    const command=createSyntheticOutstandingCardIdentityFactory(clock)(value);
    assert.equal(command.opening===null,minor===0);
  }
});
test('Draft snapshot and raw origin distinguish equivalent decimal edits, restored values and preference/revision changes',()=>{
  const current=context(), value=validateOutstandingCardForm(current);assert.ok(value);assert.ok(current.draft);
  assert.ok(Object.isFrozen(current));assert.ok(Object.isFrozen(current.draft));assert.ok(Object.isFrozen(current.allowedCurrencies));
  for(const changed of [{...current,editRevision:2},{...current,formRevision:current.formRevision+1},
    {...current,moneyRevision:current.moneyRevision+1},{...current,allowedCurrencies:['INR','USD']},
    {...current,draft:{...current.draft,outstandingAmount:'7500.00'}},
    {...current,draft:{...current.draft,name:'Synthetic Card'}},{...current,draft:{...current.draft,dueDay:16}}]){
    const candidate=validateOutstandingCardForm(changed);assert.ok(candidate);assert.notEqual(candidate.origin,value.origin);
  }
});
test('Overlay, rejected money edit, wrong group/currency and invalid revisions block new form admission',()=>{
  const state=setup(), current=context(state);assert.ok(current.draft);
  const origin={currency:'INR' as const,formRevision:state.formRevision,moneyRevision:state.moneyRevisions['credit-card']};
  const rejected=updateAccountSetup(state,{type:'card.money',field:'outstandingAmount',value:'10000000',...origin},prefs);
  assert.equal(rejected.drafts['credit-card']?.outstandingAmount,'7500');
  assert.equal(validateOutstandingCardForm(context(rejected)),null);
  const day=updateAccountSetup(state,{type:'card.day.open',field:'dueDay'},prefs);
  assert.equal(validateOutstandingCardForm(context(day)),null);
  assert.equal(validateOutstandingCardForm(context(state,1,false)),null);
  for(const changed of [{...current,group:'loan'},{...current,allowedCurrencies:['USD']},{...current,editRevision:-1},
    {...current,moneyRevision:NaN},{...current,formRevision:Number.MAX_SAFE_INTEGER+1},
    {...current,draft:{...current.draft,creditLimit:'0'}},{...current,draft:{...current.draft,billingDay:32}},
    {...current,draft:{...current.draft,availableLimit:'42500'}}]){
    assert.equal(validateOutstandingCardForm(changed),null);
  }
});
test('Identity factory rejects invalid clock and mismatched validated debt instead of creating a replacement command',()=>{
  const value=validateOutstandingCardForm(context());assert.ok(value);
  assert.throws(()=>createSyntheticOutstandingCardIdentityFactory(()=>new Date(NaN))(value));
  assert.throws(()=>createSyntheticOutstandingCardIdentityFactory(clock)({...value,debtMinorUnits:1}));
  assert.throws(()=>createSyntheticOutstandingCardIdentityFactory(clock)({...value,debtMinorUnits:0}));
});
