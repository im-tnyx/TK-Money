import { actionsRepository, isRepositoryName } from './repository-identity.mjs';
import { validateAcceptance, acceptanceContext } from './qa-acceptance-scope.mjs';
import { isDeepStrictEqual } from 'node:util';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants, copyFileSync, lstatSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { verifyCertificate, verifyBadging } from './compile-mobile-qa-apk.mjs';
import { QA_IDENTITY, QA_ABI, QA_NATIVE_LIBRARY_PATH } from './mobile-qa-identity.mjs';
import { FINAL_CHECKS as CHECKS, REQUIRED_NATIVE_LIBRARIES } from './verify-mobile-qa-apk.mjs';

const DIGEST=/^[a-f0-9]{64}$/,SHA=/^[a-f0-9]{40}$/,NUM=/^[1-9][0-9]*$/;
const PKG=QA_IDENTITY.androidPackage,APK="Tanik-debug.apk",NAMES=Object.freeze([APK,"SHA256SUMS","build-info.json"]);
export const QA_BUILD_TOOLCHAIN=Object.freeze({
  "node": "v24.22.3",
  "npm": "11.19.1",
  "androidPlatform": "android-37.0",
  "buildTools": "37.0.0",
  "ndk": "27.1.12297006",
  "cmake": "3.22.1",
  "gradle": "9.4.1",
  "gradleDistributionSha256": "2ab2958f2a1e51120c326cad6f385153bb11ee93b3c216c5fccebfdfbb7ec6cb",
  "gradleWrapperJarSha256": "55243ef57851f12b070ad14f7f5bb8302daceeebc5bce5ece5fa6edb23e1145c"
});

const FIXED=QA_BUILD_TOOLCHAIN;

function isString(v,re){return typeof v==='string'&&re.test(v);}

export function validateContext(c){
  if(!isRepositoryName(c?.repository)||c.platform!=='android'||c.mode!=='build'||!isString(c.sourceSha,SHA)||!isString(c.baseSha,SHA)||!isString(c.orchestrationSha,SHA)||
    !isString(c.runId,NUM)||!isString(c.runNumber,NUM)||c.attempt!=='1'||!isString(c.manifestDigest,DIGEST)||!isString(c.lockDigest,DIGEST)||
    !((c.source==='main'&&c.prNumber===''&&c.sourceSha===c.baseSha&&c.orchestrationSha===c.baseSha)||
      (c.source==='pr'&&isString(c.prNumber,NUM)&&c.sourceSha!==c.baseSha&&c.orchestrationSha===c.baseSha)||
      (c.source==='candidate'&&isString(c.prNumber,NUM)&&c.sourceSha!==c.baseSha&&c.orchestrationSha===c.sourceSha)))throw Error('Invalid artifact run context.');
  return c;
}

export function artifactName(c){validateContext(c);return (c.source==='candidate'?'Tanik-Android-Candidate-':'Tanik-Android-Build-')+c.sourceSha+'-run-'+c.runId+'-attempt-'+c.attempt;}

function mainArtifactContext(c){
  validateContext(c);
  if(c.source!=='main'||c.sourceSha.length!==40||/[^0-9a-f]/.test(c.sourceSha)||
    /[^0-9]/.test(c.runId)||/[^0-9]/.test(c.runNumber))throw Error('Persistent artifact requires exact main context.');
  return c;
}
export function signingInputArtifactName(c){
  mainArtifactContext(c);
  return artifactName(c).replace('Tanik-Android-Build-','Tanik-Android-Signing-Input-');
}
export function persistentTestArtifactName(c){
  mainArtifactContext(c);
  return artifactName(c).replace('Tanik-Android-Build-','Tanik-Android-Persistent-Test-');
}
function stageRole(c,role){
  if(role==='candidate-validation'&&c.source==='candidate')return {name:artifactName(c),retentionDays:7,role:'candidate-validation'};
  if(role==='ephemeral'&&c.source!=='candidate')return {name:artifactName(c),retentionDays:7};
  if(role==='signing-input')return {name:signingInputArtifactName(c),retentionDays:1,role:'signing-input'};
  throw Error('Unknown ephemeral artifact role.');
}


