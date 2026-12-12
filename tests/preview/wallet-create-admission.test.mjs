import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read = path => readFileSync(path, 'utf8');

test('Wallet reuses existing balance form with separate admission; V7 and native routes remain gated',()=>{
  const form=read('src/features/accounts/application/shared-account-form.ts');
  const identity=read('src/features/accounts/application/synthetic-shared-identity.ts');
  const codec=read('src/domain/accounts/wallet/create-codec.ts');
  const route=read('src/features/accounts/use-add-account.ts');
  const screen=read('src/features/accounts/add-account-screen.tsx');
  const provider=read('src/platform/accounts/accounts-provider.tsx');
  const v7=read('src/features/accounts/application/shared-v7-account-runtime.ts');
  const v8=read('src/features/accounts/application/shared-v8-account-runtime.ts');
  assert.match(form,/return balanceFormContext\(session, allowedCurrencies, editRevision, interactionReady, \['cash', 'bank'\]\)/);
  assert.match(form,/return balanceFormContext\(session, allowedCurrencies, editRevision, interactionReady, \['wallet'\]\)/);
  assert.match(form,/return validateBalanceForm\(context, \['cash', 'bank'\] as const\)/);
  assert.match(form,/return validateBalanceForm\(context, \['wallet'\] as const\)/);
  assert.match(form,/!session.moneyInputErrors\[group\]\?\.length/);
  assert.match(form,/openingAmount === '' \? '0' : openingAmount/);
  assert.match(identity,/captureNewWalletCreate\(/);
  assert.match(codec,/planAccountOpening\(/);
  assert.match(screen,/<AccountMoneyField label="Opening Amount"/);
  assert.doesNotMatch(route+provider+v7,/walletFormContext|validateWalletForm|createSyntheticWalletIdentityFactory|createSharedV8AccountRuntime/);
  assert.match(v8,/walletFormContext\(session, currencies, revision, ready\)/);
  assert.match(v8,/createVersionedAccountRuntime<SharedV8CreateCommand/);
  assert.match(v8,/withVerifiedAccountReadSurface\(runtime,/);
});
