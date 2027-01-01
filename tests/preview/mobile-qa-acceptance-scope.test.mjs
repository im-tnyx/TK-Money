import assert from 'node:assert/strict';
import test from 'node:test';
import { join } from 'node:path';
import { verifyStandardMergerReport } from '../../scripts/native/prepare-mobile-qa-native.mjs';
import { acceptanceContext, bindAcceptance, validateAcceptance, verifyMeasuredAcceptance, ACCEPTANCE_ARTIFACT_KEYS } from '../../scripts/native/qa-acceptance-scope.mjs';
import { blockResetOnlyQaDeferredSurfaces, qaDebugManifest, verifyQaDebugManifest, verifyResetOnlyQaDeferredSurfaces, verifyAcceptanceProjection, blockQaLocalNetwork } from '../../scripts/native/prepare-mobile-qa-native.mjs';
import { verifyPreparation } from '../../scripts/native/compile-mobile-qa-apk.mjs';
import { verifyCompileEvidence } from '../../scripts/native/verify-mobile-qa-apk.mjs';
import { publicBuildInfo } from '../../scripts/native/stage-mobile-qa-artifact.mjs';
import { verifyManifest } from '../../scripts/native/mobile-qa-manifest-policy.mjs';
const NAMES=[
  "android.permission.USE_BIOMETRIC",
  "android.permission.USE_FINGERPRINT",
  "com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE",
  "com.sec.android.provider.badge.permission.READ",
  "com.sec.android.provider.badge.permission.WRITE",
  "com.htc.launcher.permission.READ_SETTINGS",
  "com.htc.launcher.permission.UPDATE_SHORTCUT",
  "com.sonyericsson.home.permission.BROADCAST_BADGE",
  "com.sonymobile.home.permission.PROVIDER_INSERT_BADGE",
  "com.anddoes.launcher.permission.UPDATE_COUNT",
  "com.majeur.launcher.permission.UPDATE_BADGE",
  "com.huawei.android.launcher.permission.CHANGE_BADGE",
  "com.huawei.android.launcher.permission.READ_SETTINGS",
  "com.huawei.android.launcher.permission.WRITE_SETTINGS",
  "android.permission.READ_APP_BADGE",
  "com.oppo.launcher.permission.READ_SETTINGS",
  "com.oppo.launcher.permission.WRITE_SETTINGS",
  "me.everything.badger.permission.BADGE_COUNT_READ",
  "me.everything.badger.permission.BADGE_COUNT_WRITE"
],SERVICE='com.google.android.gms.auth.api.signin.RevocationBoundService';
const LOCAL={route:'local',scope:'pr47-reset-only'},SHA='a'.repeat(40);
function measured(){return {...Object.fromEntries(ACCEPTANCE_ARTIFACT_KEYS.map(k=>[k,'b'.repeat(64)])),bundleBytes:200};}
function fixture(){const x={manifest:{$:{package:'com.tanik'},'uses-permission':[{$:{'android:name':'android.permission.INTERNET'}}],application:[{$:{'android:name':'.MainApplication','android:label':'@string/app_name','android:allowBackup':'false','android:debuggable':'true','android:fullBackupContent':'@xml/tanik_qa_backup_rules','android:dataExtractionRules':'@xml/tanik_qa_data_extraction_rules'},'meta-data':[{$:{'android:name':'expo.modules.updates.ENABLED','android:value':'false'}},{$:{'android:name':'expo.modules.updates.EXPO_UPDATES_CHECK_ON_LAUNCH','android:value':'NEVER'}}],activity:[{$:{'android:name':'.MainActivity','android:exported':'true'},'intent-filter':[{action:[{$:{'android:name':'android.intent.action.MAIN'}}],category:[{$:{'android:name':'android.intent.category.LAUNCHER'}}]},{data:[{$:{'android:scheme':'tanik'}}]}]}],service:[{$:{'android:name':'local.Private','android:exported':'false'}}]}]}};blockQaLocalNetwork(x);return x;}
function tree(tag,value){return {tag,attrs:value.$??{},children:Object.entries(value).filter(([k])=>k!=='$'&&k!=='_').flatMap(([k,a])=>a.filter(n=>n.$?.['tools:node']!=='remove').map(n=>tree(k,n)))};}
const DEBUG_TEMPLATE=`<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW"/>

    <application android:usesCleartextTraffic="true" tools:targetApi="28" tools:ignore="GoogleAppIndexingWarning" tools:replace="android:usesCleartextTraffic" />
</manifest>
`;
test('scope default is standard hosted and does not mutate the main manifest',()=>{
  assert.deepEqual(acceptanceContext(),{route:'hosted',scope:'standard'});
  const x=fixture(),before=structuredClone(x);
  verifyAcceptanceProjection(x,acceptanceContext());
  assert.deepEqual(x,before);
});
test('pinned Debug overlay excludes only SDK 58 contributors in standard QA and never relabels Reset-only',()=>{
  const overlay=qaDebugManifest(DEBUG_TEMPLATE,acceptanceContext());
  verifyQaDebugManifest(overlay,{route:'local',scope:'standard'});
  assert.deepEqual([...overlay.matchAll(/<uses-permission android:name="([^"]+)" tools:node="remove"/g)].map(m=>m[1]),NAMES);
  assert.ok(overlay.includes('<service android:name="'+SERVICE+'" tools:node="remove"/>'));
  assert.equal(qaDebugManifest(DEBUG_TEMPLATE,LOCAL),DEBUG_TEMPLATE);
  verifyQaDebugManifest(DEBUG_TEMPLATE,LOCAL);
  assert.throws(()=>verifyQaDebugManifest(overlay,LOCAL));
  assert.throws(()=>verifyQaDebugManifest(DEBUG_TEMPLATE,acceptanceContext()));
  for(const text of [overlay.replace(NAMES[0],'other'),overlay.replace(SERVICE,'other'),
    overlay.replace('remove','replace'),overlay.replace('usesCleartextTraffic','other'),
    overlay.replace('tools:node','tools:selector="other" tools:node')]){
    assert.throws(()=>verifyQaDebugManifest(text,acceptanceContext()));
  }
  assert.throws(()=>qaDebugManifest(DEBUG_TEMPLATE+' ',acceptanceContext()));
});
test('standard SDK merger report must bind every removal to one measured contributor',()=>{
  const root=join('synthetic','qa');
  const overlay=join(root,'android/app/src/debug/AndroidManifest.xml');
  const dependencies=['androidx.biometric:biometric:1.1.0','androidx.biometric:biometric:1.1.0',
    'com.android.installreferrer:installreferrer:2.2',...Array(16).fill('me.leolin:ShortcutBadger:1.1.22'),
    'com.google.android.gms:play-services-auth:22.0.0'];
  const report=[...NAMES,SERVICE].map((name,i)=>[
    (name===SERVICE?'service#':'uses-permission#')+name,'ADDED from '+overlay+':12:1-34',
    'REJECTED from ['+dependencies[i]+'] /cache/AndroidManifest.xml:1','\ttools:node',
  ].join('\n')).join('\n');
  verifyStandardMergerReport(report,root);
  for(const changed of [report.replace('22.0.0','22.0.1'),report.replace(overlay,'other'),
    report.replace('REJECTED','MERGED'),report.replace(NAMES[5],'unused'),report+'\n'+report,
    report.replace('\ttools:node','REJECTED from [unexpected]\n\ttools:node')]){
    assert.throws(()=>verifyStandardMergerReport(changed,root));
  }
});
test('standard main rejects app-owned deferred declarations and Reset-only projections',()=>{
  for(const edit of [
    x=>x.manifest['uses-permission'].push({$:{'android:name':NAMES[0]}}),
    x=>x.manifest.application[0].service.push({$:{'android:name':SERVICE}}),
    x=>x.manifest['uses-permission-sdk-23']=[{$:{'android:name':NAMES[0]}}],
    x=>blockResetOnlyQaDeferredSurfaces(x,LOCAL.scope),
  ]) {
    const x=fixture();edit(x);const before=structuredClone(x);
    assert.throws(()=>verifyAcceptanceProjection(x,acceptanceContext()));
    assert.deepEqual(x,before);
  }
});
for(const scope of ['',null,'all','pr47-reset-only ','STANDARD',[],{},false])test('reject malformed scope '+JSON.stringify(scope),()=>{assert.throws(()=>acceptanceContext({route:'local',scope}));});
test('scope requires local explicit selection and rejects conflicts and extra fields',()=>{assert.throws(()=>acceptanceContext(undefined,'pr47-reset-only'));assert.throws(()=>acceptanceContext(LOCAL,''));assert.throws(()=>acceptanceContext(LOCAL,'standard'));assert.throws(()=>acceptanceContext({...LOCAL,extra:true}));assert.deepEqual(acceptanceContext(LOCAL,'pr47-reset-only'),LOCAL);});
test('projection has exact 19 targets, exact service, idempotency and unrelated preservation',()=>{const x=fixture(),privateBefore=structuredClone(x.manifest.application[0].service[0]);blockResetOnlyQaDeferredSurfaces(x,LOCAL.scope);const targets=x.manifest['uses-permission'].filter(n=>NAMES.includes(n.$['android:name']));assert.deepEqual(targets.map(n=>n.$['android:name']).sort(),[...NAMES].sort());for(const n of targets)assert.deepEqual(n,{$:{'android:name':n.$['android:name'],'tools:node':'remove'}});assert.deepEqual(x.manifest.application[0].service[0],privateBefore);assert.deepEqual(x.manifest.application[0].service[1],{$:{'android:name':SERVICE,'tools:node':'remove'}});const first=structuredClone(x);blockResetOnlyQaDeferredSurfaces(x,LOCAL.scope);assert.deepEqual(x,first);verifyResetOnlyQaDeferredSurfaces(x);assert.throws(()=>verifyAcceptanceProjection(x,acceptanceContext()));});
test('preexisting canonical markers accepted; missing marker readback rejected',()=>{const x=fixture();x.manifest['uses-permission'].push({$:{'android:name':NAMES[0],'tools:node':'remove'}});x.manifest.application[0].service.push({$:{'android:name':SERVICE,'tools:node':'remove'}});blockResetOnlyQaDeferredSurfaces(x,LOCAL.scope);verifyResetOnlyQaDeferredSurfaces(x);x.manifest['uses-permission'].pop();assert.throws(()=>verifyResetOnlyQaDeferredSurfaces(x));});
for(const tag of ['uses-permission-sdk-23','uses-permission-sdk-28'])test('reject target SDK declaration '+tag,()=>{const x=fixture();x.manifest[tag]=[{$:{'android:name':NAMES[0]}}];const copy=structuredClone(x);assert.throws(()=>blockResetOnlyQaDeferredSurfaces(x,LOCAL.scope));assert.deepEqual(x,copy);});
for(const edit of [x=>x.manifest['uses-permission']={},x=>x.manifest['uses-permission-sdk-23']='bad',x=>x.manifest.application[0].service={},x=>x.manifest.application[0].service=[null],x=>x.manifest['uses-permission-sdk-oops']=[]])test('malformed declarations reject '+edit.toString(),()=>{const x=fixture();edit(x);assert.throws(()=>blockResetOnlyQaDeferredSurfaces(x,LOCAL.scope));});
for(const node of [{$:{'android:name':SERVICE}},{$:{'android:name':SERVICE,'tools:node':'replace'}},{$:{'android:name':SERVICE,'tools:node':'remove'},child:[]},{$:{'android:name':SERVICE,'tools:node':'remove','android:exported':'true'}}])test('reject app-owned or conflicting service '+JSON.stringify(node),()=>{const x=fixture();x.manifest.application[0].service.push(node);assert.throws(()=>blockResetOnlyQaDeferredSurfaces(x,LOCAL.scope));});
test('duplicates and unexpected permission attrs reject',()=>{for(const edit of [x=>x.manifest['uses-permission'].push({$:{'android:name':NAMES[0]}},{$:{'android:name':NAMES[0]}}),x=>x.manifest['uses-permission'].push({$:{'android:name':NAMES[0],'tools:node':'replace'}}),x=>x.manifest.application[0].service.push({$:{'android:name':SERVICE,'tools:node':'remove'}},{$:{'android:name':SERVICE,'tools:node':'remove'}})]){const x=fixture();edit(x);assert.throws(()=>blockResetOnlyQaDeferredSurfaces(x,LOCAL.scope));}});
test('canonical verifier accepts fixture materialized projection and rejects unexpected surfaces',()=>{const x=fixture();blockResetOnlyQaDeferredSurfaces(x,LOCAL.scope);const actual=tree('manifest',x.manifest);assert.deepEqual(verifyManifest(actual,true).permissions,['android.permission.INTERNET']);const bad=structuredClone(actual);bad.children.push({tag:'uses-permission',attrs:{'android:name':'android.permission.READ_SMS'},children:[]});assert.throws(()=>verifyManifest(bad,true));actual.children.find(x=>x.tag==='application').children.push({tag:'service',attrs:{'android:name':'unexpected.Exported','android:exported':'true'},children:[]});assert.throws(()=>verifyManifest(actual,true));});
test('scope binding rejects missing, stale, source, artifacts and extra field tampering',()=>{const a=measured(),b=bindAcceptance(LOCAL,SHA,a);verifyMeasuredAcceptance(b,LOCAL,SHA,a);for(const v of [undefined,{...b,sourceSha:'c'.repeat(40)},{...b,acceptanceScope:'standard'},{...b,extra:true},{...b,sha256:'c'.repeat(64)}])assert.throws(()=>verifyMeasuredAcceptance(v,LOCAL,SHA,a));assert.throws(()=>verifyMeasuredAcceptance(b,LOCAL,SHA,{...a,manifestSha256:'c'.repeat(64)}));assert.throws(()=>validateAcceptance(b,acceptanceContext(),SHA));});
test('compile preparation independently validates expected scope and measured hashes',()=>{const a=measured(),e={...a,sourceSha:SHA,applicationId:'com.tanik',label:'Tanik',mode:'embedded-development-synthetic-only',apkBuilt:false,deviceAccepted:false,acceptance:bindAcceptance(LOCAL,SHA,a)};verifyPreparation(e,SHA,a,LOCAL);assert.throws(()=>verifyPreparation(e,SHA,a));assert.throws(()=>verifyPreparation({...e,acceptance:undefined},SHA,a,LOCAL));});
test('final contract rejects missing/mismatched binding before artifact checks and hosted staging rejects local',()=>{const a=measured(),b=bindAcceptance(LOCAL,SHA,a);assert.throws(()=>verifyCompileEvidence({acceptance:undefined},{acceptance:b},{sourceSha:SHA},{},LOCAL),/scope mismatch/);assert.throws(()=>verifyCompileEvidence({acceptance:b},{acceptance:undefined},{sourceSha:SHA},{},LOCAL));assert.throws(()=>publicBuildInfo({acceptance:b},{acceptance:b},{sourceSha:SHA},{}));});
test('final local compile evidence passes only explicit matching expected scope',()=>{const a=measured(),binding=bindAcceptance(LOCAL,SHA,a),actual={apkSha256:'e'.repeat(64),apkBytes:1000,bundleSha256:a.bundleSha256,bundleBytes:a.bundleBytes,signedGradleSha256:'f'.repeat(64)},common={sourceSha:SHA,applicationId:'com.tanik',label:'Tanik',mode:'embedded-development-synthetic-only',deviceAccepted:false,bundleSha256:a.bundleSha256,acceptance:binding};const prep={...common,bundleBytes:200,apkBuilt:false},build={...common,abi:'arm64-v8a,x86_64',variant:'debug',signingMode:'ephemeral-debug',apkName:'app-debug.apk',apkBuilt:true,fullIntegrityAccepted:false,versionCode:1,versionName:'0.1.0',certificateSha256:'c'.repeat(64),apkSha256:actual.apkSha256,apkBytes:actual.apkBytes,signedGradleSha256:actual.signedGradleSha256};verifyCompileEvidence(build,prep,{sourceSha:SHA},actual,LOCAL);assert.throws(()=>verifyCompileEvidence(build,prep,{sourceSha:SHA},actual));assert.throws(()=>verifyCompileEvidence(build,prep,{sourceSha:'c'.repeat(40)},actual,LOCAL));assert.throws(()=>verifyCompileEvidence({...build,acceptance:{...binding,sha256:'0'.repeat(64)}},prep,{sourceSha:SHA},actual,LOCAL));});
test('permission child nodes, duplicate canonical removals and malformed service attrs reject',()=>{for(const edit of [x=>x.manifest['uses-permission'].push({$:{'android:name':NAMES[0]},child:[]}),x=>x.manifest['uses-permission'].push({$:{'android:name':NAMES[0],'tools:node':'remove'}},{$:{'android:name':NAMES[0],'tools:node':'remove'}}),x=>x.manifest['uses-permission']=[{}],x=>x.manifest.application[0].service=[{$:[]}],x=>x.manifest['uses-permission-sdk-23']=[{$:{'android:name':NAMES[0],'tools:node':'remove'}}]]){const x=fixture();edit(x);assert.throws(()=>blockResetOnlyQaDeferredSurfaces(x,LOCAL.scope));}});
test('supported SDK-specific baseline declaration preserved and unexpected SDK permission still canonical-fails',()=>{const x=fixture();x.manifest['uses-permission-sdk-23']=[{$:{'android:name':'android.permission.INTERNET'}}];const original=structuredClone(x.manifest['uses-permission-sdk-23']);blockResetOnlyQaDeferredSurfaces(x,LOCAL.scope);assert.deepEqual(x.manifest['uses-permission-sdk-23'],original);const y=tree('manifest',x.manifest);verifyManifest(y,true);y.children.push({tag:'uses-permission-sdk-23',attrs:{'android:name':'android.permission.READ_SMS'},children:[]});assert.throws(()=>verifyManifest(y,true));});
test('missing service and permission names fail closed',()=>{for(const edit of [x=>x.manifest.application[0].service=[{$:{}}],x=>x.manifest['uses-permission']=[{$:{}}],x=>x.manifest.application[0].service=[{$:{'android:name':'  '}}]]){const x=fixture();edit(x);assert.throws(()=>blockResetOnlyQaDeferredSurfaces(x,LOCAL.scope));}});
test('acceptance identity and artifact hashes reject newline suffixes',()=>{assert.throws(()=>bindAcceptance(LOCAL,SHA+'\n',measured()));assert.throws(()=>bindAcceptance(LOCAL,SHA,{...measured(),manifestSha256:'b'.repeat(64)+'\n'}));});