export function publicBuildInfo(report,compile,context,measured,role='ephemeral'){
  validateAcceptance(report?.acceptance,acceptanceContext(),context?.sourceSha);
  if(!isDeepStrictEqual(report.acceptance,compile?.acceptance))throw Error('Staged acceptance scope mismatch.');
  const c=validateContext(context),s=report?.source,r=report?.run,a=report?.apk,t=report?.toolchain,m=report?.manifest,p=report?.prepared;
  if(report?.schemaVersion!==2||report.repository!==c.repository||report.platform!==c.platform||report.buildMode!==c.mode||s?.kind!==c.source||s.prNumber!==(c.prNumber||null)||s.sha!==c.sourceSha||s.baseSha!==c.baseSha||s.orchestrationSha!==c.orchestrationSha||
    s.manifestSha256!==c.manifestDigest||s.lockSha256!==c.lockDigest||r?.id!==c.runId||r.number!==c.runNumber||r.attempt!==c.attempt||
    report.dataMode!=='synthetic-only'||report.fullIntegrityAccepted!==true||report.deviceAccepted!==false||
    !report.checks||Object.keys(report.checks).length!==CHECKS.length||CHECKS.some(k=>report.checks[k]!==true)||
    m?.allowBackup!==false||m.otaEnabled!==false||!Array.isArray(m.schemes)||!m.schemes.includes(QA_IDENTITY.scheme)||m.schemes.some(x=>![QA_IDENTITY.scheme,PKG].includes(x))||
    !isString(m.legacyBackupResource,/^res\/[A-Za-z0-9_/-]+\.xml$/)||!isString(m.extractionResource,/^res\/[A-Za-z0-9_/-]+\.xml$/)||m.legacyBackupResource===m.extractionResource)throw Error('Missing or mismatched final verification.');
  if(a?.name!=='app-debug.apk'||a.package!==PKG||a.label!==QA_IDENTITY.name||a.variant!=='debug'||a.abi!==QA_ABI||a.signingMode!=='ephemeral-debug'||
    !isString(a.versionName,/^\d{1,6}\.\d{1,6}\.\d{1,6}$/)||!Number.isSafeInteger(a.versionCode)||a.versionCode<1||
    !isString(a.sha256,DIGEST)||!isString(a.certificateSha256,DIGEST)||!isString(a.bundleSha256,DIGEST)||
    !Number.isSafeInteger(a.bytes)||a.bytes<1||!Number.isSafeInteger(a.bundleBytes)||a.bundleBytes<100||
    measured?.sha256!==a.sha256||measured.bytes!==a.bytes)throw Error('Final APK identity or measured bytes mismatch.');
  if(compile?.sourceSha!==c.sourceSha||compile.applicationId!==PKG||compile.label!==QA_IDENTITY.name||compile.mode!=='embedded-development-synthetic-only'||
    compile.abi!==a.abi||compile.variant!==a.variant||compile.signingMode!==a.signingMode||compile.apkName!==a.name||compile.apkBuilt!==true||compile.fullIntegrityAccepted!==false||compile.deviceAccepted!==false||
    compile.versionCode!==a.versionCode||compile.versionName!==a.versionName||compile.certificateSha256!==a.certificateSha256||compile.apkSha256!==a.sha256||compile.apkBytes!==a.bytes||compile.bundleSha256!==a.bundleSha256||compile.signedGradleSha256!==p?.signedGradleSha256)throw Error('Compile evidence does not match final verification.');
  if(Object.entries(FIXED).some(([k,v])=>t?.[k]!==v)||!isString(t?.java,/^openjdk 17(?:\.\d+){0,3}(?:[ +\-][A-Za-z0-9. +\-]+)?$/)||t.java.length>120)throw Error('Unexpected measured toolchain.');
  const javaVersion=t.java.match(/^openjdk (17(?:\.\d+){0,3})/)[1];
  if(['templateSha256','manifestSha256','hostSha256','appGradleSha256','signedGradleSha256'].some(k=>!isString(p?.[k],DIGEST)))throw Error('Missing prepared native provenance.');
  const libs=report.nativeLibraries;
  if(!Array.isArray(libs)||libs.length<REQUIRED_NATIVE_LIBRARIES.length||libs.length>512||libs.some(l=>!isString(l?.name,QA_NATIVE_LIBRARY_PATH)||!isString(l.sha256,DIGEST)||!Number.isSafeInteger(l.bytes)||l.bytes<64||!Number.isSafeInteger(l.loadSegments)||l.loadSegments<1||l.loadSegments>65534||!Number.isSafeInteger(l.minLoadAlignment)||l.minLoadAlignment<16384||(BigInt(l.minLoadAlignment)&(BigInt(l.minLoadAlignment)-1n))!==0n)||
    new Set(libs.map(l=>l.name)).size!==libs.length||!REQUIRED_NATIVE_LIBRARIES.every(name=>libs.some(l=>l.name===name)))throw Error('Missing final native library evidence.');
  // Reconstruct a bounded public schema. Do not copy raw logs, environment,
  // arbitrary verifier fields, input paths or signing material.
  return {acceptance:report.acceptance,schemaVersion:2,artifact:stageRole(c,role),repository:c.repository,platform:c.platform,buildMode:c.mode,
    source:{kind:c.source,prNumber:c.prNumber||null,sha:c.sourceSha,baseSha:c.baseSha,orchestrationSha:c.orchestrationSha,manifestSha256:c.manifestDigest,lockSha256:c.lockDigest},
    run:{id:c.runId,number:c.runNumber,attempt:c.attempt},toolchain:{...FIXED,javaVersion},
    apk:{name:APK,package:PKG,label:QA_IDENTITY.name,variant:'debug',abi:QA_ABI,versionName:a.versionName,versionCode:a.versionCode,sha256:a.sha256,bytes:a.bytes,certificateSha256:a.certificateSha256,signingMode:'ephemeral-debug',bundleSha256:a.bundleSha256,bundleBytes:a.bundleBytes},
    prepared:{templateSha256:p.templateSha256,manifestSha256:p.manifestSha256,hostSha256:p.hostSha256,appGradleSha256:p.appGradleSha256,signedGradleSha256:p.signedGradleSha256},nativeLibraryCount:libs.length,minNativeLoadAlignment:Math.min(...libs.map(l=>l.minLoadAlignment)),
    checks:Object.fromEntries(CHECKS.map(k=>[k,true])),allowBackup:false,otaEnabled:false,dataMode:'synthetic-only',fullIntegrityAccepted:true,deviceAccepted:false};
}

