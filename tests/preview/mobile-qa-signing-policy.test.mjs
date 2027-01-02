import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { SIGNING_ENVIRONMENT, requireSigningAdmission, validateAndroidSigningSettings,
  validateSigningArtifactMetadata, validateSigningHandoff, requireUpgradeCandidate } from '../../scripts/native/mobile-qa-signing-policy.mjs';
import { artifactName, signingInputArtifactName, persistentTestArtifactName, checksumText } from '../../scripts/native/stage-mobile-qa-artifact.mjs';
import { FINAL_CHECKS } from '../../scripts/native/verify-mobile-qa-apk.mjs';

const SHA='a'.repeat(40),CERT='b'.repeat(64),ARCHIVE='c'.repeat(64);
function context(){
  return {repository:'im-tnyx/TK-Money',source:'main',platform:'android',mode:'build',
    sourceSha:SHA,baseSha:SHA,orchestrationSha:SHA,prNumber:'',
    runId:'123',runNumber:'9',attempt:'1',manifestDigest:'d'.repeat(64),lockDigest:'e'.repeat(64)};
}
function runtime(){
  return {MOBILE_SIGNING_ENABLED:'true',QA_SIGNING:'persistent-test',GITHUB_REPOSITORY:'im-tnyx/TK-Money',
    GITHUB_REPOSITORY_ID:'1475367706',GITHUB_REPOSITORY_OWNER_ID:'271889561',
    GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_ACTOR:'im-tnyx',
    GITHUB_ACTOR_ID:'271889561',GITHUB_TRIGGERING_ACTOR:'im-tnyx',GITHUB_SHA:SHA,
    GITHUB_RUN_ID:'123',GITHUB_RUN_NUMBER:'9',GITHUB_RUN_ATTEMPT:'1'};
}
const main=()=>({ref:'refs/heads/main',object:{type:'commit',sha:SHA}});
function settings(){
  // Fake base64 bytes and passwords, not a real JKS or key.
  return {MOBILE_SIGNING_ENABLED:'true',ANDROID_KEYSTORE_BASE64:'A'.repeat(64),
    ANDROID_KEYSTORE_PASSWORD:'synthetic-store',ANDROID_KEY_PASSWORD:'synthetic-key',
    ANDROID_KEY_ALIAS:'tanik-test',ANDROID_CERT_SHA256:CERT};
}
function handoff(){
  const c=context(),name=signingInputArtifactName(c),upload={id:'321',digest:ARCHIVE};
  const artifact={id:321,name,expired:false,size_in_bytes:3000,digest:'sha256:'+ARCHIVE,
    workflow_run:{id:123,repository_id:1475367706,head_repository_id:1475367706,head_branch:'main',head_sha:SHA}};
  const measured={archiveSha256:ARCHIVE,archiveBytes:3000,apkSha256:'f'.repeat(64),apkBytes:2000,infoSha256:'1'.repeat(64)};
  const info={schemaVersion:2,repository:c.repository,platform:'android',buildMode:'build',artifact:{name,retentionDays:1,role:'signing-input'},
    source:{kind:'main',prNumber:null,sha:SHA,baseSha:SHA,orchestrationSha:SHA,manifestSha256:c.manifestDigest,lockSha256:c.lockDigest},
    run:{id:c.runId,number:c.runNumber,attempt:c.attempt},dataMode:'synthetic-only',allowBackup:false,otaEnabled:false,
    fullIntegrityAccepted:true,deviceAccepted:false,checks:Object.fromEntries(FINAL_CHECKS.map(key=>[key,true])),
    apk:{name:'Tanik-debug.apk',package:'com.tanik',label:'Tanik',variant:'debug',abi:'arm64-v8a,x86_64',
      signingMode:'ephemeral-debug',sha256:measured.apkSha256,bytes:measured.apkBytes,certificateSha256:'2'.repeat(64),
      bundleSha256:'3'.repeat(64),bundleBytes:500,versionCode:1,versionName:'0.1.0'}};
  return {c,upload,artifact,measured,info,sums:checksumText(measured.apkSha256,measured.infoSha256)};
}
const validate=x=>validateSigningHandoff(x.c,x.upload,x.artifact,x.measured,x.info,x.sums);

