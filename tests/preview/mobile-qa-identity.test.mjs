import expoProject from '../../config/expo-project.cjs';
const { resolveExpoProject } = expoProject;
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { QA_IDENTITY, createMobileQaConfig, validateMobileQaConfig, signingDecision, isQaProviderAuthority } from '../../scripts/native/mobile-qa-identity.mjs';

const require = createRequire(import.meta.url);
const project = () => ({
  "owner": "tnyx-23",
  "slug": "tanik",
  "projectId": "2c9820da-ab05-4bd0-9cf5-f6c646667cc5",
  "androidPackage": "com.tanik",
  "iosBundleIdentifier": "com.tanik"
});
function withProductionExpoIdentity(run) {
  const keys = { EXPO_OWNER: project().owner, EXPO_SLUG: project().slug,
    EAS_PROJECT_ID: project().projectId };
  const before = Object.fromEntries(Object.keys(keys).map(key => [key, process.env[key]]));
  try {
    Object.assign(process.env, keys);
    return run();
  } finally {
    for (const key of Object.keys(keys)) {
      if (before[key] === undefined) delete process.env[key];
      else process.env[key] = before[key];
    }
  }
}
function fixture(){
  return {name:'Tanik',slug:'tanik',owner:'tnyx-23',version:'0.1.0',
    platforms:['ios','android'],userInterfaceStyle:'automatic',
    plugins:['expo-router',['expo-splash-screen',{backgroundColor:'#F5FAF7'}]],
    runtimeVersion:{policy:'fingerprint'},
    updates:{url:'https://u.expo.dev/2c9820da-ab05-4bd0-9cf5-f6c646667cc5',requestHeaders:{'expo-channel-name':'tk-preview'}},
    extra:{eas:{projectId:'2c9820da-ab05-4bd0-9cf5-f6c646667cc5'}},
    android:{package:'com.tanik',intentFilters:[{action:'VIEW'}],googleServicesFile:'./service.json'},
    ios:{bundleIdentifier:'com.tanik'},_internal:{projectRoot:'/example'}};
}

test("Standalone config uses canonical Tanik identity, Android only", function(){
  const qa=createMobileQaConfig(fixture(),project());
  assert.equal(qa.android.package,'com.tanik');
  assert.equal(qa.name,'Tanik');assert.equal(qa.slug,'tanik');assert.equal(qa.scheme,'tanik');
  assert.deepEqual(qa.platforms,['android']);assert.equal(qa.android.allowBackup,false);
  assert.equal(qa.extra.mobileQa.productionDataAllowed,false);
});

test("QA removes production update identity and deep-link/service overrides", function(){
  const qa=createMobileQaConfig(fixture(),project());
  assert.deepEqual(qa.updates,{enabled:false,checkAutomatically:'NEVER',useEmbeddedUpdate:true});
  for(const key of ['owner','runtimeVersion','sdkVersion','ios','_internal'])assert.ok(!(key in qa));
  for(const key of ['intentFilters','googleServicesFile'])assert.ok(!(key in qa.android));
  assert.ok(!('eas' in qa.extra));
});

test("QA preserves app UI/plugin config without mutating the production snapshot", function(){
  const original=fixture(),snapshot=JSON.stringify(original);
  const qa=createMobileQaConfig(original,project());
  assert.deepEqual(qa.plugins,original.plugins);
  assert.equal(qa.userInterfaceStyle,original.userInterfaceStyle);
  qa.plugins[1][1].backgroundColor='#FFFFFF';
  assert.equal(JSON.stringify(original),snapshot);
});

test("fail closed for drifted project or resolved production identity", function(){
  for(const key of Object.keys(project()))assert.throws(()=>createMobileQaConfig(fixture(),{...project(),[key]:'other'}));
  for(const edit of [c=>{c.owner='other';},c=>{c.slug='other';},c=>{c.android.package='com.other.app';},c=>{c.ios.bundleIdentifier='other';},c=>{c.extra.eas.projectId='other';},c=>{c.updates.url='https://other.example';},c=>{c.extra.unreviewed='other';}]){
    const c=fixture();edit(c);assert.throws(()=>createMobileQaConfig(c,project()));
  }
});

test('reject legacy project and resolved platform identifiers independently', () => {
  for(const legacy of ['com.tanik.tio','com.tanik.tio.qa']){
    for(const field of ['androidPackage','iosBundleIdentifier']){
      assert.throws(()=>createMobileQaConfig(fixture(),{...project(),[field]:legacy}),/Unexpected source project identity/);
    }
    for(const platform of ['android','ios']){
      const original=fixture();
      original[platform][platform==='android'?'package':'bundleIdentifier']=legacy;
      assert.throws(()=>createMobileQaConfig(original,project()),/approved production baseline/);
    }
  }
});

