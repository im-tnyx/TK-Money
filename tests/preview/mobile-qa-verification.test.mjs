import { acceptanceContext, bindAcceptance, ACCEPTANCE_ARTIFACT_KEYS } from '../../scripts/native/qa-acceptance-scope.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { decodeApkXml, verifyManifest, verifyBackupRules, resourcePath, verifyElf, verifyElfLoadAlignment, verifyRun, verifyCompileEvidence, verifySensitiveEntries, verifyExpoRootCertificate, EXPO_ROOT_CERTIFICATE, verifyRequiredNativeLibraries, REQUIRED_NATIVE_LIBRARIES } from '../../scripts/native/verify-mobile-qa-apk.mjs';

const PKG="com.tanik",SCHEME="tanik",DOMAINS=["root","file","database","sharedpref","external","device_root","device_file","device_database","device_sharedpref"];
function node(tag,attrs={},children=[]){return {tag,attrs,children};}

function manifestFixture(){
  return node('manifest',{package:PKG},[
    node('uses-permission',{'android:name':'android.permission.INTERNET'}),
    node('uses-permission',{'android:name':'android.permission.READ_EXTERNAL_STORAGE','android:maxSdkVersion':'32'}),
    node('application',{'android:name':'.MainApplication','android:allowBackup':'false','android:debuggable':'true','android:fullBackupContent':'@xml/tanik_qa_backup_rules','android:dataExtractionRules':'@xml/tanik_qa_data_extraction_rules'},[
      node('meta-data',{'android:name':'expo.modules.updates.ENABLED','android:value':'false'}),
      node('meta-data',{'android:name':'expo.modules.updates.EXPO_UPDATES_CHECK_ON_LAUNCH','android:value':'NEVER'}),
      node('activity',{'android:name':'.MainActivity','android:exported':'true'},[
        node('intent-filter',{},[node('action',{'android:name':'android.intent.action.MAIN'}),node('category',{'android:name':'android.intent.category.LAUNCHER'})]),
        node('intent-filter',{},[node('data',{'android:scheme':SCHEME})])]),
      node('provider',{'android:name':'expo.modules.filesystem.FileSystemFileProvider','android:exported':'false','android:authorities':PKG+'.FileSystemFileProvider'})
    ])
  ]);
}

function excludes(){return DOMAINS.map(domain=>node('exclude',{domain,path:'.'}));}

function runFixture(){return {repository:'im-tnyx/TK-Money',source:'pr',platform:'android',mode:'build',sourceSha:'a'.repeat(40),baseSha:'b'.repeat(40),orchestrationSha:'b'.repeat(40),prNumber:'31',runId:'1234',runNumber:'3',attempt:'1',manifestDigest:'c'.repeat(64),lockDigest:'d'.repeat(64)};}

function compileFixture(){
  const run=runFixture(),actual={apkSha256:'e'.repeat(64),apkBytes:1000,bundleSha256:'f'.repeat(64),bundleBytes:200,signedGradleSha256:'a'.repeat(64)};
  const acceptance=bindAcceptance(acceptanceContext(),run.sourceSha,{...Object.fromEntries(ACCEPTANCE_ARTIFACT_KEYS.map(k=>[k,'1'.repeat(64)])),bundleBytes:actual.bundleBytes});
  const common={acceptance,sourceSha:run.sourceSha,applicationId:PKG,label:'Tanik',mode:'embedded-development-synthetic-only',deviceAccepted:false,bundleSha256:actual.bundleSha256};
  return {run,actual,prep:{...common,apkBuilt:false,bundleBytes:actual.bundleBytes},build:{...common,abi:'arm64-v8a,x86_64',variant:'debug',signingMode:'ephemeral-debug',apkName:'app-debug.apk',apkBuilt:true,fullIntegrityAccepted:false,versionCode:1,versionName:'0.1.0',certificateSha256:'b'.repeat(64),apkSha256:actual.apkSha256,apkBytes:actual.apkBytes,signedGradleSha256:actual.signedGradleSha256}};
}
const children=(node,name)=>node.children.filter(x=>x.tag===name);
const one=(node,name)=>children(node,name)[0];
const tableFixture="Package name=com.tanik id=7f\n  type xml id=12 entryCount=2\n    resource 0x7f120001 xml/tanik_qa_backup_rules\n      () (file) res/xml/tanik_qa_backup_rules.xml\n    resource 0x7f120002 xml/tanik_qa_data_extraction_rules\n      () (file) res/xml/tanik_qa_data_extraction_rules.xml\n";