test('persistent signing is disabled unless explicitly enabled and main is current',()=>{
  assert.equal(SIGNING_ENVIRONMENT,'mobile-signing');
  assert.equal(requireSigningAdmission(context(),runtime(),main()),true);
  for(const value of [undefined,'','false','True',' true ',true,'1']){
    assert.throws(()=>requireSigningAdmission(context(),{...runtime(),MOBILE_SIGNING_ENABLED:value},main()),/disabled/);
  }
  for(const change of [{source:'pr',sourceSha:'4'.repeat(40),prNumber:'31'},{platform:'ios'},{mode:'release'},{attempt:'2'}]){
    assert.throws(()=>requireSigningAdmission({...context(),...change},runtime(),main()));
  }
  assert.throws(()=>requireSigningAdmission(context(),runtime(),{ref:'refs/heads/main',object:{type:'commit',sha:'4'.repeat(40)}}),/Main moved/);
});
test('admission binds owner, workflow ref, commit and run',()=>{
  for(const field of Object.keys(runtime()).filter(k=>k!=='MOBILE_SIGNING_ENABLED')){
    assert.throws(()=>requireSigningAdmission(context(),{...runtime(),[field]:'unexpected'},main()));
  }
});
test('configuration shape rejects placeholders and malformed settings without returning secrets',()=>{
  assert.deepEqual(validateAndroidSigningSettings(settings()),{storeType:'JKS',certificateSha256:CERT});
  assert.throws(()=>validateAndroidSigningSettings({...settings(),MOBILE_SIGNING_ENABLED:'false'}),/disabled/);
  for(const field of Object.keys(settings()).filter(k=>k!=='MOBILE_SIGNING_ENABLED')){
    for(const value of [undefined,'','false']){
      assert.throws(()=>validateAndroidSigningSettings({...settings(),[field]:value}),/Invalid or missing/);
    }
  }
  for(const changes of [{ANDROID_KEYSTORE_BASE64:'A'.repeat(65540)},{ANDROID_KEYSTORE_BASE64:'A'.repeat(62)+'B='},
    {ANDROID_KEYSTORE_BASE64:'A'.repeat(61)+'B=='},{ANDROID_KEYSTORE_BASE64:'A'.repeat(63)+'\n'},
    {ANDROID_CERT_SHA256:CERT.toUpperCase()},{ANDROID_CERT_SHA256:CERT+'\n'},{ANDROID_KEY_ALIAS:'other'},
    {ANDROID_KEY_PASSWORD:'synthetic\nsecret'},{ANDROID_KEYSTORE_PASSWORD:'      '}]){
    assert.throws(()=>validateAndroidSigningSettings({...settings(),...changes}),/Invalid or missing/);
  }
});
test('handoff binds exact artifact and measured bytes and returns narrow receipt',()=>{
  const x=handoff();x.info.secret='not-forwarded';x.artifact.extra='not-forwarded';
  const result=validate(x);
  assert.equal(result.artifactId,'321');assert.equal(result.archiveSha256,ARCHIVE);
  assert.equal(result.archiveBytes,x.measured.archiveBytes);
  assert.equal(result.inputInfoSha256,x.measured.infoSha256);
  assert.deepEqual(validateSigningArtifactMetadata(x.c,x.upload,x.artifact),{artifactId:x.upload.id,archiveSha256:ARCHIVE,archiveBytes:x.measured.archiveBytes});
  assert.equal(result.inputApkSha256,x.measured.apkSha256);
  assert.equal(result.inputCertificateSha256,x.info.apk.certificateSha256);
  assert.ok(!JSON.stringify(result).includes('not-forwarded'));
});
test('handoff rejects cross-run artifact, mismatched upload metadata and measured bytes',()=>{
  for(const edit of [x=>x.upload.id='322',x=>x.upload.digest='4'.repeat(64),x=>x.artifact.id=322,x=>x.artifact.name='other',
    x=>x.artifact.name=artifactName(x.c),x=>x.artifact.name=persistentTestArtifactName(x.c),x=>x.artifact.expired=true,x=>x.artifact.size_in_bytes=0,x=>x.artifact.digest='4'.repeat(64),
    x=>x.artifact.workflow_run.id=124,x=>x.artifact.workflow_run.repository_id=1,x=>x.artifact.workflow_run.head_repository_id=1,
    x=>x.artifact.workflow_run.head_branch='branch',x=>x.artifact.workflow_run.head_sha='4'.repeat(40),
    x=>x.measured.archiveSha256='4'.repeat(64),x=>x.measured.archiveBytes=3001,x=>x.measured.apkSha256='4'.repeat(64),
    x=>x.measured.apkBytes=2001,x=>x.measured.infoSha256='4'.repeat(64),x=>x.sums+='unexpected',
    x=>{x.c.source='pr';x.c.sourceSha='4'.repeat(40);x.c.prNumber='31';}]){
    const x=handoff();edit(x);assert.throws(()=>validate(x));
  }
});
test('handoff rejects unsafe or stale synthetic build evidence',()=>{
  for(const edit of [i=>i.schemaVersion=1,i=>i.artifact.role='final',i=>i.artifact.retentionDays=7,i=>i.source.kind='pr',i=>i.source.prNumber='31',i=>i.source.sha='4'.repeat(40),
    i=>i.source.manifestSha256='4'.repeat(64),i=>i.source.lockSha256='4'.repeat(64),i=>i.run.attempt='2',
    i=>i.buildMode='release',i=>i.platform='ios',i=>i.dataMode='production',i=>i.deviceAccepted=true,
    i=>i.fullIntegrityAccepted=false,i=>i.allowBackup=true,i=>i.otaEnabled=true,i=>delete i.checks.signature,
    i=>i.checks.extra=true,i=>i.checks.elfLoadAlignment16KiB=false,i=>i.apk.package='com.tanik.tio',
    i=>i.apk.variant='release',i=>i.apk.abi='x86_64',i=>i.apk.abi='arm64-v8a',i=>i.apk.abi='x86_64,arm64-v8a',i=>i.apk.signingMode='persistent-test',
    i=>i.apk.certificateSha256='false',i=>i.apk.bundleSha256='false',i=>i.apk.versionCode=0]){
    const x=handoff();edit(x.info);assert.throws(()=>validate(x));
  }
});
test('upgrade requires same package and expected cert with increasing version',()=>{
  const installed={package:'com.tanik',certificateSha256:CERT,versionCode:1},candidate={...installed,versionCode:2};
  assert.equal(requireUpgradeCandidate(installed,candidate,CERT),true);
  for(const bad of [{versionCode:0},{versionCode:1},{package:'com.tanik.tio'},{certificateSha256:'4'.repeat(64)}]){
    assert.throws(()=>requireUpgradeCandidate(installed,{...candidate,...bad},CERT));
  }
  assert.throws(()=>requireUpgradeCandidate({...installed,certificateSha256:undefined},candidate,CERT));
  assert.throws(()=>requireUpgradeCandidate(installed,candidate,'false'));
});
test('B1 keeps protected credentials out of the existing build workflow',()=>{
  const workflow=readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml',import.meta.url),'utf8').replace(/\r\n/g,'\n').split('\n  sign:\n')[0];
  const policy=readFileSync(new URL('../../scripts/native/mobile-qa-signing-policy.mjs',import.meta.url),'utf8');
  assert.doesNotMatch(workflow,/MOBILE_SIGNING_ENABLED|ANDROID_KEYSTORE_BASE64|environment:\s*mobile-signing|mobile-qa-signing-policy/);
  assert.doesNotMatch(policy,/process\.env|node:child_process|node:fs|fetch\(/);
});

test('signer rejects cross-name receipts even for identical run IDs, content digests and HEADs', () => {
  const x = handoff();
  x.c.repository = 'im-tnyx/tnik';
  assert.throws(() => requireSigningAdmission(x.c, runtime(), main()));
  assert.equal(requireSigningAdmission(x.c, { ...runtime(), GITHUB_REPOSITORY: x.c.repository }, main()), true);
  assert.throws(() => validate(x));
  x.info.repository = x.c.repository;
  assert.doesNotThrow(() => validate(x));
  x.artifact.workflow_run.head_repository_id = 1;
  assert.throws(() => validate(x));
});
