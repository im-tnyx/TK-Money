import { isActionsRepository } from './repository-identity.mjs';
import { appendFileSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { githubApi } from './select-mobile-qa-source.mjs';
import { requireSigningAdmission, validateSigningArtifactMetadata } from './mobile-qa-signing-policy.mjs';
import { persistentTestArtifactName, checkStagedFiles } from './stage-mobile-qa-artifact.mjs';
import { downloadSigningInput } from './download-mobile-qa-signing-input.mjs';
import { receiveSigningInput, inspectSigningApk } from './inspect-mobile-qa-signing-input.mjs';
import { signVerifiedTestApk } from './sign-mobile-qa-test-apk.mjs';
import { finalizePersistentTestApk, trustedSigningNotifications } from './finalize-mobile-qa-test-apk.mjs';

const SECRET_KEYS=['ANDROID_KEYSTORE_BASE64','ANDROID_KEYSTORE_PASSWORD','ANDROID_KEY_ALIAS','ANDROID_KEY_PASSWORD'];
const FORBIDDEN=['IOS_CERTIFICATE_BASE64','IOS_CERTIFICATE_PASSWORD','IOS_PROVISIONING_PROFILE_BASE64',
  'EXPO_TOKEN','TANIK_QA_KEYSTORE','TANIK_QA_KEY_PASSWORD','TANIK_TEST_STORE_PASSWORD','TANIK_TEST_KEY_PASSWORD','GITHUB_TOKEN'];
const PHASES=['download','inspect','authorize','sign','finalize','verify-main'];
const LIVE=['download','authorize','verify-main'];
const WORKFLOW='/.github/workflows/mobile-qa-build.yml@refs/heads/main';
const hex=v=>typeof v==='string'&&v.length===64&&!/[^0-9a-f]/.test(v);
const number=v=>typeof v==='string'&&v.length>0&&v[0]!=='0'&&!/[^0-9]/.test(v)&&Number.isSafeInteger(Number(v));

// Pure workflow binding and step-level credential separation. No arbitrary
// workflow input selects a tool, key path, artifact ID or state directory.
export function protectedSigningContext(env,phase){
  if(!PHASES.includes(phase)||env.GITHUB_ACTIONS!=='true'||env.RUNNER_ENVIRONMENT!=='github-hosted'||
    env.RUNNER_OS!=='Linux'||!isActionsRepository(env)||env.GITHUB_WORKFLOW_REF!==env.GITHUB_REPOSITORY+WORKFLOW||env.GITHUB_WORKFLOW_SHA!==env.GITHUB_SHA||
    env.MOBILE_SIGNING_ENABLED!=='true'||env.QA_SIGNING!=='persistent-test'||!hex(env.ANDROID_CERT_SHA256)||
    !number(env.GITHUB_RUN_ID)||!number(env.GITHUB_RUN_NUMBER)||!number(env.INPUT_ARTIFACT_ID)||
    typeof env.INPUT_ARTIFACT_DIGEST!=='string'||
    !hex(env.INPUT_ARTIFACT_DIGEST.replace(/^sha256:/,''))){
    throw Error('Approved protected Android signing context required.');
  }
  if(FORBIDDEN.some(k=>env[k]!==undefined)||
    (phase==='sign'?SECRET_KEYS.some(k=>typeof env[k]!=='string'||!env[k]):SECRET_KEYS.some(k=>env[k]!==undefined))||
    (LIVE.includes(phase)?typeof env.GH_TOKEN!=='string'||!env.GH_TOKEN:env.GH_TOKEN!==undefined)){
    throw Error('Unexpected step credentials.');
  }
  const context={repository:env.GITHUB_REPOSITORY,source:env.ADMITTED_SOURCE,platform:env.ADMITTED_PLATFORM,
    mode:env.ADMITTED_MODE,sourceSha:env.ADMITTED_HEAD,baseSha:env.ADMITTED_BASE,orchestrationSha:env.GITHUB_SHA,
    prNumber:env.ADMITTED_PR_NUMBER,runId:env.GITHUB_RUN_ID,runNumber:env.GITHUB_RUN_NUMBER,
    attempt:env.GITHUB_RUN_ATTEMPT,manifestDigest:env.MANIFEST_DIGEST,lockDigest:env.LOCK_DIGEST};
  persistentTestArtifactName(context);
  return {context,upload:{id:env.INPUT_ARTIFACT_ID,digest:env.INPUT_ARTIFACT_DIGEST},expectedCertificate:env.ANDROID_CERT_SHA256};
}
function privateDir(path){
  if(realpathSync(path)!==path||!lstatSync(path).isDirectory()||(lstatSync(path).mode&0o077)!==0)throw Error('Private signing state required.');
}
function readState(dir,name){
  privateDir(dir);
  const path=join(dir,name),st=lstatSync(path);
  if(realpathSync(path)!==path||!st.isFile()||(st.mode&0o077)!==0||st.size<1||st.size>2*1024*1024)throw Error('Invalid signing state.');
  return JSON.parse(readFileSync(path,'utf8'));
}
function writeState(dir,name,value){
  privateDir(dir);
  writeFileSync(join(dir,name),JSON.stringify(value)+'\n',{flag:'wx',mode:0o600});
}
function trustedPaths(env){
  const runnerTemp=realpathSync(env.RUNNER_TEMP),orchestration=realpathSync(env.GITHUB_WORKSPACE);
  if(process.platform!=='linux'||!lstatSync(runnerTemp).isDirectory()||!lstatSync(orchestration).isDirectory())throw Error('Trusted hosted runner required.');
  return {runnerTemp,orchestration};
}
function exactState(state,bound){
  if(JSON.stringify(state.context)!==JSON.stringify(bound.context)||
    JSON.stringify(state.upload)!==JSON.stringify(bound.upload)||state.expectedCertificate!==bound.expectedCertificate){
    throw Error('Signing state no longer matches admitted run.');
  }
  validateSigningArtifactMetadata(bound.context,bound.upload,state.artifact);
}
export async function runProtectedSigning(phase,env=process.env){
  const bound=protectedSigningContext(env,phase);
  const {context,upload,expectedCertificate}=bound;
  const {runnerTemp,orchestration}=trustedPaths(env);
  const dir=join(runnerTemp,'tanik-signing-state-'+context.runId+'-'+context.attempt);
  const notifications=trustedSigningNotifications(orchestration,runnerTemp,context);
  if(phase==='download'){
    const currentMain=githubApi('git/ref/heads/main');
    requireSigningAdmission(context,env,currentMain);
    mkdirSync(dir,{mode:0o700});
    const downloaded=await downloadSigningInput({context,upload,token:env.GH_TOKEN,runnerTemp});
    writeState(dir,'download.json',{...bound,artifact:downloaded.artifact,archive:downloaded.archive,currentMain});
    return;
  }
  const state=readState(dir,'download.json');
  exactState(state,bound);
  requireSigningAdmission(context,env,state.currentMain);
  if(phase==='inspect'){
    const intake=receiveSigningInput({context,upload,artifact:state.artifact,archive:state.archive,runnerTemp});
    const preflight=inspectSigningApk({apk:intake.apk,expectedCertificate:intake.receipt.inputCertificateSha256,
      info:intake.info,notifications,expectedSnapshot:intake.snapshot});
    writeState(dir,'preflight.json',{apk:intake.apk,receipt:intake.receipt,preflight});
    return;
  }
  if(phase==='authorize'){
    const currentMain=githubApi('git/ref/heads/main');
    requireSigningAdmission(context,env,currentMain);
    const measured=readState(dir,'preflight.json');
    writeState(dir,'authorized.json',{currentMain,receipt:measured.receipt});
    return;
  }
  const measured=readState(dir,'preflight.json'),authorized=readState(dir,'authorized.json');
  if(JSON.stringify(authorized.receipt)!==JSON.stringify(measured.receipt))throw Error('Authorized receipt changed.');
  requireSigningAdmission(context,env,authorized.currentMain);
  if(phase==='sign'){
    const settings={MOBILE_SIGNING_ENABLED:env.MOBILE_SIGNING_ENABLED,ANDROID_CERT_SHA256:expectedCertificate,
      ...Object.fromEntries(SECRET_KEYS.map(k=>[k,env[k]]))};
    const sdk=realpathSync(env.ANDROID_HOME);
    if(realpathSync(env.ANDROID_SDK_ROOT)!==sdk)throw Error('Android SDK path mismatch.');
    const signed=signVerifiedTestApk({context,runtime:env,currentMain:authorized.currentMain,settings,
      receipt:measured.receipt,preflight:measured.preflight,apk:measured.apk,runnerTemp,
      javaHome:env.JAVA_HOME,sdk});
    writeState(dir,'signed.json',signed);
    return;
  }
  if(phase==='finalize'){
    const signed=readState(dir,'signed.json');
    const result=finalizePersistentTestApk({context,upload,artifact:state.artifact,archive:state.archive,
      signed,expectedCertificate,runnerTemp,orchestration});
    const name=persistentTestArtifactName(context);
    if(result.info.artifact.name!==name||!env.GITHUB_OUTPUT||/[\r\n]/.test(result.directory))throw Error('Invalid final output.');
    writeState(dir,'final.json',{directory:result.directory,name,info:result.info});
    appendFileSync(env.GITHUB_OUTPUT,'directory='+result.directory+'\nname='+name+'\n');
    return;
  }
  // Last live-main and measured final staging checks before upload.
  const currentMain=githubApi('git/ref/heads/main');
  requireSigningAdmission(context,env,currentMain);
  const ready=readState(dir,'final.json');
  if(ready.name!==persistentTestArtifactName(context)||ready.info?.artifact?.name!==ready.name)throw Error('Final artifact changed.');
  checkStagedFiles(ready.directory,ready.info);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  process.umask(0o077);
  try{
    if(process.argv.length!==3)throw Error('One protected signing phase required.');
    await runProtectedSigning(process.argv[2]);
    console.log('Protected signing phase passed.');
  }catch{
    // Do not print raw errors, file contents, environment, passwords or URLs.
    console.error('Protected Android test signing phase rejected.');
    process.exitCode=1;
  }
}