test("final manifest accepts only QA package, launcher, scheme and reviewed permissions",function(){const x=verifyManifest(manifestFixture());assert.deepEqual(x.schemes,['tanik']);assert.equal(x.providerAuthorities[0],PKG+'.FileSystemFileProvider');assert.equal(x.permissions.length,2);});

test("reject final package, shared UID, backup, OTA, provider, permission and export drift",function(){for(const edit of [m=>m.attrs.package='com.tanik.tio',m=>m.attrs.package='com.tanik.tio.qa',m=>m.attrs['android:sharedUserId']='x',m=>one(m,'application').attrs['android:allowBackup']='true',m=>one(m,'application').attrs['android:debuggable']='false',m=>children(m,'uses-permission')[1].attrs['android:maxSdkVersion']='33',m=>m.children.push(node('uses-permission',{'android:name':'android.permission.READ_SMS'})),m=>children(one(m,'application'),'meta-data')[0].attrs['android:value']='true',m=>children(one(m,'application'),'provider')[0].attrs['android:authorities']='com.tanik.tio.provider',m=>children(one(m,'application'),'provider')[0].attrs['android:authorities']='com.tanik.tio.qa.provider',m=>children(one(m,'application'),'provider')[0].attrs['android:authorities']='${applicationId}.FileSystemFileProvider',m=>children(one(m,'application'),'provider')[0].attrs['android:exported']='true',m=>one(m,'application').children.push(node('service',{'android:name':'other.Service','android:exported':'true'})),m=>children(children(one(m,'application'),'activity')[0],'intent-filter')[1].children[0].attrs['android:scheme']='tanik-qa']){const m=manifestFixture();edit(m);assert.throws(()=>verifyManifest(m));}});

test('merged manifest admits only the canonical custom permission and backup resource package', () => {
  const m=manifestFixture(),permission=PKG+'.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION';
  m.children.push(node('uses-permission',{'android:name':permission}),node('permission',{'android:name':permission,'android:protectionLevel':'signature'}));
  assert.ok(verifyManifest(m).permissions.includes(permission));
  for(const pkg of ['com.tanik.tio','com.tanik.tio.qa']){
    const invalid=manifestFixture();
    invalid.children.push(node('uses-permission',{'android:name':pkg+'.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'}));
    assert.throws(()=>verifyManifest(invalid));
    assert.throws(()=>resourcePath(tableFixture.replace('Package name=com.tanik ', 'Package name='+pkg+' '),'@0x7f120001','tanik_qa_backup_rules'));
  }
});

test("notification permissions and protected receivers are conditional on reviewed source dependency",function(){const m=manifestFixture();m.children.push(node('uses-permission',{'android:name':'android.permission.POST_NOTIFICATIONS'}));one(m,'application').children.push(node('receiver',{'android:name':'com.google.firebase.iid.FirebaseInstanceIdReceiver','android:exported':'true','android:permission':'com.google.android.c2dm.permission.SEND'}));assert.throws(()=>verifyManifest(m));assert.equal(verifyManifest(m,true).exportedComponents.length,2);delete children(one(m,'application'),'receiver')[0].attrs['android:permission'];assert.throws(()=>verifyManifest(m,true));});

test("backup rules require all nine excluded domains and both transfer modes",function(){verifyBackupRules(node('full-backup-content',{},excludes()),'legacy');const m=node('data-extraction-rules',{},[node('cloud-backup',{},excludes()),node('device-transfer',{},excludes())]);verifyBackupRules(m,'extraction');m.children[1].children.pop();assert.throws(()=>verifyBackupRules(m,'extraction'));assert.throws(()=>verifyBackupRules(node('full-backup-content',{},[...excludes(),node('include',{domain:'root',path:'.'})]),'legacy'));});

