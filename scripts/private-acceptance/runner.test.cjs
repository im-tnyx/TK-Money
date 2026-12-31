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
  let opened=0, prompts=0, controllerCalls=0, closes=0, connects=0;
  let state=options.background?'background':'active';
  let ownerReady=true;
  const ownerListeners=new Set(), diagnostics=[], reached=[];
  let revokeLease=()=>{};
  let diagnosticAttempts=0;
  const facts={version:1,development:true,applicationId:'com.tanik',platform:'android',nativeClientId:'335172208695-7n63krdhf85vrqlml9pogkt03naea6l1.apps.googleusercontent.com',audience:'335172208695-0uvkeflqk4g8rc9mrfsi41vdrt5rj45q.apps.googleusercontent.com'};
  const context={ exports:{}, __DEV__:options.dev!==false, process:{env:{EXPO_PUBLIC_TANIK_DBR07C_PRIVATE:options.optOut?'0':'1'}}, performance,
    console:{warn(...args){diagnosticAttempts++;if(options.diagnosticThrows)throw Error('SYNTHETIC_SECRET_MUST_NOT_ESCAPE');diagnostics.push(args);}},
    require(name) {
      if(name==='expo-constants') return {__esModule:true,default:{executionEnvironment:options.go?'storeClient':'bare'}};
      if(name==='react-native') return {Platform:{OS:'android'},AppState:{get currentState(){return state;}}};
      if(name==='expo') return {requireNativeModule:()=>({facts:()=>{reached.push('native_facts');if(options.nativeFactsThrows)throw Error('SYNTHETIC_SECRET_MUST_NOT_ESCAPE');return options.badFacts?null:facts;}})};
      if(name==='./credential-host') return {
        PrivateCredentialHost:()=>null,
        claimPrivateCredentialOwner:(check,subscribe,onRevoke)=>{reached.push('lease_claim');if(options.leaseThrows)throw Error('SYNTHETIC_SECRET_MUST_NOT_ESCAPE');let valid=true;
          const stop=subscribe(()=>{if(!ownerReady)revokeLease();});
          revokeLease=()=>{if(valid){valid=false;stop();onRevoke?.();}};
          return {active:()=>{
          if(!valid)return false;
          if(!ownerReady||!check()){revokeLease();return false;}
          return true;
        },revoke:revokeLease};},
        confirmRecoveryCode:async()=>{prompts++;return 'synthetic-confirmation';},
        readExternalCredential:async()=>{prompts++;return options.waitForCredential?options.waitForCredential:{kind:'recovery-code',code:'synthetic-external'};},
      };
      if(name.endsWith('v10-runtime-admission')) return {resolveV10RuntimeAdmission:()=>{reached.push('runtime_admission');if(options.runtimeThrows)throw Error('SYNTHETIC_SECRET_MUST_NOT_ESCAPE');return options.denied?null:{kind:'development'};}};
      if(name.endsWith('native-v10-account-candidate')) return {getNativeV10DevelopmentOwner:()=>{reached.push('owner_acquire');if(options.ownerThrows)throw Error('SYNTHETIC_SECRET_MUST_NOT_ESCAPE');return ({
        backupUnavailableReason:()=>ownerReady?null:'unavailable',
        subscribe:listener=>{ownerListeners.add(listener);return ()=>ownerListeners.delete(listener);}});}};
      if(name.endsWith('account-storage-startup')) return {getAccountStorageStartup:()=>{reached.push('startup_snapshot');if(options.startupThrows)throw Error('SYNTHETIC_SECRET_MUST_NOT_ESCAPE');return ({
        getSnapshot:()=>options.notReady?'running':'settled',subscribe:()=>()=>{}});}};
      if(name.endsWith('native-google-acceptance')) return {openGoogleDriveAcceptance:async input=>{reached.push('controller_open');opened++;
        for(const event of options.controllerEvents??[])input.privateDiagnostic(...event);
        if(options.secretError)throw Error('SECRET_FIXTURE_MUST_NOT_ESCAPE');return {
        inventory:async()=>{if(options.waitForInventory)await options.waitForInventory;return [{private:'fixture'}];},
        close:async()=>{closes++;},connect:async()=>{connects++;},
        enroll:async(_mode,confirm)=>{controllerCalls++;await confirm('synthetic-issued-code');return {custody:'ready'};},
        localPayloadDigest:async(_id,credential)=>{controllerCalls++;return credential.kind;},
        recover:async(_id,credential)=>{controllerCalls++;return {verified:credential.kind==='recovery-code'};},
      };}};
      throw Error('Unexpected import '+name);
    }};
  vm.runInNewContext(code,context);context.exports.registerPrivateAcceptance();
  return {api:context.__TK_DBR07C_PRIVATE__, host:context.__TK_DBR07C_PRIVATE_HOST__, opened:()=>opened, prompts:()=>prompts,
    diagnostics:()=>diagnostics,diagnosticAttempts:()=>diagnosticAttempts,reached:()=>reached,
    controllerCalls:()=>controllerCalls, closes:()=>closes, connects:()=>connects,
    setState:next=>{state=next;if(next!=='active')revokeLease();},setOwnerReady:next=>{
      ownerReady=next;for(const listener of ownerListeners)listener();}};
}
const request={syntheticData:true,providerAcceptanceAuthorized:true,verifiedApkSha256:'7b1e59809e5cc638ddc91fb3da7996be5689092cd5c27603889f90fd66bb85be',androidBackupExclusionVerified:true,installation:'unknown'};
test('production, Expo Go, and no opt-in do not register or open',()=>{for(const o of [{dev:false},{go:true},{optOut:true}]){const h=harness(o);assert.equal(h.api,undefined);assert.equal(h.host,undefined);assert.equal(h.opened(),0);assert.deepEqual(h.diagnostics(),[]);}});
test('registration is inert; stale, missing and wrong APK digests cannot open',async()=>{const h=harness();assert.equal(h.opened(),0);await assert.rejects(h.api.open(undefined),/ADMISSION_DENIED/);for(const digest of ['3251ba31d21932476a3cad80860200bc1bd637f93b872d641b7917d2418d42b8','feb8953f2be407637a87919bf6ba49a223cf18c95fc019a0b8ac0157a5c40dcd','0'.repeat(64),'wrong',undefined]) await assert.rejects(h.api.open({...request,verifiedApkSha256:digest}),/ADMISSION_DENIED/);assert.equal(h.opened(),0);});
test('background, unissued admission, bad binary and unready owner refuse controller invocation',async()=>{for(const o of [{background:true},{denied:true},{badFacts:true},{notReady:true}]){const h=harness(o);await assert.rejects(h.api.open(request),/DBR07C_/);assert.equal(h.opened(),0);}});
test('raw dependency errors are redacted',async()=>{const h=harness({secretError:true});await assert.rejects(h.api.open(request),e=>e.message==='DBR07C_OPEN_UNVERIFIED');});
test('private stage receipt identifies each failing boundary without leaking dependency errors',async()=>{
  const cases=[
    [{nativeFactsThrows:true},'native_facts'],[{runtimeThrows:true},'runtime_admission'],
    [{ownerThrows:true},'owner_acquire'],[{startupThrows:true},'startup_snapshot'],
    [{secretError:true},'controller_open'],[{leaseThrows:true},'lease_claim'],
  ];
  for(const [options,stage] of cases){
    const h=harness(options);
    await assert.rejects(h.api.open(request),e=>e.message==='DBR07C_OPEN_UNVERIFIED');
    assert.deepEqual(h.diagnostics(),[[`DBR07C_OPEN_STAGE=${stage}`]]);
    assert.equal(h.diagnosticAttempts(),1);
    assert.equal(JSON.stringify(h.diagnostics()).includes('SECRET'),false);
    await assert.rejects(h.api.open(request),e=>e.message==='DBR07C_ADMISSION_DENIED');
    assert.equal(h.diagnosticAttempts(),1);
  }
});
test('successful synthetic admission reaches stages in order and emits no failure receipt',async()=>{
  const h=harness(),session=await h.api.open(request);
  assert.deepEqual(h.reached(),['native_facts','runtime_admission','owner_acquire','startup_snapshot','controller_open','lease_claim']);
  assert.deepEqual(h.diagnostics(),[]);await session.close();
});
test('import probe and owner open guards stay independent',async()=>{
  const h=harness();
  assert.equal(await h.api.probeRuntimeImports(),'DBR07C_IMPORT_PROBE_PASS');
  assert.equal(h.opened(),0);
  const session=await h.api.open(request);
  assert.equal(h.opened(),1);
  await session.close();
  assert.equal(await h.api.probeRuntimeImports(),'DBR07C_IMPORT_PROBE_UNAVAILABLE');
  await assert.rejects(h.api.open(request),e=>e.message==='DBR07C_ADMISSION_DENIED');
});
test('private controller receipts allow only fixed stage and outcome strings',async()=>{
  const events=[['controller_request','reached'],['controller_request','completed'],
    ['candidate_open','reached'],['candidate_runtime_imports','reached'],
    ['candidate_react_native_import','reached'],['candidate_react_native_import','completed'],
    ['candidate_react_native_exports','reached'],['candidate_react_native_exports','completed'],
    ['candidate_expo_constants_import','reached'],['candidate_expo_constants_import','exception'],
    ['candidate_runtime_imports','exception'],['candidate_backup_directory','exception'],
    ['arbitrary-secret','exception'],['candidate_open','SYNTHETIC_SECRET'],
    ['sdk_native_facts','rejected']];
  const h=harness({controllerEvents:events,secretError:true});
  await assert.rejects(h.api.open(request),e=>e.message==='DBR07C_OPEN_UNVERIFIED');
  assert.deepEqual(h.diagnostics(),[
    ['DBR07C_CONTROLLER_STAGE=controller_request:reached'],
    ['DBR07C_CONTROLLER_STAGE=controller_request:completed'],
    ['DBR07C_CONTROLLER_STAGE=candidate_open:reached'],
    ['DBR07C_CONTROLLER_STAGE=candidate_runtime_imports:reached'],
    ['DBR07C_CONTROLLER_STAGE=candidate_react_native_import:reached'],
    ['DBR07C_CONTROLLER_STAGE=candidate_react_native_import:completed'],
    ['DBR07C_CONTROLLER_STAGE=candidate_react_native_exports:reached'],
    ['DBR07C_CONTROLLER_STAGE=candidate_react_native_exports:completed'],
    ['DBR07C_CONTROLLER_STAGE=candidate_expo_constants_import:reached'],
    ['DBR07C_CONTROLLER_STAGE=candidate_expo_constants_import:exception'],
    ['DBR07C_CONTROLLER_STAGE=candidate_runtime_imports:exception'],
    ['DBR07C_CONTROLLER_STAGE=candidate_backup_directory:exception'],
    ['DBR07C_CONTROLLER_STAGE=sdk_native_facts:rejected'],
    ['DBR07C_OPEN_STAGE=controller_open'],
  ]);
  assert.equal(JSON.stringify(h.diagnostics()).includes('SECRET'),false);
  await assert.rejects(h.api.open(request),e=>e.message==='DBR07C_ADMISSION_DENIED');
  assert.equal(h.opened(),1);
});
test('runner forwards all four fixed original-callsite substages without raw values',async()=>{
  const stages=['candidate_react_native_import','candidate_react_native_exports',
    'candidate_expo_constants_import','candidate_expo_constants_default'];
  const events=stages.flatMap(stage=>[[stage,'reached'],[stage,'completed']]);
  events.push(['candidate_expo_constants_default','SYNTHETIC_SECRET'],['unknown_import','exception']);
  const h=harness({controllerEvents:events,secretError:true});
  await assert.rejects(h.api.open(request),e=>e.message==='DBR07C_OPEN_UNVERIFIED');
  assert.deepEqual(h.diagnostics().slice(0,8),stages.flatMap(stage=>[
    [`DBR07C_CONTROLLER_STAGE=${stage}:reached`],
    [`DBR07C_CONTROLLER_STAGE=${stage}:completed`],
  ]));
  assert.equal(h.diagnostics().length,9);
  assert.equal(JSON.stringify(h.diagnostics()).includes('SYNTHETIC_SECRET'),false);
});
test('controller diagnostic logging failure cannot change a successful admission or one-shot lease',async()=>{
  const h=harness({controllerEvents:[['candidate_open','reached'],['candidate_open','completed']],diagnosticThrows:true});
  const session=await h.api.open(request);
  assert.equal(h.opened(),1);assert.deepEqual(h.diagnostics(),[]);
  await session.close();
  await assert.rejects(h.api.open(request),e=>e.message==='DBR07C_ADMISSION_DENIED');
});
test('precheck rejection emits no diagnostic and logging failure preserves one-shot denial',async()=>{
  const h=harness({background:true});
  await assert.rejects(h.api.open(request),e=>e.message==='DBR07C_UNAVAILABLE');
  assert.equal(h.diagnosticAttempts(),0);assert.deepEqual(h.diagnostics(),[]);
  const failed=harness({badFacts:true,diagnosticThrows:true});
  await assert.rejects(failed.api.open(request),e=>e.message==='DBR07C_OPEN_UNVERIFIED');
  assert.equal(failed.diagnosticAttempts(),1);assert.deepEqual(failed.diagnostics(),[]);
  await assert.rejects(failed.api.open(request),e=>e.message==='DBR07C_ADMISSION_DENIED');
  assert.equal(failed.diagnosticAttempts(),1);
});
test('inventory diagnostic strips provider records; closed session refuses further operations',async()=>{const h=harness();const session=await h.api.open(request);assert.equal((await session.inventory()).count,1);assert.deepEqual(Object.keys(await session.inventory()),['count']);await session.close();await assert.rejects(session.inventory(),/SESSION_UNAVAILABLE/);});
test('owner loss waits for in-flight work and disposes owned controller exactly once',async()=>{
  let release;
  const waitForInventory=new Promise(resolve=>{release=resolve;});
  const h=harness({waitForInventory}),session=await h.api.open(request);
  const rejected=assert.rejects(session.inventory(),/OPERATION_UNVERIFIED/);
  h.setOwnerReady(false);
  const closed=session.close(),duplicate=session.close();
  assert.equal(h.closes(),0);
  await assert.rejects(session.inventory(),/SESSION_UNAVAILABLE/);
  release();await rejected;await Promise.all([closed,duplicate]);
  h.setOwnerReady(true);
  await assert.rejects(session.inventory(),/SESSION_UNAVAILABLE/);
  assert.equal(h.closes(),1);
});
test('admission failure after controller creation disposes it once',async()=>{
  const h=harness({leaseThrows:true});
  await assert.rejects(h.api.open(request),/OPEN_UNVERIFIED/);
  assert.equal(h.closes(),1);
});
test('Android consent remains blocked and foreground return cannot restore a revoked session',async()=>{
  const h=harness(),session=await h.api.open(request);
  await assert.rejects(session.connect(),/PRIVATE_CONSENT_UNAVAILABLE/);
  h.setState('inactive');h.setState('active');
  await assert.rejects(session.connect(),/SESSION_UNAVAILABLE/);
  await session.close();
  assert.equal(h.closes(),1);
  assert.equal(h.connects(),0);
});
test('global API refuses raw callbacks and credential arguments before a prompt',async()=>{
  const h=harness(), session=await h.api.open(request);
  for(const invoke of [()=>session.enrollOff(()=>{}),()=>session.localPayloadDigest('id',{kind:'password',password:'synthetic'}),
    ()=>session.recover('remote','digest',{kind:'recovery-code',code:'synthetic'})])
    assert.throws(invoke,e=>e.message==='DBR07C_CREDENTIAL_INPUT_DENIED');
  assert.equal(h.prompts(),0);assert.equal(h.controllerCalls(),0);
  assert.equal((await session.enrollOff()).ready,true);
  assert.equal(await session.localPayloadDigest('id'),'recovery-code');
  assert.equal((await session.recover('remote','digest')).verified,true);
  assert.equal(h.prompts(),3);
});
test('pending private input blocks concurrent operations; background result is redacted',async()=>{
  let release;const held=new Promise(resolve=>{release=resolve;});
  const h=harness({waitForCredential:held}), session=await h.api.open(request);
  const first=session.localPayloadDigest('id');
  await assert.rejects(session.recover('remote','digest'),/DBR07C_SESSION_UNAVAILABLE/);
  h.setState('background');release({kind:'recovery-code',code:'synthetic'});
  await assert.rejects(first,e=>e.message==='DBR07C_OPERATION_UNVERIFIED');
  assert.equal(h.controllerCalls(),0);
});
test('live owner loss rejects a pending credential and cannot resume the stale session',async()=>{
  let release;const held=new Promise(resolve=>{release=resolve;});
  const h=harness({waitForCredential:held}), session=await h.api.open(request);
  const first=session.localPayloadDigest('id');h.setOwnerReady(false);
  release({kind:'recovery-code',code:'synthetic'});
  await assert.rejects(first,e=>e.message==='DBR07C_OPERATION_UNVERIFIED');
  h.setOwnerReady(true);
  await assert.rejects(session.inventory(),/DBR07C_SESSION_UNAVAILABLE/);
  assert.equal(h.controllerCalls(),0);
});

