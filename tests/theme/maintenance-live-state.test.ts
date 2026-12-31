import assert from 'node:assert/strict';
import test from 'node:test';
import { createCurrencyController } from '../../src/shared/currency/currency-controller';
import { defaultCurrencyPreferences } from '../../src/shared/currency/currency-preference';
import { createCustomGroupController, defaultCustomGroups } from '../../src/shared/account-groups/custom-account-groups';
import { createFontLoadManager } from '../../src/shared/theme/font-load-state';
const deferred = <T>() => { let resolve!: (v: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { promise, resolve }; };
const oldCurrency = JSON.stringify({ ...defaultCurrencyPreferences(), mainCode: 'USD', subCodes: ['EUR'], mainDisplay: {position:'end',decimalDigits:3,grouping:'indian'} });
const oldGroups = JSON.stringify({version:1,nextId:2,groups:[{id:'custom-1',name:'TerminalQAGroup'}]});
for (const kind of ['currency', 'groups'] as const) {
  function setup(read: () => Promise<string | null>, write = async () => {}) {
    return kind === 'currency' ? createCurrencyController({read,write}) : createCustomGroupController({read,write},[]);
  }
  const old = kind === 'currency' ? oldCurrency : oldGroups;
  const canonical = kind === 'currency' ? defaultCurrencyPreferences() : defaultCustomGroups();
  test(`${kind}: initialized controller publishes authoritative defaults without writing`, async () => {
    let raw: string|null=old, writes=0, signals=0;
    const controller=setup(async()=>raw,async()=>{writes++});
    await controller.hydrate(); controller.subscribe(()=>signals++);
    raw=null; await controller.reloadAfterMaintenance();
    assert.deepEqual(controller.getSnapshot().preferences,canonical); assert.ok(signals>0); assert.equal(writes,0);
    await controller.reloadAfterMaintenance(); assert.deepEqual(controller.getSnapshot().preferences,canonical);
  });
  test(`${kind}: late startup read cannot overwrite a maintenance reload`,async()=>{
    const pending=deferred<string|null>(); let reads=0;
    const controller=setup(()=> ++reads===1?pending.promise:Promise.resolve(null));
    const startup=controller.hydrate(); await controller.reloadAfterMaintenance();
    pending.resolve(old); await startup;
    assert.deepEqual(controller.getSnapshot().preferences,canonical); assert.equal(controller.getSnapshot().isReady,true);
  });
  test(`${kind}: refresh failure rejects and later synchronization alone recovers`,async()=>{
    let fail=false;
    const controller=setup(async()=>{if(fail)throw Error('synthetic read failure');return null});
    await controller.hydrate();fail=true;
    await assert.rejects(controller.reloadAfterMaintenance());assert.equal(controller.getSnapshot().isReady,false);
    fail=false;await controller.reloadAfterMaintenance();assert.deepEqual(controller.getSnapshot().preferences,canonical);
  });
}
test('initialized font reload publishes System and never persists a replacement preference',async()=>{
 let writes=0;const f=createFontLoadManager(async()=>{},async()=>{writes++},()=>{});
 await f.hydrate('nunito');await f.reloadAfterMaintenance('system');
 assert.equal(f.getState().resolvedFont,'system');assert.equal(f.getState().persistedFont,'system');assert.equal(writes,0);
});
test('late pre-Reset font load cannot restore the former family',async()=>{
 const pending=deferred<void>();let writes=0;
 const f=createFontLoadManager(()=>pending.promise,async()=>{writes++},()=>{});
 const startup=f.hydrate('nunito');await f.reloadAfterMaintenance('system');pending.resolve();await startup;
 assert.equal(f.getState().resolvedFont,'system');assert.equal(writes,0);
});

test('pending currency write blocks refresh and an old editor cannot overwrite refreshed defaults',async()=>{
 const pending=deferred<void>(); let raw=oldCurrency;
 const c=createCurrencyController({read:async()=>raw,write:async p=>{await pending.promise;raw=JSON.stringify(p)}});
 await c.hydrate();const old=c.getSnapshot().preferences;
 const write=c.commit({type:'remove',code:'EUR',confirmed:true},old);
 await assert.rejects(c.reloadAfterMaintenance(),/write still pending/);
 pending.resolve();await write;raw=JSON.stringify(defaultCurrencyPreferences());await c.reloadAfterMaintenance();
 assert.equal(await c.commit({type:'remove',code:'EUR',confirmed:true},old),false);
 assert.deepEqual(c.getSnapshot().preferences,defaultCurrencyPreferences());
});
test('pending group write blocks refresh and old group editor is stale afterwards',async()=>{
 const pending=deferred<void>(); let raw=oldGroups;
 const c=createCustomGroupController({read:async()=>raw,write:async p=>{await pending.promise;raw=JSON.stringify(p)}},[]);
 await c.hydrate();const old=c.getSnapshot().preferences;
 const write=c.commit({type:'rename',id:'custom-1',name:'Renamed'},old);
 await assert.rejects(c.reloadAfterMaintenance(),/write still pending/);
 pending.resolve();await write;raw=JSON.stringify(defaultCustomGroups());await c.reloadAfterMaintenance();
 assert.equal(await c.commit({type:'rename',id:'custom-1',name:'OldEdit'},old),'stale');
 assert.deepEqual(c.getSnapshot().preferences,defaultCustomGroups());
});