test("resource table binds manifest references to one default packaged XML with no alternates",function(){for(const ref of ['@xml/tanik_qa_backup_rules','@0x7f120001','@ref/0x7f120001'])assert.equal(resourcePath(tableFixture,ref,'tanik_qa_backup_rules'),'res/xml/tanik_qa_backup_rules.xml');assert.throws(()=>resourcePath(tableFixture,'@0x7f120002','tanik_qa_backup_rules'));assert.throws(()=>resourcePath(tableFixture.replace('      () (file) res/xml/tanik_qa_backup_rules.xml','      () (file) res/xml/tanik_qa_backup_rules.xml\n      (v31) (file) res/xml-v31/other.xml'),'@0x7f120001','tanik_qa_backup_rules'));});

test("ELF validation binds each native architecture to its exact path ABI",()=>{
  const arm=new Uint8Array(64);arm.set([127,69,76,70,2,1,1]);arm[16]=3;arm[18]=183;arm[20]=1;
  const x86=arm.slice();x86[18]=62;
  verifyElf(arm,'arm64-v8a');verifyElf(x86,'x86_64');
  assert.throws(()=>verifyElf(arm,'x86_64'));assert.throws(()=>verifyElf(x86,'arm64-v8a'));
  assert.throws(()=>verifyElf(arm,'armeabi-v7a'));assert.throws(()=>verifyElf(arm));
  for(const [header,abi] of [[arm,'arm64-v8a'],[x86,'x86_64']]){
    for(const i of [0,4,5,16,18,20]){const bad=header.slice();bad[i]=0;assert.throws(()=>verifyElf(bad,abi));}
    assert.throws(()=>verifyElf(header.slice(0,32),abi));
  }
});

test("run provenance rejects moved or malformed source, workflow and run identity",function(){const r=runFixture();verifyRun(r);verifyRun({...r,source:'main',sourceSha:r.baseSha,prNumber:''});for(const edit of [{repository:'other/repo'},{platform:'ios'},{platform:'all'},{mode:'release'},{mode:undefined},{sourceSha:'main'},{baseSha:r.sourceSha},{orchestrationSha:r.sourceSha},{prNumber:'../31'},{attempt:'2'},{runId:'abc'},{lockDigest:'wrong'}])assert.throws(()=>verifyRun({...r,...edit}));});

test("compile evidence binds source, bundle, APK and signed Gradle digest",function(){const x=compileFixture();verifyCompileEvidence(x.build,x.prep,x.run,x.actual);for(const edit of [{apkSha256:'0'.repeat(64)},{bundleSha256:'0'.repeat(64)},{apkBytes:0},{bundleBytes:1},{signedGradleSha256:'0'.repeat(64)}])assert.throws(()=>verifyCompileEvidence(x.build,x.prep,x.run,{...x.actual,...edit}));assert.throws(()=>verifyCompileEvidence({...x.build,deviceAccepted:true},x.prep,x.run,x.actual));for(const abi of ['arm64-v8a','x86_64','x86_64,arm64-v8a','arm64-v8a,x86_64,x86'])assert.throws(()=>verifyCompileEvidence({...x.build,abi},x.prep,x.run,x.actual));});

test('decoded APK XML parser uses namespace identity and rejects malformed or entity XML',t=>{
  if(spawnSync('python3',['--version']).error&&!process.env.CI){t.skip('Python 3 required for APK XML parser test');return;}
  const xml='<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.tanik"><application android:allowBackup="false"/></manifest>';
  assert.equal(decodeApkXml(xml).children[0].attrs['android:allowBackup'],'false');
  assert.throws(()=>decodeApkXml('<manifest>'));
  assert.throws(()=>decodeApkXml('<!DOCTYPE x [<!ENTITY y "value">]><x>&y;</x>'));
});

test('final verification runs after compile before upload and without privileged credentials',()=>{
  const workflow=readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml',import.meta.url),'utf8').replace(/\r\n/g,'\n').split('\n  sign:\n')[0];
  assert.ok(workflow.indexOf('Compile and inspect dual-ABI')<workflow.indexOf('Verify final APK and write provenance'));
  assert.match(workflow,/verify-mobile-qa-apk\.mjs/);
  assert.match(workflow,/tanik-mobile-qa-verify-home\./);
  assert.doesNotMatch(workflow,/secrets\.|assembleRelease/);
});

