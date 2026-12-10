import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants, closeSync, fstatSync, lstatSync, mkdtempSync, openSync,
  readSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireSigningAdmission, validateAndroidSigningSettings } from './mobile-qa-signing-policy.mjs';
import { QA_REQUIRED_NATIVE_LIBRARIES } from './mobile-qa-identity.mjs';
import { verifyCertificate } from './compile-mobile-qa-apk.mjs';

const JAVA_SOURCE=fileURLToPath(new URL('./VerifyAndroidTestKey.java',import.meta.url));
const MAX_APK=512*1024*1024;
const STORE='TANIK_TEST_STORE_PASSWORD',KEY='TANIK_TEST_KEY_PASSWORD';
const digest=value=>typeof value==='string'&&value.length===64&&!/[^0-9a-f]/.test(value);

function privateDirectory(path){
  return realpathSync(path)===path&&lstatSync(path).isDirectory()&&(lstatSync(path).mode&0o077)===0;
}
function regular(path){
  if(realpathSync(path)!==path||!lstatSync(path).isFile())throw Error('Regular file required.');
  return path;
}
function hashApk(path){
  regular(path);
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  try{
    const before=fstatSync(fd);
    if(!before.isFile()||before.size<1||before.size>MAX_APK)throw Error('APK size rejected.');
    const hash=createHash('sha256'),buffer=Buffer.alloc(1024*1024);
    let count=0;
    for(;;){
      const n=readSync(fd,buffer,0,buffer.length,null);
      if(!n)break;
      count+=n;
      if(count>MAX_APK)throw Error('APK size rejected.');
      hash.update(buffer.subarray(0,n));
    }
    const after=fstatSync(fd);
    if(count!==before.size||after.size!==count||before.mtimeMs!==after.mtimeMs||
      before.ctimeMs!==after.ctimeMs)throw Error('APK changed during measurement.');
    return {sha256:hash.digest('hex'),bytes:count};
  }finally{closeSync(fd);}
}
function run(command,args,cwd,env){
  try{
    return execFileSync(command,args,{cwd,env,encoding:'utf8',
      timeout:180000,maxBuffer:1024*1024,stdio:['ignore','pipe','pipe']});
  }catch{
    // Never attach the original child error (stderr, command args, env).
    throw Error('Android test signing subprocess failed.');
  }
}
function toolEnv(dir,javaHome){
  // Do not inherit NODE_OPTIONS, JAVA_TOOL_OPTIONS, CLASSPATH, tokens or
  // other job secrets. Use only the trusted hosted-runner JDK and system tools.
  return {PATH:javaHome+'/bin:/usr/bin:/bin',HOME:dir,TMPDIR:dir,
    LANG:'C.UTF-8',LC_ALL:'C.UTF-8',JAVA_HOME:javaHome};
}
function requireRunnerTemp(runnerTemp){
  if(process.platform!=='linux'||realpathSync(runnerTemp)!==runnerTemp||
    !lstatSync(runnerTemp).isDirectory())throw Error('Linux runner-temp directory required.');
}
function withVerifiedKey({settings,runnerTemp,javaHome},action){
  const expected=validateAndroidSigningSettings(settings).certificateSha256;
  requireRunnerTemp(runnerTemp);
  javaHome=realpathSync(javaHome);
  const java=regular(realpathSync(join(javaHome,'bin/java')));
  const dir=mkdtempSync(join(runnerTemp,'tanik-test-key.'));
  const secretEnv=toolEnv(dir,javaHome);
  let bytes;
  try{
    if(!privateDirectory(dir))throw Error('Private key directory required.');
    const version=run(java,['--version'],dir,secretEnv);
    if(!/^openjdk 17(?:\.|\s)/.test(version))throw Error('Pinned JDK 17 required.');
    bytes=Buffer.from(settings.ANDROID_KEYSTORE_BASE64,'base64');
    if(bytes.length<32||bytes.length>49152||bytes.toString('base64')!==settings.ANDROID_KEYSTORE_BASE64||
      bytes.readUInt32BE(0)!==0xfeedfeed||bytes.readUInt32BE(4)!==2||bytes.readUInt32BE(8)!==1)throw Error('Invalid JKS format.');
    const path=join(dir,'test.jks');
    writeFileSync(path,bytes,{flag:'wx',mode:0o600});
    bytes.fill(0);
    secretEnv[STORE]=settings.ANDROID_KEYSTORE_PASSWORD;
    secretEnv[KEY]=settings.ANDROID_KEY_PASSWORD;
    const receipt=run(java,['--source','17',JAVA_SOURCE,path,expected],dir,secretEnv).trim();
    if(receipt!==expected)throw Error('Test key certificate mismatch.');
    return action({path,certificateSha256:expected,secretEnv,dir});
  }finally{
    if(bytes)bytes.fill(0);
    delete secretEnv[STORE];delete secretEnv[KEY];
    rmSync(dir,{recursive:true,force:true});
  }
}

// This entrypoint verifies key custody only. It never signs or exports an APK.
// Used by disposable JDK fixtures; no real Environment is referenced in CI.
export function verifyAndroidTestKey(options){
  return withVerifiedKey(options,({certificateSha256})=>Object.freeze({certificateSha256,storeType:'JKS',privateKeyVerified:true}));
}

