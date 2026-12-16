const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const { selectEntry } = require('./metro-entry.cjs');
const url = '/node_modules/expo-router/entry.bundle?platform=android&dev=true';
const enabled = { TANIK_DBR07C_PRIVATE:'1', EXPO_PUBLIC_TANIK_DBR07C_PRIVATE:'1' };
test('Metro route requires both flags, Android and explicit dev=true', () => {
  assert.match(selectEntry(url, enabled), /private-acceptance\/entry.bundle/);
  for (const env of [{}, {TANIK_DBR07C_PRIVATE:'1'}, { ...enabled, NODE_ENV:'production' }]) assert.equal(selectEntry(url,env),url);
  for (const u of [url.replace('dev=true','dev=false'),url.replace('android','ios'),url.replace('&dev=true',''),'/other.bundle?platform=android&dev=true']) assert.equal(selectEntry(u,enabled),u);
});
const code = ts.transpileModule(fs.readFileSync(__dirname+'/runner.ts','utf8'), {compilerOptions:{esModuleInterop:true,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function harness(options={}) {
  let opened=0;
  const facts={version:1,development:true,applicationId:'com.tanik',platform:'android',nativeClientId:'335172208695-7n63krdhf85vrqlml9pogkt03naea6l1.apps.googleusercontent.com',audience:'335172208695-0uvkeflqk4g8rc9mrfsi41vdrt5rj45q.apps.googleusercontent.com'};
  const context={ exports:{}, __DEV__:options.dev!==false, process:{env:{EXPO_PUBLIC_TANIK_DBR07C_PRIVATE:options.optOut?'0':'1'}}, performance,
    require(name) {
      if(name==='expo-constants') return {__esModule:true,default:{executionEnvironment:options.go?'storeClient':'bare'}};
      if(name==='react-native') return {Platform:{OS:'android'},AppState:{currentState:options.background?'background':'active'}};
      if(name==='expo-modules-core') return {requireNativeModule:()=>({facts:()=>options.badFacts?null:facts})};
      if(name.endsWith('v10-runtime-admission')) return {resolveV10RuntimeAdmission:()=>options.denied?null:{kind:'development'}};
      if(name.endsWith('native-v10-account-candidate')) return {getNativeV10DevelopmentOwner:()=>({backupUnavailableReason:()=>null})};
      if(name.endsWith('account-storage-startup')) return {getAccountStorageStartup:()=>({getSnapshot:()=>options.notReady?'running':'settled'})};
      if(name.endsWith('native-google-acceptance')) return {openGoogleDriveAcceptance:async()=>{opened++;if(options.secretError)throw Error('SECRET_FIXTURE_MUST_NOT_ESCAPE');return {inventory:async()=>[{private:'fixture'}],close:async()=>{}};}};
      throw Error('Unexpected import '+name);
    }};
  vm.runInNewContext(code,context);context.exports.registerPrivateAcceptance();
  return {api:context.__TK_DBR07C_PRIVATE__, opened:()=>opened};
}
const request={syntheticData:true,providerAcceptanceAuthorized:true,verifiedApkSha256:'feb8953f2be407637a87919bf6ba49a223cf18c95fc019a0b8ac0157a5c40dcd',androidBackupExclusionVerified:true,installation:'unknown'};
test('production, Expo Go, and no opt-in do not register or open',()=>{for(const o of [{dev:false},{go:true},{optOut:true}]){const h=harness(o);assert.equal(h.api,undefined);assert.equal(h.opened(),0);}});
test('registration is inert; wrong provenance cannot open',async()=>{const h=harness();assert.equal(h.opened(),0);await assert.rejects(h.api.open({...request,verifiedApkSha256:'wrong'}),/ADMISSION_DENIED/);assert.equal(h.opened(),0);});
test('background, unissued admission, bad binary and unready owner refuse controller invocation',async()=>{for(const o of [{background:true},{denied:true},{badFacts:true},{notReady:true}]){const h=harness(o);await assert.rejects(h.api.open(request),/DBR07C_/);assert.equal(h.opened(),0);}});
test('raw dependency errors are redacted',async()=>{const h=harness({secretError:true});await assert.rejects(h.api.open(request),e=>e.message==='DBR07C_OPEN_UNVERIFIED');});
test('inventory diagnostic strips provider records; closed session refuses further operations',async()=>{const h=harness();const session=await h.api.open(request);assert.equal((await session.inventory()).count,1);assert.deepEqual(Object.keys(await session.inventory()),['count']);await session.close();await assert.rejects(session.inventory(),/SESSION_UNAVAILABLE/);});