test('AAPT2 typed XML values and shortened APK resource names are resolved by table identity',()=>{
  const typed=tableFixture.replace('res/xml/tanik_qa_backup_rules.xml','res/Qb.xml type=XML');
  assert.equal(resourcePath(typed,'@0x7f120001','tanik_qa_backup_rules'),'res/Qb.xml');
  assert.throws(()=>resourcePath(typed.replace('type=XML','type=protoXML'),'@0x7f120001','tanik_qa_backup_rules'));
});

function elfFixture(alignment=16384n,abi='arm64-v8a'){
  const bytes=new Uint8Array(256);bytes.set([127,69,76,70,2,1,1]);
  const v=new DataView(bytes.buffer);v.setUint16(16,3,true);v.setUint16(18,abi==='arm64-v8a'?183:62,true);v.setUint32(20,1,true);
  v.setBigUint64(32,64n,true);v.setUint16(52,64,true);v.setUint16(54,56,true);v.setUint16(56,2,true);
  for(const [at,off] of [[64,0n],[120,176n]]){
    v.setUint32(at,1,true);v.setBigUint64(at+8,off,true);v.setBigUint64(at+16,off,true);
    v.setBigUint64(at+32,32n,true);v.setBigUint64(at+40,64n,true);v.setBigUint64(at+48,alignment,true);
  }
  return bytes;
}

test('ELF64 PT_LOAD segments must have valid 16 KiB or greater alignment',function elfTest(){
  assert.deepEqual(verifyElfLoadAlignment(elfFixture(),'arm64-v8a'),{loadSegments:2,minLoadAlignment:16384});
  assert.equal(verifyElfLoadAlignment(elfFixture(65536n),'arm64-v8a').minLoadAlignment,65536);
  for(const alignment of [0n,4096n,8192n,24576n,1n<<63n])assert.throws(()=>verifyElfLoadAlignment(elfFixture(alignment),'arm64-v8a'));
  for(const edit of [v=>v.setBigUint64(32,999n,true),v=>v.setUint16(56,65535,true),v=>v.setUint16(54,16,true),v=>v.setBigUint64(120+16,177n,true),v=>v.setBigUint64(120+32,200n,true),v=>{v.setUint32(64,0,true);v.setUint32(120,0,true);}]){const bytes=elfFixture();edit(new DataView(bytes.buffer));assert.throws(()=>verifyElfLoadAlignment(bytes,'arm64-v8a'));}
  assert.throws(()=>verifyElfLoadAlignment(elfFixture().slice(0,100),'arm64-v8a'));
  assert.deepEqual(verifyElfLoadAlignment(elfFixture(16384n,'x86_64'),'x86_64'),{loadSegments:2,minLoadAlignment:16384});
  assert.throws(()=>verifyElfLoadAlignment(elfFixture(4096n,'x86_64'),'x86_64'));
  assert.throws(()=>verifyElfLoadAlignment(elfFixture(16384n,'x86_64'),'arm64-v8a'));
  assert.throws(()=>verifyElfLoadAlignment(elfFixture(),'x86_64'));
});

test('candidate verifier binds candidate orchestration and never mislabels it as trusted main or manual PR', () => {
  const original=runFixture();
  const candidate={...original,source:'candidate',orchestrationSha:original.sourceSha};
  assert.deepEqual(verifyRun(candidate),candidate);
  for(const change of [{source:'pr'},{source:'main'},{orchestrationSha:original.baseSha},{prNumber:''},{baseSha:original.sourceSha},{attempt:'2'}]) {
    assert.throws(()=>verifyRun({...candidate,...change}));
  }
});

