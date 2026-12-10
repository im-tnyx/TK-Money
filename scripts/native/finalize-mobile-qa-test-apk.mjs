import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { QA_IDENTITY } from './mobile-qa-identity.mjs';
import { QA_BUILD_TOOLCHAIN, signingInputArtifactName, persistentTestArtifactName, stageFiles, checkStagedFiles } from './stage-mobile-qa-artifact.mjs';
import { FINAL_CHECKS } from './verify-mobile-qa-apk.mjs';
import { receiveSigningInput, snapshotApk, inspectSigningApk, requireUnchangedApkPayload } from './inspect-mobile-qa-signing-input.mjs';
import { requirePreverifiedInput } from './sign-mobile-qa-test-apk.mjs';

const MAX_APK=512*1024*1024;
const PREPARED=['templateSha256','manifestSha256','hostSha256','appGradleSha256','signedGradleSha256'];
const digest=v=>typeof v==='string'&&v.length===64&&!/[^0-9a-f]/.test(v);
const size=v=>Number.isSafeInteger(v)&&v>0&&v<=MAX_APK;
const sameMeasure=(v,sha,bytes)=>v?.apkSha256===sha&&v.apkBytes===bytes;

// Pure constructor; only independently measured native verification and
// authenticated handoff receipts are accepted by the actual caller below.
export function persistentBuildInfo({context:c,info,receipt,preflight,signed,postflight,before,after,expectedCertificate}){
  const name=persistentTestArtifactName(c),a=info?.apk,prepared=info?.prepared,t=info?.toolchain;
  if(!digest(expectedCertificate)||!digest(receipt?.inputInfoSha256)||
    !Number.isSafeInteger(receipt.archiveBytes)||receipt.archiveBytes<1||receipt.archiveBytes>1024*1024*1024||
    typeof receipt.artifactId!=='string'||!receipt.artifactId||/[^0-9]/.test(receipt.artifactId)||
    receipt.artifactId[0]==='0'||!Number.isSafeInteger(Number(receipt.artifactId))||
    info?.schemaVersion!==2||info.repository!==c.repository||info.platform!=='android'||info.buildMode!=='build'||
    info.artifact?.name!==signingInputArtifactName(c)||info.artifact.role!=='signing-input'||info.artifact.retentionDays!==1||
    info.source?.kind!=='main'||info.source.prNumber!==null||info.source.sha!==c.sourceSha||
    info.source.baseSha!==c.baseSha||info.source.orchestrationSha!==c.orchestrationSha||
    info.source.manifestSha256!==c.manifestDigest||info.source.lockSha256!==c.lockDigest||
    info.run?.id!==c.runId||info.run.number!==c.runNumber||info.run.attempt!==c.attempt||
    info.dataMode!=='synthetic-only'||info.allowBackup!==false||info.otaEnabled!==false||
    info.deviceAccepted!==false||info.fullIntegrityAccepted!==true||
    !info.checks||Object.keys(info.checks).length!==FINAL_CHECKS.length||FINAL_CHECKS.some(k=>info.checks[k]!==true)||
    a?.name!=='Tanik-debug.apk'||a.package!==QA_IDENTITY.androidPackage||a.label!==QA_IDENTITY.name||
    a.variant!=='debug'||a.abi!=='arm64-v8a'||a.signingMode!=='ephemeral-debug'||
    a.certificateSha256!==receipt.inputCertificateSha256||a.sha256!==receipt.inputApkSha256||
    a.bytes!==receipt.inputApkBytes||a.bundleSha256!==receipt.bundleSha256||a.versionCode!==receipt.versionCode||
    !Number.isSafeInteger(a.versionCode)||a.versionCode<1||a.versionCode>2100000000||
    typeof a.versionName!=='string'||/[^0-9.]/.test(a.versionName)||!/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(a.versionName)||
    !size(a.bundleBytes)||a.bundleBytes<100||
    Object.entries(QA_BUILD_TOOLCHAIN).some(([k,v])=>t?.[k]!==v)||
    typeof t?.javaVersion!=='string'||/[^0-9.]/.test(t.javaVersion)||!/^17(?:\.\d+){0,3}$/.test(t.javaVersion)||
    PREPARED.some(k=>!digest(prepared?.[k])))throw Error('Invalid authenticated intermediate build evidence.');
  requirePreverifiedInput(c,receipt,preflight,{sha256:before?.apkSha256,bytes:before?.apkBytes});
  if(preflight.nativeLibraryCount!==info.nativeLibraryCount||preflight.minNativeLoadAlignment!==info.minNativeLoadAlignment||
    !signed||signed.signingMode!=='persistent-test'||signed.fullIntegrityAccepted!==false||signed.deviceAccepted!==false||
    !digest(signed.sha256)||!size(signed.bytes)||signed.sha256===receipt.inputApkSha256||
    expectedCertificate===receipt.inputCertificateSha256||signed.certificateSha256!==expectedCertificate||
    !sameMeasure(postflight,signed.sha256,signed.bytes)||!sameMeasure(after,signed.sha256,signed.bytes)||
    postflight.certificateSha256!==expectedCertificate||postflight.bundleSha256!==receipt.bundleSha256||
    postflight.nativeLibraryCount!==preflight.nativeLibraryCount||
    postflight.minNativeLoadAlignment!==preflight.minNativeLoadAlignment)throw Error('Final signed APK evidence mismatch.');
  requireUnchangedApkPayload(before,after);
  return {schemaVersion:3,artifact:{name,role:'persistent-test',retentionDays:7},repository:c.repository,platform:'android',buildMode:'build',
    source:{kind:'main',prNumber:null,sha:c.sourceSha,baseSha:c.baseSha,orchestrationSha:c.orchestrationSha,
      manifestSha256:c.manifestDigest,lockSha256:c.lockDigest},run:{id:c.runId,number:c.runNumber,attempt:c.attempt},
    toolchain:{...QA_BUILD_TOOLCHAIN,javaVersion:t.javaVersion},
    input:{artifactId:receipt.artifactId,archiveSha256:receipt.archiveSha256,archiveBytes:receipt.archiveBytes,
      buildInfoSha256:receipt.inputInfoSha256,apkSha256:receipt.inputApkSha256,apkBytes:receipt.inputApkBytes,
      certificateSha256:receipt.inputCertificateSha256,signingMode:'ephemeral-debug'},
    apk:{name:'Tanik-debug.apk',package:QA_IDENTITY.androidPackage,label:QA_IDENTITY.name,variant:'debug',abi:'arm64-v8a',
      versionName:a.versionName,versionCode:a.versionCode,sha256:signed.sha256,bytes:signed.bytes,
      certificateSha256:expectedCertificate,signingMode:'persistent-test',bundleSha256:receipt.bundleSha256,bundleBytes:a.bundleBytes},
    prepared:Object.fromEntries(PREPARED.map(k=>[k,prepared[k]])),
    nativeLibraryCount:postflight.nativeLibraryCount,minNativeLoadAlignment:postflight.minNativeLoadAlignment,
    checks:{...Object.fromEntries(FINAL_CHECKS.map(k=>[k,true])),inputArchiveVerified:true,payloadUnchanged:true,expectedPersistentSigner:true},
    allowBackup:false,otaEnabled:false,dataMode:'synthetic-only',fullIntegrityAccepted:true,deviceAccepted:false};
}
function requirePrivateDirectory(directory,parent,prefix){
  if(typeof directory!=='string'||dirname(directory)!==parent||!directory.startsWith(parent+sep+prefix)||
    realpathSync(directory)!==directory||!lstatSync(directory).isDirectory()||(lstatSync(directory).mode&0o077)!==0){
    throw Error('Private runner directory required.');
  }
}
function readTrusted(root,name,sha){
  const path=join(root,name);
  if(realpathSync(path)!==path||!lstatSync(path).isFile()||lstatSync(path).size<1||lstatSync(path).size>16*1024*1024){
    throw Error('Invalid trusted lock or manifest.');
  }
  const bytes=readFileSync(path);
  if(createHash('sha256').update(bytes).digest('hex')!==sha)throw Error('Trusted source digest mismatch.');
  return bytes;
}
export function trustedSigningNotifications(orchestration,runnerTemp,c){
  if(realpathSync(orchestration)!==orchestration||!lstatSync(orchestration).isDirectory()||
    orchestration===runnerTemp||orchestration.startsWith(runnerTemp+sep)||runnerTemp.startsWith(orchestration+sep)){
    throw Error('Separate trusted orchestration checkout required.');
  }
  const git=args=>execFileSync('/usr/bin/git',['-c','core.hooksPath=/dev/null','-c','core.fsmonitor=false',...args],
    {cwd:orchestration,env:{PATH:'/usr/bin:/bin',HOME:runnerTemp,GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:'/dev/null',GIT_OPTIONAL_LOCKS:'0'},
      encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:30000,maxBuffer:1024*1024});
  if(git(['rev-parse','HEAD']).trim()!==c.orchestrationSha||git(['status','--porcelain=v1','--untracked-files=all'])!==''){
    throw Error('Trusted main checkout changed.');
  }
  readTrusted(orchestration,'package.json',c.manifestDigest);
  const lock=JSON.parse(readTrusted(orchestration,'package-lock.json',c.lockDigest).toString('utf8'));
  const n=lock.packages?.['node_modules/expo-notifications'];
  if(n&&n.version!=='58.1.11')throw Error('Unreviewed notifications baseline.');
  return Boolean(n);
}

