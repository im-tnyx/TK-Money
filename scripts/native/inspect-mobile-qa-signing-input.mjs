import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { QA_ABI, nativeLibraryAbi, QA_REQUIRED_NATIVE_LIBRARIES } from './mobile-qa-identity.mjs';
import { validateSigningHandoff } from './mobile-qa-signing-policy.mjs';
import { verifyBadging, verifyCertificate, verifyApkEntries } from './compile-mobile-qa-apk.mjs';
import { decodeApkXml, verifyManifest, resourcePath, verifyBackupRules, verifyElfLoadAlignment } from './verify-mobile-qa-apk.mjs';

const SCRIPT=fileURLToPath(new URL('./mobile-qa-archive.py',import.meta.url));
const names=['SHA256SUMS','Tanik-debug.apk','build-info.json'];
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');

function cleanEnv() {
  // Credential-free steps must run before secret injection, not merely mask
  // secrets. Reject known keys/tokens and pass a narrow subprocess environment.
  for(const key of ['ANDROID_KEYSTORE_BASE64','ANDROID_KEYSTORE_PASSWORD','ANDROID_KEY_PASSWORD',
    'ANDROID_KEY_ALIAS','IOS_CERTIFICATE_BASE64','IOS_CERTIFICATE_PASSWORD','IOS_PROVISIONING_PROFILE_BASE64',
    'GH_TOKEN','GITHUB_TOKEN','EXPO_TOKEN','ACTIONS_RUNTIME_TOKEN','TANIK_QA_KEY_PASSWORD','TANIK_QA_KEYSTORE','TANIK_TEST_STORE_PASSWORD','TANIK_TEST_KEY_PASSWORD']) {
    if(process.env[key]!==undefined)throw Error('Credential-free APK inspection required.');
  }
  const env={PATH:process.env.PATH,LANG:'C.UTF-8',LC_ALL:'C.UTF-8'};
  for(const key of ['HOME','TMPDIR','JAVA_HOME','ANDROID_HOME','ANDROID_SDK_ROOT']) {
    if(process.env[key]!==undefined)env[key]=process.env[key];
  }
  return env;
}
function run(command,args,cwd,binary=false,limit=128*1024*1024){
  try{return execFileSync(command,args,{cwd,env:cleanEnv(),encoding:binary?undefined:'utf8',
    timeout:180000,maxBuffer:limit,stdio:['ignore','pipe','pipe']});}
  catch{throw Error('Credential-free APK inspection subprocess failed.');}
}
function regular(path){
  if(realpathSync(path)!==path||!lstatSync(path).isFile())throw Error('Regular file required.');
  return path;
}
function below(path,root){
  return path.startsWith(root+sep)&&realpathSync(path)===path;
}
function readBounded(path,max){
  regular(path);const st=lstatSync(path);
  if(st.size<1||st.size>max)throw Error('Invalid evidence file size.');
  const bytes=readFileSync(path);
  if(bytes.length!==st.size)throw Error('Evidence changed during read.');
  return bytes;
}
function privateIntake(directory,parent){
  return typeof directory==='string'&&dirname(directory)===parent&&
    /^tanik-signing-intake\.[A-Za-z0-9_-]+$/.test(directory.slice(parent.length+1))&&
    below(directory,parent)&&lstatSync(directory).isDirectory()&&(lstatSync(directory).mode&0o077)===0;
}
export function receiveSigningInput({context,upload,artifact,archive,runnerTemp}){
  cleanEnv();
  if(realpathSync(runnerTemp)!==runnerTemp||!lstatSync(runnerTemp).isDirectory()||
    !below(archive,runnerTemp)||!lstatSync(archive).isFile())throw Error('Private runner-temp archive required.');
  const expected=typeof upload?.digest==='string'?upload.digest.replace(/^sha256:/,''):'';
  if(!/^[0-9a-f]{64}$/.test(expected)||expected.length!==64||
    !Number.isSafeInteger(artifact?.size_in_bytes)||artifact.size_in_bytes<1||
    artifact.size_in_bytes>1024*1024*1024)throw Error('Invalid expected archive evidence.');
  let directory;
  try{
    const measured=JSON.parse(run('python3',['-B',SCRIPT,'handoff',archive,runnerTemp,expected,String(artifact.size_in_bytes)],runnerTemp,false,1024*1024));
    directory=measured.directory;
    if(!privateIntake(directory,runnerTemp)||
      JSON.stringify(readdirSync(directory).sort())!==JSON.stringify(names))throw Error('Invalid intake directory.');
    const infoBytes=readBounded(join(directory,'build-info.json'),2*1024*1024);
    const sums=readBounded(join(directory,'SHA256SUMS'),1024).toString('utf8');
    if(digest(infoBytes)!==measured.infoSha256)throw Error('Handoff report changed.');
    const info=JSON.parse(infoBytes.toString('utf8'));
    const receipt=validateSigningHandoff(context,upload,artifact,measured,info,sums);
    const apk=regular(join(directory,'Tanik-debug.apk'));
    const snapshot=snapshotApk(apk);
    if(snapshot.apkSha256!==receipt.inputApkSha256||snapshot.apkBytes!==receipt.inputApkBytes)throw Error('Intake APK changed.');
    return {directory,apk,info,receipt,snapshot};
  }catch{
    if(directory&&privateIntake(directory,runnerTemp))rmSync(directory,{recursive:true,force:true});
    throw Error('Signing input handoff rejected.');
  }
}