const promptCode=ts.transpileModule(fs.readFileSync(__dirname+'/credential-host.tsx','utf8'),
  {compilerOptions:{esModuleInterop:true,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText;
function promptHarness(options={}) {
  let cleanup, effectMounted=false, state='active', change, nextTimer=0, logCount=0, ownerReady=true;
  let ownerChange;
  const alerts=[],timers=new Map(),guards=new Map();
  const context={exports:{},__DEV__:options.dev!==false,process:{env:{EXPO_PUBLIC_TANIK_DBR07C_PRIVATE:options.optOut?'0':'1'}},
    __TK_DBR07C_PRIVATE__:options.noMarker?undefined:{marker:options.badMarker?'unissued':'TK_DBR07C_PRIVATE_RUNNER_V1'},
    setTimeout(fn){const id=++nextTimer;timers.set(id,fn);return id;},clearTimeout(id){timers.delete(id);},
    setInterval(fn){const id=++nextTimer;guards.set(id,fn);return id;},clearInterval(id){guards.delete(id);},
    console:{log(){logCount++;},warn(){logCount++;},error(){logCount++;}},
    require(name) {
      if(name==='react')return {useEffect(fn){if(!effectMounted){cleanup=fn();effectMounted=true;}},
        useCallback(fn){return fn;},useSyncExternalStore(_subscribe,snapshot){return snapshot();}};
      if(name==='react/jsx-runtime')return {jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};
      if(name==='expo-constants')return {__esModule:true,default:{executionEnvironment:options.go?'storeClient':'bare'}};
      if(name==='react-native')return {
        Alert:{alert(title,message,buttons){alerts.push({title,message,buttons});}},
        AppState:{get currentState(){return state;},addEventListener(_event,callback){change=callback;return {remove(){change=undefined;}};}},
        Platform:{OS:options.platform||'android'},Modal:'Modal',View:'View',Text:'Text',TextInput:'TextInput',Pressable:'Pressable'};
      throw Error('Unexpected import '+name);
    }};
  vm.runInNewContext(promptCode,context);
  function host(){return context.exports.PrivateCredentialHost();}
  if(!options.unmounted)host();
  if(!options.noOwner)context.exports.claimPrivateCredentialOwner(()=>{
    if(options.owner)return !options.owner.backupUnavailableReason();
    if(options.throwOwner)throw Error('SYNTHETIC_SECRET_MUST_NOT_ESCAPE');
    return ownerReady;
  },listener=>{if(options.subscribeThrows)throw Error('SYNTHETIC_SECRET_MUST_NOT_ESCAPE');
    if(options.owner)return options.owner.subscribe(listener);
    ownerChange=listener;return ()=>{ownerChange=undefined;
      if(options.unsubscribeThrows)throw Error('SYNTHETIC_SECRET_MUST_NOT_ESCAPE');};});
  return {api:context.exports,host,alerts,logs:()=>logCount,unmount:()=>cleanup?.(),
    background:()=>{state='background';change?.('background');},expire:()=>{for(const fn of timers.values())fn();},
    invalidate:()=>{ownerReady=false;ownerChange?.();},restore:()=>{ownerReady=true;ownerChange?.();},checkGuard:()=>{for(const fn of guards.values())fn();},
    pendingTimers:()=>timers.size,pendingGuards:()=>guards.size,timerCallbacks:()=>[...timers.values()]};
}
function findNode(tree,type) {
  if(!tree||typeof tree!=='object')return null;
  if(tree.type===type)return tree;
  const children=tree.props?.children;
  for(const child of Array.isArray(children)?children:[children]){const found=findNode(child,type);if(found)return found;}
  return null;
}
const syntheticCode='TKR1-'+Array(9).fill('ABCDEF01').join('-');
function noticeView(h) {
  const tree=h.host(),input=findNode(tree,'TextInput');
  assert.ok(input);assert.equal(input.props.editable,false);
  const native={text:'',setNativeProps(value){this.text=value.text;}};
  input.props.ref(native);
  assert.equal(JSON.stringify(tree).includes(syntheticCode),false);
  const buttons=[];
  function visit(node){if(!node||typeof node!=='object')return;if(node.type==='Pressable')buttons.push(node.props.onPress);
    const children=node.props?.children;for(const child of Array.isArray(children)?children:[children])visit(child);}
  visit(tree);
  return {native,recorded:buttons[0],cancel:buttons[1],staleRef:input.props.ref};
}
test('private confirmation is one-shot and never enters React state or a diagnostic',async()=>{
  const h=promptHarness(),promise=h.api.confirmRecoveryCode(syntheticCode);
  assert.equal(h.alerts.length,0);
  const notice=noticeView(h);assert.equal(notice.native.text,syntheticCode);
  assert.throws(()=>h.api.readExternalCredential(),/DBR07C_CREDENTIAL_UNAVAILABLE/);
  notice.recorded();assert.equal(notice.native.text,'');
  const input=findNode(h.host(),'TextInput');
  assert.ok(input);assert.equal(input.props.secureTextEntry,true);assert.equal(input.props.value,undefined);
  assert.equal(input.props.autoComplete,'off');assert.equal(input.props.importantForAutofill,'no');
  input.props.onSubmitEditing({nativeEvent:{text:syntheticCode}});
  assert.equal(await promise,syntheticCode);assert.equal(h.host(),null);assert.equal(h.pendingTimers(),0);
  assert.equal(h.pendingGuards(),0);assert.equal(h.logs(),0);
});
test('visible recovery code clears on cancel, background, timeout, unmount and ownership loss',async()=>{
  for(const action of ['cancel','background','timeout','unmount','ownership']){
    const h=promptHarness(),promise=h.api.confirmRecoveryCode(syntheticCode);
    const notice=noticeView(h);assert.equal(notice.native.text,syntheticCode);
    if(action==='cancel')notice.cancel();
    if(action==='background')h.background();
    if(action==='timeout')h.expire();
    if(action==='unmount')h.unmount();
    if(action==='ownership'){h.invalidate();assert.equal(notice.native.text,'');h.checkGuard();}
    await assert.rejects(promise,e=>e.message==='DBR07C_CREDENTIAL_UNAVAILABLE');
    assert.equal(notice.native.text,'');assert.equal(h.host(),null);
    if(action==='ownership'){
      h.restore();assert.throws(()=>h.api.confirmRecoveryCode(syntheticCode),/DBR07C_CREDENTIAL_UNAVAILABLE/);
    }
    notice.recorded();notice.staleRef(null);
    assert.equal(h.pendingTimers(),0);assert.equal(h.pendingGuards(),0);assert.equal(h.logs(),0);
  }
});

test('actual SQLite owner closure revokes the visible notice without changing the runner marker',async()=>{
  require('tsx/cjs');
  const {fixture,driver}=require('../../tests/fixtures/data-backup-financial.ts');
  const {createV11DevelopmentAccountComposition}=require('../../src/platform/accounts/isolated-account-upgrade-orchestrator.ts');
  await fixture(async path=>{
    const owner=createV11DevelopmentAccountComposition(async()=>driver(path),async work=>work('INR'),()=>({
      reconcile:async accountId=>({status:'retry-required',accountId,reason:'observation',scheduled:0,cancelled:0}),
      requestPermission:async()=>({status:'retry-required'})}));
    try {
      assert.equal(await owner.initialize(),true);
      assert.equal(owner.backupUnavailableReason(),null);
      const h=promptHarness({owner}),promise=h.api.confirmRecoveryCode(syntheticCode);
      const rejected=assert.rejects(promise,/DBR07C_CREDENTIAL_UNAVAILABLE/);
      const notice=noticeView(h);assert.equal(notice.native.text,syntheticCode);
      await owner.close();
      assert.notEqual(owner.backupUnavailableReason(),null);
      assert.equal(notice.native.text,'');assert.equal(h.host(),null);
      await rejected;
      notice.recorded();notice.staleRef(null);
      assert.throws(()=>h.api.confirmRecoveryCode(syntheticCode),/DBR07C_CREDENTIAL_UNAVAILABLE/);
      assert.equal(h.pendingTimers(),0);assert.equal(h.pendingGuards(),0);
    } finally {await owner.close();}
  });
});
test('late native notice mount and stale session ref never present a recovery code',async()=>{
  const h=promptHarness(),first=h.api.confirmRecoveryCode(syntheticCode);
  const late=findNode(h.host(),'TextInput').props.ref;
  h.background();await assert.rejects(first,/DBR07C_CREDENTIAL_UNAVAILABLE/);
  const native={text:'',setNativeProps(value){this.text=value.text;}};
  late(native);assert.equal(native.text,'');assert.equal(h.host(),null);
  assert.equal(h.pendingTimers(),0);assert.equal(h.pendingGuards(),0);
});
test('owner loss before and during native notice mount fails closed without re-presentation',async()=>{
  const before=promptHarness();before.invalidate();
  assert.throws(()=>before.api.confirmRecoveryCode(syntheticCode),/DBR07C_CREDENTIAL_UNAVAILABLE/);
  assert.equal(before.host(),null);
  const h=promptHarness(),first=h.api.confirmRecoveryCode(syntheticCode);
  const late=findNode(h.host(),'TextInput').props.ref;
  h.invalidate();
  const native={text:'',setNativeProps(value){this.text=value.text;}};
  late(native);await assert.rejects(first,/DBR07C_CREDENTIAL_UNAVAILABLE/);
  assert.equal(native.text,'');assert.equal(h.host(),null);
  h.restore();assert.throws(()=>h.api.confirmRecoveryCode(syntheticCode),/DBR07C_CREDENTIAL_UNAVAILABLE/);
  assert.equal(h.logs(),0);
});
test('private owner lease refuses concurrent claim and thrown owner check',async()=>{
  const h=promptHarness();
  assert.throws(()=>h.api.claimPrivateCredentialOwner(()=>true),/DBR07C_CREDENTIAL_UNAVAILABLE/);
  h.invalidate();
  assert.throws(()=>h.api.confirmRecoveryCode(syntheticCode),/DBR07C_CREDENTIAL_UNAVAILABLE/);
  assert.equal(h.host(),null);assert.equal(h.logs(),0);
  const error=promptHarness({throwOwner:true});
  assert.throws(()=>error.api.confirmRecoveryCode(syntheticCode),e=>e.message==='DBR07C_CREDENTIAL_UNAVAILABLE');
  assert.equal(error.host(),null);assert.equal(error.logs(),0);
  assert.throws(()=>promptHarness({subscribeThrows:true}),e=>e.message==='DBR07C_CREDENTIAL_UNAVAILABLE');
  const failingStop=promptHarness({unsubscribeThrows:true});
  const pending=failingStop.api.confirmRecoveryCode(syntheticCode),notice=noticeView(failingStop);
  failingStop.invalidate();
  await assert.rejects(pending,e=>e.message==='DBR07C_CREDENTIAL_UNAVAILABLE');
  assert.equal(notice.native.text,'');assert.equal(failingStop.host(),null);assert.equal(failingStop.logs(),0);
});
test('external credential selection is transient and invalid text is redacted',async()=>{
  const h=promptHarness(),first=h.api.readExternalCredential();
  h.alerts[0].buttons[1].onPress();
  findNode(h.host(),'TextInput').props.onSubmitEditing({nativeEvent:{text:'SYNTHETIC_CANARY_INVALID'}});
  await assert.rejects(first,e=>e.message==='DBR07C_CREDENTIAL_UNAVAILABLE');
  const second=h.api.readExternalCredential();h.alerts[1].buttons[1].onPress();
  findNode(h.host(),'TextInput').props.onSubmitEditing({nativeEvent:{text:syntheticCode}});
  const result=await second;assert.equal(result.kind,'recovery-code');assert.equal(result.code,syntheticCode);
  assert.equal(h.host(),null);assert.equal(h.logs(),0);
});
test('password input is one-shot and an unissued code never reaches the device alert',async()=>{
  const h=promptHarness();
  assert.throws(()=>h.api.confirmRecoveryCode('invalid'),/DBR07C_CREDENTIAL_UNAVAILABLE/);
  assert.equal(h.alerts.length,0);
  const pending=h.api.readExternalCredential();h.alerts[0].buttons[2].onPress();
  const input=findNode(h.host(),'TextInput');assert.equal(input.props.autoCapitalize,'none');
  input.props.onSubmitEditing({nativeEvent:{text:'synthetic-password-only'}});
  const result=await pending;assert.equal(result.kind,'password');assert.equal(result.password,'synthetic-password-only');
  assert.equal(h.host(),null);assert.equal(h.logs(),0);
});
test('stale native buttons, input events and timer cannot consume a later prompt',async()=>{
  const h=promptHarness(),first=h.api.readExternalCredential();
  const oldButton=h.alerts[0].buttons[1].onPress,oldTimer=h.timerCallbacks()[0];oldButton();
  const oldInput=findNode(h.host(),'TextInput').props.onSubmitEditing;
  findNode(h.host(),'Modal').props.onRequestClose();
  await assert.rejects(first,/DBR07C_CREDENTIAL_UNAVAILABLE/);
  const second=h.api.readExternalCredential();
  oldButton();oldTimer();oldInput({nativeEvent:{text:syntheticCode}});
  assert.equal(h.pendingTimers(),1);assert.equal(h.host(),null);
  h.alerts[1].buttons[1].onPress();
  findNode(h.host(),'TextInput').props.onSubmitEditing({nativeEvent:{text:syntheticCode}});
  assert.equal((await second).kind,'recovery-code');assert.equal(h.logs(),0);
});
test('unauthorized prompt admission never displays a code',()=>{
  for(const options of [{dev:false},{optOut:true},{go:true},{platform:'ios'},{noMarker:true},{badMarker:true},{unmounted:true},{noOwner:true}]){
    const h=promptHarness(options);
    assert.throws(()=>h.api.confirmRecoveryCode(syntheticCode),/DBR07C_CREDENTIAL_UNAVAILABLE/);
    assert.equal(h.alerts.length,0);
  }
});