test('sensitive APK entries remain blocked and report bounded filename evidence only',()=>{
  assert.doesNotThrow(()=>verifySensitiveEntries(['AndroidManifest.xml','classes.dex','assets/index.android.bundle','META-INF/LICENSE','lib/arm64-v8a/libhermesvm.so']));
  const blocked=['assets/.env','assets/.env.production','google-services.json','assets/local.db','assets/data.sqlite3',
    'res/raw/client.pem','assets/cert.key','assets/sign.jks','private.p12','private.pfx','private.keystore',
    'assets/LOCAL.DB','assets/data.db/file'];
  for(const name of blocked){
    assert.throws(()=>verifySensitiveEntries([name]),error=>{
      assert.match(error.message,/Unexpected sensitive artifact entry\. Blocked count=1/);
      const evidence=JSON.parse(error.message.split('filename evidence=')[1]);
      assert.deepEqual(evidence,[{path:name,pathSha256:createHash('sha256').update(name,'utf8').digest('hex')}]);
      return true;
    });
  }
  const unsafe=['assets/a\n::error::secret.key','assets/with space.pem','assets/../private.db','assets/'+'a'.repeat(260)+'.db','https://example.invalid/a.pem'];
  assert.throws(()=>verifySensitiveEntries(unsafe),error=>{
    const evidence=JSON.parse(error.message.split('filename evidence=')[1]);
    assert.equal(evidence.length,unsafe.length);
    assert.ok(evidence.every(x=>x.path==='[redacted]'&&/^[a-f0-9]{64}$/.test(x.pathSha256)));
    assert.ok(!error.message.includes('::error::'));
    return true;
  });
  assert.throws(()=>verifySensitiveEntries(Array.from({length:20},(_,i)=>'assets/'+i+'.db')),error=>{
    assert.match(error.message,/Blocked count=20/);
    assert.equal(JSON.parse(error.message.split('filename evidence=')[1]).length,12);
    return true;
  });
});

test('final verifier keeps sensitive filename gate before native and manifest acceptance',()=>{
  const source=readFileSync(new URL('../../scripts/native/verify-mobile-qa-apk.mjs',import.meta.url),'utf8');
  const run=source.slice(source.indexOf('export function verifyMobileQa('));
  assert.ok(run.indexOf('verifySensitiveEntries(names,')>=0);
  assert.ok(run.indexOf('verifySensitiveEntries(names,')<run.indexOf('verifyElfLoadAlignment(bytes,abi)'));
  assert.ok(run.indexOf('verifySensitiveEntries(names,')<run.indexOf('verifyManifest(decoded,notifications)'));
  assert.ok(run.indexOf('verifySensitiveEntries(names,')<run.indexOf('fullIntegrityAccepted:true'));
});

test('actual locked Expo public CA is the only byte-pinned sensitive entry exception',()=>{
  const root=new URL('../../',import.meta.url);
  const lock=JSON.parse(readFileSync(new URL('package-lock.json',root),'utf8'));
  const installed=JSON.parse(readFileSync(new URL('node_modules/expo-updates/package.json',root),'utf8'));
  const policy=EXPO_ROOT_CERTIFICATE;
  assert.equal(lock.packages['node_modules/expo-updates'].version,policy.version);
  assert.equal(installed.version,policy.version);
  const bytes=readFileSync(new URL('node_modules/expo-updates/android/src/main/certificates/expo-root.pem',root));
  assert.equal(verifyExpoRootCertificate(bytes),policy.sha256);
  const readEntry=name=>{assert.equal(name,policy.path);return bytes;};
  const options={expoUpdatesVersion:installed.version,readEntry};
  assert.doesNotThrow(()=>verifySensitiveEntries(['AndroidManifest.xml',policy.path],options));
  assert.throws(()=>verifySensitiveEntries([policy.path]));
  assert.throws(()=>verifySensitiveEntries([policy.path],{...options,expoUpdatesVersion:'58.0.23'}));
  assert.throws(()=>verifySensitiveEntries([policy.path],{...options,expoUpdatesVersion:'58.0.24'}));
  const changed=Buffer.from(bytes);changed[100]^=1;
  for(const bad of [changed,Buffer.concat([bytes,Buffer.from('extra')]),Buffer.from('-----BEGIN PRIVATE KEY-----')]){
    assert.throws(()=>verifySensitiveEntries([policy.path],{...options,readEntry:()=>bad}),/Unexpected Expo root certificate/);
  }
  for(const names of [[policy.path,policy.path],[policy.path,'assets/.env'],['assets/EXPO-ROOT.PEM'],
    ['other/expo-root.pem'],[policy.path+'/'],['assets/other.pem']]){
    assert.throws(()=>verifySensitiveEntries(names,{...options,readEntry:()=>assert.fail('unreviewed entry must not be read')}));
  }
});

