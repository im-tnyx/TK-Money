import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { protectedSigningContext } from '../../scripts/native/run-mobile-qa-protected-signing.mjs';

const SHA='a'.repeat(40),DIGEST='b'.repeat(64);
function env(){
  return {GITHUB_ACTIONS:'true',RUNNER_ENVIRONMENT:'github-hosted',RUNNER_OS:'Linux',
    GITHUB_WORKFLOW_REF:'im-tnyx/TK-Money/.github/workflows/mobile-qa-build.yml@refs/heads/main',GITHUB_WORKFLOW_SHA:SHA,
    GITHUB_REPOSITORY_ID:'1475367706',GITHUB_REPOSITORY_OWNER_ID:'271889561',
    GITHUB_SHA:SHA,GITHUB_REPOSITORY:'im-tnyx/TK-Money',QA_SIGNING:'persistent-test',MOBILE_SIGNING_ENABLED:'true',
    ANDROID_CERT_SHA256:DIGEST,GITHUB_RUN_ID:'123',GITHUB_RUN_NUMBER:'1',GITHUB_RUN_ATTEMPT:'1',
    INPUT_ARTIFACT_ID:'456',INPUT_ARTIFACT_DIGEST:DIGEST,ADMITTED_SOURCE:'main',ADMITTED_PLATFORM:'android',
    ADMITTED_MODE:'build',ADMITTED_HEAD:SHA,ADMITTED_BASE:SHA,ADMITTED_PR_NUMBER:'',
    MANIFEST_DIGEST:DIGEST,LOCK_DIGEST:DIGEST};
}
test('protected context requires explicit main route, exact workflow, hosted runner and true switch',()=>{
  const context=protectedSigningContext(env(),'inspect');
  assert.equal(context.context.sourceSha,SHA);assert.equal(context.upload.id,'456');
  for(const change of [{MOBILE_SIGNING_ENABLED:'false'},{MOBILE_SIGNING_ENABLED:'True'},{QA_SIGNING:'ephemeral'},
    {GITHUB_WORKFLOW_REF:'other'},{GITHUB_WORKFLOW_SHA:'c'.repeat(40)},{RUNNER_ENVIRONMENT:'self-hosted'},
    {RUNNER_OS:'Windows'},{ADMITTED_SOURCE:'pr'},{ADMITTED_PLATFORM:'ios'},{ADMITTED_MODE:'release'},
    {GITHUB_RUN_ATTEMPT:'2'},{INPUT_ARTIFACT_ID:'../1'},{INPUT_ARTIFACT_DIGEST:'false'},
    {ANDROID_CERT_SHA256:DIGEST+'\n'}]){
    assert.throws(()=>protectedSigningContext({...env(),...change},'inspect'));
  }
});
test('phase credential boundaries exclude keys from inspection and tokens from signing',()=>{
  const fake={ANDROID_KEYSTORE_BASE64:'synthetic',ANDROID_KEYSTORE_PASSWORD:'synthetic',
    ANDROID_KEY_ALIAS:'tanik-test',ANDROID_KEY_PASSWORD:'synthetic'};
  for(const phase of ['download','authorize','verify-main']){
    assert.throws(()=>protectedSigningContext(env(),phase));
    assert.doesNotThrow(()=>protectedSigningContext({...env(),GH_TOKEN:'synthetic'},phase));
    assert.throws(()=>protectedSigningContext({...env(),GH_TOKEN:'synthetic',...fake},phase));
  }
  for(const phase of ['inspect','finalize']){
    assert.throws(()=>protectedSigningContext({...env(),GH_TOKEN:'synthetic'},phase));
    for(const [k,v] of Object.entries(fake))assert.throws(()=>protectedSigningContext({...env(),[k]:v},phase));
  }
  assert.throws(()=>protectedSigningContext(env(),'sign'));
  assert.doesNotThrow(()=>protectedSigningContext({...env(),...fake},'sign'));
  for(const extra of [{GH_TOKEN:'synthetic'},{IOS_CERTIFICATE_BASE64:'synthetic'},{GITHUB_TOKEN:'synthetic'}]){
    assert.throws(()=>protectedSigningContext({...env(),...fake,...extra},'sign'));
  }
});
test('workflow keeps keys in one main-only protected step and final upload follows verification',()=>{
  const workflow=readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml',import.meta.url),'utf8').replace(/\r\n/g,'\n');
  const parts=workflow.split('\n  sign:\n');
  assert.equal(parts.length,2);const [build,remaining]=parts;
  const sign=remaining.split('\n  google_prepare:\n')[0];
  assert.ok(remaining.includes('\n  google_prepare:\n'));
  assert.doesNotMatch(build,/secrets\.|environment:|MOBILE_SIGNING_ENABLED/);
  assert.match(sign,/needs: \[admit, prepare\]/);
  for(const condition of ["inputs.signing == 'persistent-test'","needs.admit.outputs.signing == 'persistent-test'",
    "needs.admit.outputs.source == 'main'","needs.admit.outputs.platform == 'android'","needs.admit.outputs.mode == 'build'"])assert.ok(sign.includes(condition));
  assert.match(sign,/environment: mobile-signing/);
  assert.match(sign,/permissions:\n      contents: read\n      actions: read/);
  assert.match(sign,/test "\$MOBILE_SIGNING_ENABLED" = true/);
  assert.ok(sign.indexOf('Require enabled approved test signing before checkout')<sign.indexOf('actions/checkout@'));
  assert.doesNotMatch(sign,/npm ci|prepare-mobile-qa-workspace|compile-mobile-qa-apk|pull_request|: write\b|IOS_CERTIFICATE/);
  const steps=sign.split(/\n      - name: /).slice(1);
  const secretSteps=steps.filter(s=>/secrets\./.test(s));
  assert.equal(secretSteps.length,1);
  assert.match(secretSteps[0],/^Sign exact verified APK with Android test key/);
  assert.deepEqual([...secretSteps[0].matchAll(/secrets\.([A-Z0-9_]+)/g)].map(m=>m[1]).sort(),
    ['ANDROID_KEYSTORE_BASE64','ANDROID_KEYSTORE_PASSWORD','ANDROID_KEY_ALIAS','ANDROID_KEY_PASSWORD'].sort());
  assert.doesNotMatch(secretSteps[0],/github\.token|GH_TOKEN/);
  assert.equal((sign.match(/actions\/upload-artifact@/g)||[]).length,1);
  const phases=[' download\n',' inspect\n',' authorize\n',' sign\n',' finalize\n',' verify-main\n','Upload final persistent test artifact'];
  for(let i=1;i<phases.length;i++)assert.ok(sign.indexOf(phases[i-1])>=0&&sign.indexOf(phases[i-1])<sign.indexOf(phases[i]));
  assert.match(sign,/retention-days: 7/);
  assert.doesNotMatch(sign,/continue-on-error|always\(\)|secrets\.IOS_/);
  assert.equal((sign.match(/GH_TOKEN:/g)||[]).length,3);
});

test('a protected job cannot mix workflow names or omit either trusted Actions ID', () => {
  const renamed = { ...env(), GITHUB_REPOSITORY: 'im-tnyx/tnik' };
  assert.throws(() => protectedSigningContext(renamed, 'inspect'));
  renamed.GITHUB_WORKFLOW_REF = renamed.GITHUB_WORKFLOW_REF.replace('TK-Money', 'tnik');
  assert.equal(protectedSigningContext(renamed, 'inspect').context.repository, 'im-tnyx/tnik');
  for (const field of ['GITHUB_REPOSITORY_ID', 'GITHUB_REPOSITORY_OWNER_ID']) {
    assert.throws(() => protectedSigningContext({ ...renamed, [field]: undefined }, 'inspect'));
  }
});