// Separate credential-free step AFTER the signer process has exited.
// Reopen the authenticated archive and inspect both APKs independently.
export function finalizePersistentTestApk({context,upload,artifact,archive,signed,expectedCertificate,runnerTemp,orchestration}){
  persistentTestArtifactName(context);
  if(!digest(expectedCertificate)||realpathSync(runnerTemp)!==runnerTemp||!lstatSync(runnerTemp).isDirectory())throw Error('Invalid finalization context.');
  let intake,stage,accepted=false;
  try{
    intake=receiveSigningInput({context,upload,artifact,archive,runnerTemp});
    requirePrivateDirectory(signed?.directory,runnerTemp,'tanik-test-signed.');
    if(signed.apk!==join(signed.directory,'Tanik-debug.apk')||
      JSON.stringify(readdirSync(signed.directory))!==JSON.stringify(['Tanik-debug.apk']))throw Error('Unexpected signer output.');
    const notifications=trustedSigningNotifications(orchestration,runnerTemp,context),before=intake.snapshot;
    const preflight=inspectSigningApk({apk:intake.apk,expectedCertificate:intake.receipt.inputCertificateSha256,
      info:intake.info,notifications,expectedSnapshot:before});
    const after=snapshotApk(signed.apk);
    const postflight=inspectSigningApk({apk:signed.apk,expectedCertificate,info:intake.info,notifications,expectedSnapshot:after});
    const info=persistentBuildInfo({context,info:intake.info,receipt:intake.receipt,preflight,signed,postflight,before,after,expectedCertificate});
    stage=mkdtempSync(join(runnerTemp,'tanik-test-final.'));
    requirePrivateDirectory(stage,runnerTemp,'tanik-test-final.');
    stageFiles(signed.apk,stage,info);
    checkStagedFiles(stage,info);
    if(trustedSigningNotifications(orchestration,runnerTemp,context)!==notifications)throw Error('Trusted source changed.');
    accepted=true;
    return {directory:stage,info};
  }catch{
    throw Error('Persistent test APK final verification rejected.');
  }finally{
    if(intake)rmSync(intake.directory,{recursive:true,force:true});
    if(stage&&!accepted)rmSync(stage,{recursive:true,force:true});
  }
}
