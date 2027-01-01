import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackupOwnerLifecycle } from '../../src/data/backup/owner-lifecycle';
import { BACKUP_LIFECYCLE_KEY, completeResetStatusEligible, unknownBackupStatus, type BackupLifecycleObservation } from '../../src/data/maintenance/backup-lifecycle-status';
import { createFreshEnrollment, withBackupGenesis } from '../../src/platform/accounts/native-installation-identity';
const identity = { installationId:'a'.repeat(32),databaseId:'b'.repeat(32) };
const absent = (): BackupLifecycleObservation => ({provider:'VERIFIED_ABSENT',backupObligations:'VERIFIED_ABSENT',recoveryObligations:'VERIFIED_ABSENT',pendingBackup:'VERIFIED_ABSENT',automaticBackup:'VERIFIED_ABSENT'});
function fixture(){const values=new Map<string,string>();let observation=absent();const storage={getItem:async(k:string)=>values.get(k)??null,setItem:async(k:string,v:string)=>{values.set(k,v);}};return {values,owner:()=>createBackupOwnerLifecycle(storage,async()=>observation),observe:(v:BackupLifecycleObservation)=>{observation=v;}};}
test('verified-empty framework classification still needs bound durable genesis and readback across restarts',async()=>{
 const f=fixture();assert.equal(completeResetStatusEligible(await f.owner().status(identity)),false);
 assert.equal(await f.owner().initializeFresh(identity,true),true);const original=f.values.get(BACKUP_LIFECYCLE_KEY);
 for(let i=0;i<2;i++){assert.equal(completeResetStatusEligible(await f.owner().status(identity)),true);assert.equal(f.values.get(BACKUP_LIFECYCLE_KEY),original);}
 for(const changed of [{...identity,databaseId:'c'.repeat(32)},{...identity,installationId:'c'.repeat(32)}])assert.equal(completeResetStatusEligible(await f.owner().status(changed)),false);
});
test('missing stale malformed and unbound provenance never becomes eligible merely because inventory is empty',async()=>{
 for(const raw of [null,'{','{}',JSON.stringify({version:1,state:'operation-started',...identity}),JSON.stringify({version:1,state:'fresh-owned-empty',...identity,databaseId:'c'.repeat(32)})]){
  const f=fixture();if(raw!==null)f.values.set(BACKUP_LIFECYCLE_KEY,raw);
  assert.equal(await f.owner().initializeFresh(identity,false),false);assert.equal(completeResetStatusEligible(await f.owner().status(identity)),false);
 }
});
test('actual prior failure model: UNKNOWN prevents lifecycle persistence and inventory correction cannot reenroll V13',async()=>{
 const f=fixture(),secure=new Map<string,string>();f.observe(unknownBackupStatus());let calls=0;
 const enrollment=createFreshEnrollment({read:async k=>secure.get(k)??null,write:async(k,v)=>{secure.set(k,v);},random:async size=>new Uint8Array(size).fill(secure.size+1)});
 // Same callback behavior as openNativeFreshEnrollment: initializeFresh(false result) is not promoted to proof.
 const wrapped=withBackupGenesis(enrollment,async current=>{calls++;await f.owner().initializeFresh(current,true);});
 const current=await wrapped.prepareFresh(true);assert.equal(f.values.has(BACKUP_LIFECYCLE_KEY),false);f.observe(absent());
 assert.deepEqual(await wrapped.prepareFresh(false),current);assert.equal(calls,1);assert.equal(f.values.has(BACKUP_LIFECYCLE_KEY),false);
 assert.equal(completeResetStatusEligible(await f.owner().status(current)),false);assert.equal(await enrollment.verify(current),true);
});
test('genuine credentials and unknown inventory remain fail-closed for new and restarted owners',async()=>{
 for(const state of ['VERIFIED_PRESENT','UNKNOWN'] as const){const f=fixture();f.observe({...absent(),provider:state});assert.equal(await f.owner().initializeFresh(identity,true),false);assert.equal(f.values.size,0);assert.equal(completeResetStatusEligible(await f.owner().status(identity)),false);}
});
test('pending enrollment retries genesis only with independently verified still-empty V0',async()=>{
 const f=fixture(),secure=new Map<string,string>();let interrupt=true,calls=0;
 const e=createFreshEnrollment({read:async k=>secure.get(k)??null,write:async(k,v)=>{secure.set(k,v);},random:async size=>new Uint8Array(size).fill(secure.size+1)});
 const wrapped=withBackupGenesis(e,async current=>{calls++;if(interrupt)throw Error('synthetic genesis interruption');await f.owner().initializeFresh(current,true);});
 await assert.rejects(wrapped.prepareFresh(true));interrupt=false;const current=await wrapped.prepareFresh(false);assert.equal(calls,1);assert.equal(completeResetStatusEligible(await f.owner().status(current)),false);
 assert.deepEqual(await wrapped.prepareFresh(true),current);assert.equal(calls,2);assert.equal(completeResetStatusEligible(await f.owner().status(current)),true);
});