test("QA isolation validation rejects reintroduced EAS identity, OTA and production data mode", function(){
  for(const edit of [q=>{q.android.package='com.tanik.tio';},q=>{q.android.allowBackup=true;},q=>{q.owner='tnyx-23';},q=>{q.extra.eas={projectId:'other'};},q=>{q.updates.url='https://other.example';},q=>{q.updates.enabled=true;},q=>{q.updates.requestHeaders={};},q=>{q.extra.mobileQa.productionDataAllowed=true;},q=>{q.android.intentFilters=[];},q=>{q.scheme='tanik-qa';},q=>{q.android.package='com.tanik.tio.qa';},q=>{q.name='Tanik QA';},q=>{q.slug='tanik-qa';},q=>{q.platforms=['android','ios'];}]){
    const qa=createMobileQaConfig(fixture(),project());edit(qa);assert.throws(()=>validateMobileQaConfig(qa));
  }
});

test('standalone authority policy excludes legacy descendants and resolves only preparation placeholders', () => {
  for(const value of ['com.tanik.FileSystemFileProvider','com.tanik.androidx-startup','com.tanik.expo.modules.provider'])assert.equal(isQaProviderAuthority(value),true);
  for(const value of ['com.tanik','com.tanik.','com.tanik..provider','com.tanik.tio','com.tanik.tio.provider','com.tanik.tio.qa.provider','com.tanik.TIO.provider','com.tanikx.provider','com.tanik. provider','${applicationId}.provider',null])assert.equal(isQaProviderAuthority(value),false);
  assert.equal(isQaProviderAuthority('${applicationId}.provider',true),true);
  assert.equal(isQaProviderAuthority('${applicationId}.tio.provider',true),false);
  assert.equal(isQaProviderAuthority('${applicationId}.tio.qa.provider',true),false);
});

test("ephemeral signing only admits fresh install or measured same-certificate upgrade candidate", function(){
  const a='a'.repeat(64),b='b'.repeat(64);
  assert.equal(signingDecision({installedCertificate:null,candidateCertificate:a}),'fresh-install-only');
  assert.equal(signingDecision({installedCertificate:a,candidateCertificate:a}),'same-certificate-upgrade-candidate');
  assert.equal(signingDecision({installedCertificate:a,candidateCertificate:b}),'blocked-certificate-mismatch');
  for(const x of [undefined,'', 'unverified','a'.repeat(63)])assert.throws(()=>signingDecision({installedCertificate:x,candidateCertificate:a}));
  assert.throws(()=>signingDecision({installedCertificate:null,candidateCertificate:'unknown'}));
});

test('actual repository Expo Go and native config stay unchanged after QA projection', () => withProductionExpoIdentity(() => {
  const app = JSON.parse(readFileSync(new URL('../../app.json', import.meta.url), 'utf8')).expo;
  const actualProject = { ...JSON.parse(readFileSync(new URL('../../config/expo-project.json', import.meta.url), 'utf8')), ...resolveExpoProject() };
  const resolveConfig = require('../../app.config.js');
  const before = process.env.TANIK_EXPO_GO_PREVIEW;
  try {
    process.env.TANIK_EXPO_GO_PREVIEW = '0';
    const original = resolveConfig({config:app});
    const qa = createMobileQaConfig(original, actualProject);
    assert.equal(qa.android.package, QA_IDENTITY.androidPackage);
    assert.equal(actualProject.androidPackage,'com.tanik');
    assert.equal(actualProject.iosBundleIdentifier,'com.tanik');
    assert.equal(original.android.package,'com.tanik');
    assert.equal(original.ios.bundleIdentifier,'com.tanik');
    assert.equal(original.extra.eas.projectId, actualProject.projectId);
    assert.equal(original.runtimeVersion.policy, 'fingerprint');
    assert.equal(original.updates.url, 'https://u.expo.dev/'+actualProject.projectId);
    process.env.TANIK_EXPO_GO_PREVIEW = '1';
    const go = resolveConfig({config:app});
    assert.equal(go.runtimeVersion.policy,'sdkVersion');
    assert.equal(go.slug,actualProject.slug);
    assert.equal(go.android.package,'com.tanik');
    assert.equal(go.ios.bundleIdentifier,'com.tanik');
    assert.equal(go.extra.eas.projectId,actualProject.projectId);
    const eas = JSON.parse(readFileSync(new URL('../../eas.json', import.meta.url), 'utf8'));
    assert.equal(eas.build.preview.channel,'tk-preview');
    assert.equal(eas.build.preview.distribution,'internal');
    assert.equal(eas.build.preview.environment,'preview');
    assert.equal(eas.build.preview.android.buildType,'apk');
  } finally {
    if (before === undefined) delete process.env.TANIK_EXPO_GO_PREVIEW;
    else process.env.TANIK_EXPO_GO_PREVIEW = before;
  }
}));
