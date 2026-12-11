import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  LABEL, PINNED_PACKAGES, REQUIRED_TASKS, verifyLivePull, verifyResolvedPins,
  verifyCompileLog, verifyDexDump,
} from '../../scripts/native/verify-native-response-loss-build.mjs';

const source = 'a'.repeat(40), base = 'b'.repeat(40);
const manifest = { schema:1,mode:'android-native-response-loss-v1',source,
  appId:'com.tanik.tkstoragediagnostic.r'+source.slice(0,12),patchDigest:'c'.repeat(64) };
const repo = { full_name:'im-tnyx/TK-Money' };
const live = () => ({ number:31,state:'open',draft:true,head:{repo,ref:'feat/finance-domain-foundation',sha:source},
  base:{repo,ref:'main',sha:base},labels:[{name:LABEL}] });
const lock = () => ({lockfileVersion:3,packages:Object.fromEntries(PINNED_PACKAGES.map(name=>[
  'node_modules/'+name,{version:'1.2.3',integrity:'sha512-test-'+name,resolved:'https://registry.npmjs.org/'+name+'/-/package.tgz'},
]))});
const gradle = () => [...REQUIRED_TASKS.map(name=>'> Task '+name),'BUILD SUCCESSFUL in 6m 20s'].join('\n');
const nrl='Lexpo/modules/sqlite/NrlDiagnostic;', db='Lexpo/modules/sqlite/NativeDatabase;',
  module='Lexpo/modules/sqlite/SQLiteModule;', binding='Lexpo/modules/sqlite/NativeDatabaseBinding;',
  provider='Lexpo/modules/ExpoModulesV2ModuleList;', os='Landroid/system/Os;';
const lambda=db.slice(0,-1)+'$execAsync$3;';
const invoke=(owner,name)=>'invoke-virtual {v0}, '+owner+'.'+name+':()V // method@0001';
const literal=value=>'const-string v0, "'+value+'" // string@0001';
function klass(owner, methods) {
  return ["Class #0 -","  Class descriptor  : '"+owner+"'","  Direct methods -",
    ...Object.entries(methods).flatMap(([name,insns],i)=>[
      "    #"+i+" : (in "+owner+")","      name : '"+name+"'","      type : '()V'","      code -",
      ...insns.map((line,j)=>'000010: 6e10 0001 0000 |'+j.toString(16).padStart(4,'0')+': '+line),
    ]),"  Virtual methods -"].join('\n');
}
function dex() {
  return [
    klass(nrl,{
      processIdentity:[source,manifest.appId,manifest.patchDigest,manifest.mode].map(literal),
      commitAndWitness:[invoke(binding,'sqlite3_get_autocommit'),literal('COMMIT;'),invoke(binding,'sqlite3_exec'),
        invoke(binding,'sqlite3_get_autocommit'),invoke(nrl,'witnessText$default'),invoke(nrl,'publish')],
      publish:['write','fsync','close','link'].map(name=>invoke(os,name)),
      readExact:['read','close'].map(name=>invoke(os,name)),
    }),
    klass(db,{execAsync:[invoke(nrl,'claimCommit'),'new-instance v0, '+lambda+' // type@0002',
      invoke('Lkotlinx/coroutines/DelayKt;','awaitCancellation'),invoke(nrl,'invalidate')]}),
    klass(lambda,{invokeSuspend:[invoke(nrl,'commitAndWitness')]}),
    klass(module,Object.fromEntries(Object.entries({
      nrlStatusSync:'status',nrlReserveAsync:'reserve',nrlArmAsync:'arm',nrlConfirmObservedAsync:'confirmObserved',
      nrlInvalidateAsync:'invalidate',nrlLocateAsync:'locate',
    }).map(([name,target])=>[name,[invoke(nrl,target)]]))),
    klass(provider,{getModules:['const-class v0, '+module+' // type@0003']}),
  ].join('\n');
}