export function checksumText(apkDigest,infoDigest){
  if(!isString(apkDigest,DIGEST)||!isString(infoDigest,DIGEST))throw Error('Invalid checksum.');
  return apkDigest+'  '+APK+'\n'+infoDigest+'  build-info.json\n';
}

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const sha=path=>digest(readFileSync(path));
function regular(root,path){
  const full=join(root,path);
  if(!full.startsWith(root+sep)||realpathSync(full)!==full||!lstatSync(full).isFile())throw Error('Expected regular artifact input.');
  return full;
}
function json(path){
  const bytes=lstatSync(path).size;
  if(bytes<1||bytes>2*1024*1024)throw Error('Invalid evidence size.');
  return JSON.parse(readFileSync(path,'utf8'));
}
function run(cwd,command,args){
  try{return execFileSync(command,args,{cwd,encoding:'utf8',timeout:120000,maxBuffer:4*1024*1024,stdio:['ignore','pipe','pipe']});}
  catch{throw Error('Artifact validation subprocess failed: '+command.split('/').pop());}
}

export function checkStagedFiles(stage,info){
  if(realpathSync(stage)!==stage||!lstatSync(stage).isDirectory()||
    JSON.stringify(readdirSync(stage).sort())!==JSON.stringify([...NAMES].sort()))throw Error('Artifact staging allowlist mismatch.');
  const apk=regular(stage,APK),report=regular(stage,'build-info.json'),sums=regular(stage,'SHA256SUMS');
  if(sha(apk)!==info.apk.sha256||lstatSync(apk).size!==info.apk.bytes||
    readFileSync(report,'utf8')!==JSON.stringify(info,null,2)+'\n'||
    readFileSync(sums,'utf8')!==checksumText(info.apk.sha256,sha(report)))throw Error('Staged artifact digest or content mismatch.');
}