export function requirePreverifiedInput(context,receipt,preflight,measured){
  if(!receipt||!preflight||!measured||
    receipt.sourceSha!==context.sourceSha||receipt.runId!==context.runId||receipt.attempt!==context.attempt||
    !digest(receipt.archiveSha256)||!digest(receipt.inputApkSha256)||!digest(receipt.inputCertificateSha256)||
    !digest(receipt.bundleSha256)||!Number.isSafeInteger(receipt.inputApkBytes)||
    receipt.inputApkBytes<1||receipt.inputApkBytes>MAX_APK||
    preflight.apkSha256!==receipt.inputApkSha256||preflight.apkBytes!==receipt.inputApkBytes||
    preflight.certificateSha256!==receipt.inputCertificateSha256||preflight.bundleSha256!==receipt.bundleSha256||
    !Number.isSafeInteger(preflight.nativeLibraryCount)||preflight.nativeLibraryCount<QA_REQUIRED_NATIVE_LIBRARIES.length||preflight.nativeLibraryCount>512||
    !Number.isSafeInteger(preflight.minNativeLoadAlignment)||preflight.minNativeLoadAlignment<16384||
    measured.sha256!==receipt.inputApkSha256||measured.bytes!==receipt.inputApkBytes){
    throw Error('Authenticated preverified APK receipt required.');
  }
  return true;
}

// Candidate for a future separate protected main-only job. The caller must
// authenticate currentMain and receipt from current-run artifact metadata,
// independently perform inspectSigningApk before injecting secrets, and bind
// the exact approved upload ID/digest. This function is not a dispatch API,
// and cannot replace reviewer approval or actual protected job isolation.
export function signVerifiedTestApk({context,runtime,currentMain,settings,receipt,preflight,apk,runnerTemp,javaHome,sdk}){
  requireSigningAdmission(context,runtime,currentMain);
  const expected=validateAndroidSigningSettings(settings).certificateSha256;
  requireRunnerTemp(runnerTemp);
  if(dirname(dirname(apk))!==runnerTemp||!privateDirectory(dirname(apk))||
    !/^tanik-signing-intake\.[A-Za-z0-9_-]+$/.test(dirname(apk).slice(runnerTemp.length+1))||
    apk!==join(dirname(apk),'Tanik-debug.apk'))throw Error('Private measured APK intake required.');
  const before=hashApk(apk);
  requirePreverifiedInput(context,receipt,preflight,before);
  if(expected===receipt.inputCertificateSha256)throw Error('Expected distinct ephemeral and persistent certificates.');
  sdk=realpathSync(sdk);
  const apksigner=regular(join(sdk,'build-tools/37.0.0/apksigner'));
  const zipalign=regular(join(sdk,'build-tools/37.0.0/zipalign'));
  const out=mkdtempSync(join(runnerTemp,'tanik-test-signed.'));
  let accepted=false;
  try{
    if(!privateDirectory(out))throw Error('Private signing output required.');
    const finalApk=join(out,'Tanik-debug.apk');
    const publicEnv=toolEnv(out,realpathSync(javaHome));
    run(zipalign,['-c','-P','16','4',apk],out,publicEnv);
    withVerifiedKey({settings,runnerTemp,javaHome},({path,secretEnv,dir})=>{
      // Existing input is already zipaligned; apksigner replaces signatures.
      // Explicit single signer, separate output, no v4 sidecar or lineage.
      run(apksigner,['sign','--ks',path,'--ks-type','JKS','--ks-key-alias','tanik-test',
        '--ks-pass','env:'+STORE,'--key-pass','env:'+KEY,'--v2-signing-enabled','true',
        '--v3-signing-enabled','true','--v4-signing-enabled','false','--out',finalApk,apk],dir,secretEnv);
    });
    // The private key directory and password env are gone before public checks.
    const after=hashApk(finalApk);
    const inputNow=hashApk(apk);
    if(inputNow.sha256!==before.sha256||inputNow.bytes!==before.bytes||
      after.sha256===before.sha256||JSON.stringify(readdirSync(out))!==JSON.stringify(['Tanik-debug.apk']))throw Error('Unexpected signing output.');
    const signatures=run(apksigner,['verify','--verbose','--print-certs','--print-certs-pem',finalApk],out,publicEnv);
    verifyCertificate(signatures,expected);
    if(!/^Verified using v[23] scheme .*: true\s*$/m.test(signatures))throw Error('Modern signature required.');
    run(zipalign,['-c','-P','16','4',finalApk],out,publicEnv);
    const measured=hashApk(finalApk);
    if(measured.sha256!==after.sha256||measured.bytes!==after.bytes)throw Error('Signed APK changed.');
    accepted=true;
    return Object.freeze({directory:out,apk:finalApk,sha256:after.sha256,bytes:after.bytes,
      certificateSha256:expected,signingMode:'persistent-test',fullIntegrityAccepted:false,deviceAccepted:false});
  }finally{
    if(!accepted)rmSync(out,{recursive:true,force:true});
  }
}