export function snapshotApk(apk){
  cleanEnv();regular(apk);
  const snapshot=JSON.parse(run('python3',['-B',SCRIPT,'snapshot',apk],dirname(apk),false,32*1024*1024));
  if(!/^[0-9a-f]{64}$/.test(snapshot.apkSha256)||snapshot.apkSha256.length!==64||
    !Number.isSafeInteger(snapshot.apkBytes)||snapshot.apkBytes!==lstatSync(apk).size||
    !Array.isArray(snapshot.entries)||!snapshot.entries.length)throw Error('Invalid APK payload snapshot.');
  return snapshot;
}

export function requireUnchangedApkPayload(before,after){
  if(!Array.isArray(before?.entries)||!Array.isArray(after?.entries)||!before.entries.length||
    JSON.stringify(before.entries)!==JSON.stringify(after.entries))throw Error('APK payload changed during signing.');
  return true;
}

// Native checks use only pinned SDK tools, trusted main lock metadata and
// a previously authenticated measured APK. No selected-source checkout,
// Gradle, npm, archive-provided tools, signing key or password here.
export function inspectSigningApk({apk,expectedCertificate,info,notifications,expectedSnapshot}){
  cleanEnv();
  if(typeof notifications!=='boolean'||!/^[0-9a-f]{64}$/.test(expectedCertificate)||
    expectedCertificate.length!==64)throw Error('Trusted verification context required.');
  const before=snapshotApk(apk);
  if(expectedSnapshot){
    if(before.apkSha256!==expectedSnapshot.apkSha256||before.apkBytes!==expectedSnapshot.apkBytes)throw Error('APK bytes changed.');
    requireUnchangedApkPayload(expectedSnapshot,before);
  }
  const a=info?.apk;
  if(!a||a.abi!==QA_ABI||!Number.isSafeInteger(a.versionCode)||a.versionCode<1||typeof a.versionName!=='string'||
    !/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(a.versionName)||/[^0-9.]/.test(a.versionName))throw Error('Invalid version evidence.');
  const sdk=realpathSync(process.env.ANDROID_HOME);
  if(realpathSync(process.env.ANDROID_SDK_ROOT)!==sdk)throw Error('SDK path mismatch.');
  const tools=join(sdk,'build-tools/37.0.0'),analyzer=join(sdk,'cmdline-tools/latest/bin/apkanalyzer'),cwd=dirname(apk);
  const tool=(name,args)=>run(join(tools,name),args,cwd);
  const signatures=tool('apksigner',['verify','--verbose','--print-certs','--print-certs-pem',apk]);
  verifyCertificate(signatures,expectedCertificate);
  if(!/^Verified using v[23] scheme .*: true\s*$/m.test(signatures))throw Error('Modern signature required.');
  verifyBadging(tool('aapt',['dump','badging',apk]),a);
  tool('zipalign',['-c','-P','16','4',apk]);
  run('unzip',['-tq',apk],cwd);
  verifyApkEntries(run('unzip',['-Z1',apk],cwd));
  const embedded=before.entries.find(e=>e.name==='assets/index.android.bundle');
  if(embedded?.sha256!==a.bundleSha256||embedded.bytes!==a.bundleBytes||embedded.bytes<100)throw Error('Embedded bundle mismatch.');
  const libs=before.entries.filter(e=>e.name.startsWith('lib/')&&e.name.endsWith('.so'));
  if(libs.length!==info.nativeLibraryCount||libs.length<QA_REQUIRED_NATIVE_LIBRARIES.length||libs.length>512)throw Error('Unexpected native library count.');
  const alignment=[];
  for(const e of libs){
    const abi=nativeLibraryAbi(e.name);
    const bytes=run('unzip',['-p',apk,e.name],cwd,true);
    if(bytes.length!==e.bytes||digest(bytes)!==e.sha256)throw Error('Native library changed.');
    alignment.push(verifyElfLoadAlignment(bytes,abi).minLoadAlignment);
  }
  if(Math.min(...alignment)!==info.minNativeLoadAlignment)throw Error('Native library alignment evidence mismatch.');
  const manifest=verifyManifest(decodeApkXml(run(analyzer,['manifest','print',apk],cwd)),notifications);
  const table=tool('aapt2',['dump','resources',apk]);
  const legacy=resourcePath(table,manifest.backupRef,'tanik_qa_backup_rules');
  const extraction=resourcePath(table,manifest.extractionRef,'tanik_qa_data_extraction_rules');
  if(legacy===extraction)throw Error('Backup resources must be distinct.');
  for(const [kind,path] of [['legacy',legacy],['extraction',extraction]]){
    if(!before.entries.some(e=>e.name===path))throw Error('Compiled backup resource missing.');
    verifyBackupRules(decodeApkXml(run(analyzer,['resources','xml','--file','/'+path,apk],cwd)),kind);
  }
  const after=snapshotApk(apk);
  if(before.apkSha256!==after.apkSha256||before.apkBytes!==after.apkBytes)throw Error('APK changed during native inspection.');
  requireUnchangedApkPayload(before,after);
  return {apkSha256:after.apkSha256,apkBytes:after.apkBytes,certificateSha256:expectedCertificate,
    bundleSha256:embedded.sha256,nativeLibraryCount:libs.length,minNativeLoadAlignment:Math.min(...alignment)};
}