test('NRL build admits only the exact live owner-labeled draft PR and base/head',()=>{
  assert.deepEqual(verifyLivePull(live(),source,base),{number:31,source,base,label:LABEL,draft:true});
  for(const mutate of [
    p=>({...p,number:30}),p=>({...p,state:'closed'}),p=>({...p,draft:false}),
    p=>({...p,labels:[]}),p=>({...p,labels:[{name:'storage-diagnostic-apk'}]}),
    p=>({...p,head:{...p.head,sha:base}}),p=>({...p,base:{...p.base,sha:source}}),
    p=>({...p,head:{...p.head,ref:'other'}}),p=>({...p,base:{...p.base,repo:{full_name:'fork/repo'}}}),
  ]) assert.throws(()=>verifyLivePull(mutate(live()),source,base),/NRL build evidence blocked/);
});
test('NRL bridge/compiler lock identities reject drift, registry substitution and nested copies',()=>{
  assert.equal(Object.keys(verifyResolvedPins(lock(),lock())).length,PINNED_PACKAGES.length);
  const key='node_modules/expo-modules-jsi';
  for(const mutation of [
    l=>{l.packages[key].version='1.2.4';},
    l=>{l.packages[key].integrity='sha512-different';},
    l=>{l.packages[key].resolved='https://example.invalid/package.tgz';},
    l=>{l.packages['node_modules/expo/'+key]={...l.packages[key]};},
    l=>{delete l.packages[key];},
    l=>{l.packages[key].link=true;},
  ]) {const other=lock(); mutation(other);assert.throws(()=>verifyResolvedPins(lock(),other));}
});
test('NRL compile evidence rejects skipped, cached, duplicate or failed Gradle tasks',()=>{
  assert.equal(verifyCompileLog(gradle()).tasks.length,REQUIRED_TASKS.length);
  const task='> Task :expo-sqlite:compileDebugKotlin';
  for(const suffix of [' FROM-CACHE',' UP-TO-DATE',' SKIPPED',' NO-SOURCE'])
    assert.throws(()=>verifyCompileLog(gradle().replace(task,task+suffix)));
  assert.throws(()=>verifyCompileLog(gradle().replace(task,'')));
  assert.throws(()=>verifyCompileLog(gradle()+'\n'+task));
  assert.throws(()=>verifyCompileLog(gradle().replace('BUILD SUCCESSFUL','BUILD FAILED')));
});
test('NRL DEX proof checks class-scoped native identity, original coroutine and provider',()=>{
  const proof=verifyDexDump(dex(),manifest);
  assert.equal(proof.source,source);assert.equal(proof.patchDigest,manifest.patchDigest);
  assert.equal(proof.classes.length,4);
  assert.ok(proof.methods.includes('NativeDatabase.execAsync'));
});
test('NRL DEX rejects JS/string decoys, duplicate class, wrong native identity or missing original method',()=>{
  assert.throws(()=>verifyDexDump(source+'\n'+manifest.patchDigest+'\n'+manifest.appId,manifest));
  assert.throws(()=>verifyDexDump(dex()+'\n'+klass(nrl,{fake:[literal(source)]}),manifest));
  assert.throws(()=>verifyDexDump(dex().replace(literal(source),literal(base)),manifest));
  assert.throws(()=>verifyDexDump(dex().replace("name : 'execAsync'","name : 'execAsync$synthetic'"),manifest));
  assert.throws(()=>verifyDexDump(dex().replace(literal(manifest.patchDigest),'nop // '+manifest.patchDigest),manifest));
  assert.throws(()=>verifyDexDump(dex(),{...manifest,appId:'com.tanik.tkstoragediagnostic.s'+source.slice(0,12)}));
});
test('NRL DEX rejects missing COMMIT/autocommit calls and disconnected coroutine',()=>{
  assert.throws(()=>verifyDexDump(dex().replace(invoke(binding,'sqlite3_exec'),literal('sqlite3_exec')),manifest));
  assert.throws(()=>verifyDexDump(dex().replace(invoke(binding,'sqlite3_get_autocommit'),literal('not a call')),manifest));
  assert.throws(()=>verifyDexDump(dex().replace('new-instance v0, '+lambda,'const-class v0, '+lambda),manifest));
  assert.throws(()=>verifyDexDump(dex().replace(invoke('Lkotlinx/coroutines/DelayKt;','awaitCancellation'),literal('awaitCancellation')),manifest));
  assert.throws(()=>verifyDexDump(dex().replace(invoke(nrl,'invalidate'),literal('invalidate')),manifest));
});
test('NRL DEX rejects missing witness descriptor close, native bridge call or provider registration',()=>{
  assert.throws(()=>verifyDexDump(dex().replace(invoke(os,'close'),literal('close')),manifest));
  assert.throws(()=>verifyDexDump(dex().replace(invoke(nrl,'confirmObserved'),literal('confirmObserved')),manifest));
  assert.throws(()=>verifyDexDump(dex().replace('const-class v0, '+module,literal(module)),manifest));
  assert.throws(()=>verifyDexDump(dex().replace("Class descriptor  : '"+provider+"'","Class descriptor  : 'Lother/Provider;'"),manifest));
});
test('NRL workflow preserves explicit separate owner-only source and upload gates',()=>{
  const workflow=readFileSync(new URL('../../.github/workflows/native-response-loss-diagnostic-apk.yml',import.meta.url),'utf8');
  assert.match(workflow,/\non:\n  pull_request:\n    types: \[labeled\]\n    branches: \[main\]/);
  assert.doesNotMatch(workflow,/^\s*(workflow_dispatch|pull_request_target|push):/m);
  assert.match(workflow,/github\.actor == 'im-tnyx' && github\.triggering_actor == 'im-tnyx'/);
  assert.match(workflow,/github\.event\.sender\.login == 'im-tnyx'/);
  assert.match(workflow,/github\.event\.label\.name == 'storage-diagnostic-response-loss-apk'/);
  assert.match(workflow,/github\.event\.pull_request\.number == 31/);
  assert.match(workflow,/github\.event\.pull_request\.draft == true/);
  assert.match(workflow,/github\.event\.pull_request\.head\.repo\.full_name == github\.repository/);
  assert.match(workflow,/permissions:\n  contents: read\n  pull-requests: read/);
  assert.doesNotMatch(workflow,/secrets\.|persist-credentials: true|^\s*npm audit fix\b|:app:assembleRelease/m);
  assert.equal((workflow.match(/gh api --method GET repos\/im-tnyx\/TK-Money\/pulls\/31/g)||[]).length,2);
  assert.equal((workflow.match(/unset GH_TOKEN/g)||[]).length,2);
  assert.equal((workflow.match(/node apply-native-response-loss-patch\.mjs --verify/g)||[]).length,3);
  assert.match(workflow,/prepare-native-response-loss-diagnostic\.mjs/);
  assert.match(workflow,/--no-build-cache/);assert.match(workflow,/dexdump" -d/);
  assert.match(workflow,/allowBackup", "false"/);
  assert.match(workflow,/sha256sum -c SHA256SUMS/);
  assert.match(workflow,/name: tk-native-response-loss-apk-\$\{\{ env\.SOURCE_SHA \}\}/);
  assert.ok(workflow.indexOf('Recheck live owner-labeled source')>workflow.indexOf('native-dex-proof.json'));
  assert.ok(workflow.indexOf('Upload verified instrumented diagnostic APK')>workflow.indexOf('Recheck live owner-labeled source'));
});