test('required native libraries match the locked React Native and Hermes runtime',()=>{
  const root=new URL('../../',import.meta.url);
  const lock=JSON.parse(readFileSync(new URL('package-lock.json',root),'utf8'));
  const rn=JSON.parse(readFileSync(new URL('node_modules/react-native/package.json',root),'utf8'));
  assert.equal(rn.version,'0.88.2');
  assert.equal(rn.version,lock.packages['node_modules/react-native'].version);
  assert.equal(rn.dependencies['hermes-compiler'],'260318099.0.5');
  assert.equal(lock.packages['node_modules/hermes-compiler'].version,'260318099.0.5');
  const cmake=readFileSync(new URL('node_modules/react-native/ReactAndroid/src/main/jni/first-party/hermes/CMakeLists.txt',root),'utf8');
  const versions=readFileSync(new URL('node_modules/react-native/sdks/hermes-engine/version.properties',root),'utf8');
  assert.match(cmake,/\/libhermesvm\.so\)/);
  assert.match(versions,/^HERMES_VERSION_NAME=260318099\.0\.5\s*$/m);
  const expected=['lib/arm64-v8a/libreactnative.so','lib/arm64-v8a/libhermesvm.so',
    'lib/x86_64/libreactnative.so','lib/x86_64/libhermesvm.so'];
  assert.deepEqual(REQUIRED_NATIVE_LIBRARIES,expected);
  assert.doesNotThrow(()=>verifyRequiredNativeLibraries([...expected,'lib/arm64-v8a/libhermestooling.so']));
  for(const missing of expected)
    assert.throws(()=>verifyRequiredNativeLibraries(expected.filter(name=>name!==missing)),
      error=>error.message==='Required native libraries missing: '+missing);
  for(const abi of ['arm64-v8a','x86_64']){
    const names=expected.filter(name=>name!=='lib/'+abi+'/libhermesvm.so');
    for(const alternative of ['libhermes.so','libhermestooling.so'])
      assert.throws(()=>verifyRequiredNativeLibraries([...names,'lib/'+abi+'/'+alternative]));
  }
  assert.throws(()=>verifyRequiredNativeLibraries([...expected,expected[0]]));
  assert.throws(()=>verifyRequiredNativeLibraries([...expected,'lib/x86/libother.so']));
  assert.throws(()=>verifyRequiredNativeLibraries(null),/Invalid native library inventory/);
});

test('native library presence does not substitute for ELF and alignment checks',()=>{
  const source=readFileSync(new URL('../../scripts/native/verify-mobile-qa-apk.mjs',import.meta.url),'utf8');
  const run=source.slice(source.indexOf('export function verifyMobileQa('));
  assert.ok(run.indexOf('verifyRequiredNativeLibraries(libraries);')>=0);
  assert.ok(run.indexOf('verifyRequiredNativeLibraries(libraries);')<run.indexOf('verifyElfLoadAlignment(bytes,abi)'));
  assert.ok(run.indexOf('verifyElfLoadAlignment(bytes,abi)')<run.indexOf('fullIntegrityAccepted:true'));
});

test('shared manifest policy rejects local-network access and reports all unreviewed permission names',()=>{
  const m=manifestFixture(),local='android.permission.ACCESS_LOCAL_NETWORK';
  m.children.push(node('uses-permission',{'android:name':local}));
  assert.throws(()=>verifyManifest(m),/Unreviewed APK permission: android\.permission\.ACCESS_LOCAL_NETWORK/);
  m.children.push(node('uses-permission-sdk-23',{'android:name':'android.permission.READ_SMS'}));
  assert.throws(()=>verifyManifest(m),/ACCESS_LOCAL_NETWORK, android\.permission\.READ_SMS/);
});