// Called only after successful final verification and certificate recheck.
// Exported for filesystem regression fixtures; not an APK verification API.
export function stageFiles(sourceApk,stage,info){
  if(realpathSync(sourceApk)!==sourceApk||!lstatSync(sourceApk).isFile()||realpathSync(stage)!==stage||!lstatSync(stage).isDirectory()||readdirSync(stage).length!==0)throw Error('Fresh empty artifact directory and regular APK required.');
  if(sha(sourceApk)!==info.apk.sha256||lstatSync(sourceApk).size!==info.apk.bytes)throw Error('Source APK changed before staging.');
  const apk=join(stage,APK),report=join(stage,'build-info.json'),sums=join(stage,'SHA256SUMS');
  copyFileSync(sourceApk,apk,constants.COPYFILE_EXCL);
  writeFileSync(report,JSON.stringify(info,null,2)+'\n',{flag:'wx',mode:0o600});
  writeFileSync(sums,checksumText(info.apk.sha256,sha(report)),{flag:'wx',mode:0o600});
  checkStagedFiles(stage,info);
  if(sha(sourceApk)!==info.apk.sha256)throw Error('Source APK changed during staging.');
}
export function stageMobileQa({workspace,stage,runnerTemp,orchestration,context,role='ephemeral'}){
  const c=validateContext(context),root=realpathSync(workspace),temp=realpathSync(runnerTemp),trusted=realpathSync(orchestration);
  if(root!==workspace||stage!==realpathSync(stage)||!root.startsWith(temp+sep+'tanik-mobile-qa-')||
    !stage.startsWith(temp+sep+'tanik-mobile-qa-artifact.')||root.slice(temp.length+1).includes(sep)||stage.slice(temp.length+1).includes(sep)||
    [root,stage,trusted].some((x,i,all)=>all.some((y,j)=>i!==j&&(x===y||x.startsWith(y+sep)))))throw Error('Separate disposable source, orchestration and artifact directories required.');
  for(const key of ['GH_TOKEN','GITHUB_TOKEN','EXPO_TOKEN','ACTIONS_RUNTIME_TOKEN','GITHUB_OUTPUT','TANIK_QA_KEY_PASSWORD','TANIK_QA_KEYSTORE'])if(process.env[key]!==undefined)throw Error('Unexpected staging credential.');
  if(run(root,'git',['rev-parse','HEAD']).trim()!==c.sourceSha||run(trusted,'git',['rev-parse','HEAD']).trim()!==c.orchestrationSha||
    sha(regular(root,'package.json'))!==c.manifestDigest||sha(regular(root,'package-lock.json'))!==c.lockDigest)throw Error('Source or orchestration changed.');
  const changed=run(root,'git',['diff','--name-only','-z','HEAD']).split('\0').filter(Boolean).sort();
  if(JSON.stringify(changed)!==JSON.stringify(['app.config.js','app.json']))throw Error('Unexpected tracked scratch changes.');
  const apk=regular(root,'android/app/build/outputs/apk/debug/app-debug.apk');
  const report=json(regular(root,'android/tanik-qa-verification.json')),compile=json(regular(root,'android/tanik-qa-apk-evidence.json'));
  const info=publicBuildInfo(report,compile,c,{sha256:sha(apk),bytes:lstatSync(apk).size},role);
  stageFiles(apk,stage,info);
  const sdk=realpathSync(process.env.ANDROID_HOME);
  if(realpathSync(process.env.ANDROID_SDK_ROOT)!==sdk)throw Error('Android SDK path mismatch.');
  const tools=join(sdk,'build-tools/37.0.0'),staged=regular(stage,APK);
  verifyCertificate(run(stage,join(tools,'apksigner'),['verify','--verbose','--print-certs','--print-certs-pem',staged]),info.apk.certificateSha256);
  verifyBadging(run(stage,join(tools,'aapt'),['dump','badging',staged]),info.apk);
  checkStagedFiles(stage,info);
  console.log('Verified three-file QA artifact staged; no device acceptance.');
  return info;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  process.umask(0o077);
  const [workspace,stage,runnerTemp,orchestration,repository,source,platform,mode,sourceSha,baseSha,orchestrationSha,prNumber,runId,runNumber,attempt,manifestDigest,lockDigest,role='ephemeral']=process.argv.slice(2);
  try{
    if(actionsRepository(process.env)!==repository)throw Error('Repository changed after source admission.');
    stageMobileQa({workspace,stage,runnerTemp,orchestration,role,context:{repository,source,platform,mode,sourceSha,baseSha,orchestrationSha,prNumber,runId,runNumber,attempt,manifestDigest,lockDigest}});}
  catch(error){console.error('QA artifact staging stopped: '+error.message);process.exitCode=1;}
}
