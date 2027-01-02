import { blockResetOnlyQaDeferredSurfaces } from '../../scripts/native/prepare-mobile-qa-native.mjs';
import expoProject from '../../config/expo-project.cjs';
const { resolveExpoProject } = expoProject;
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, mkdtempSync, writeFileSync, rmSync, realpathSync, symlinkSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { verifyInstalledNativeBaseline } from '../../scripts/native/mobile-qa-native-baseline.mjs';
import { createMobileQaConfig } from '../../scripts/native/mobile-qa-identity.mjs';
import { GRADLE, pinGradleWrapper, patchMainApplication, patchAppGradle, verifyNativeManifest, backupRules, verifyDevelopmentBundle, verifyResolvedConfig, planGradleWrapperRepair, downloadPinnedGradleWrapper, QA_LOCAL_NETWORK_PATH, QA_LOCAL_NETWORK_SOURCE, patchQaLocalNetworkRequest, verifyQaLocalNetworkRequest, blockQaLocalNetwork, verifyQaLocalNetworkManifest } from '../../scripts/native/prepare-mobile-qa-native.mjs';

const productionProject = { owner: 'tnyx-23', slug: 'tanik',
  projectId: '2c9820da-ab05-4bd0-9cf5-f6c646667cc5' };
function withProductionExpoIdentity(run) {
  const keys = { EXPO_OWNER: productionProject.owner, EXPO_SLUG: productionProject.slug,
    EAS_PROJECT_ID: productionProject.projectId };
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

const templateProps="distributionBase=GRADLE_USER_HOME\ndistributionPath=wrapper/dists\ndistributionUrl=https\\://services.gradle.org/distributions/gradle-9.4.1-bin.zip\nnetworkTimeout=10000\nvalidateDistributionUrl=true\nzipStoreBase=GRADLE_USER_HOME\nzipStorePath=wrapper/dists\n";
const hostText="package com.tanik\nclass MainApplication { val host = ExpoReactHostFactory.getDefaultReactHost(\n context = applicationContext,\n packageList = packages\n) }\n";
const factoryText="fun getDefaultReactHost(jsBundleAssetPath: String = \"index.android.bundle\", useDevSupport: Boolean = true) {}";
const gradleText="react {\n autolinkLibrariesWithApp()\n}\nandroid {\n namespace \"com.tanik\"\n defaultConfig {\n applicationId 'com.tanik'\n }\n}\n";
const DOMAINS=["root","file","database","sharedpref","external","device_root","device_file","device_database","device_sharedpref"];
function manifestFixture(){
  return {manifest:{$:{},application:[{$:{'android:name':'.MainApplication','android:allowBackup':'false','android:label':'@string/app_name'},
    'meta-data':[{$:{'android:name':'expo.modules.updates.ENABLED','android:value':'false'}},{$:{'android:name':'expo.modules.updates.EXPO_UPDATES_CHECK_ON_LAUNCH','android:value':'NEVER'}}],
    activity:[{'intent-filter':[{data:[{$:{'android:scheme':'tanik'}}]}]}],provider:[{$:{'android:authorities':'${applicationId}.FileProvider'}}]}]}};
}

test("pin exact official wrapper checksums and reject drift", function(){const result=pinGradleWrapper(templateProps,GRADLE.jarSha256);assert.ok(result.includes('distributionSha256Sum='+GRADLE.distributionSha256));assert.equal(pinGradleWrapper(result,GRADLE.jarSha256),result);for(const text of [templateProps.replace('9.4.1','9.5.0'),templateProps+'distributionUrl=other\n',templateProps+'distributionSha256Sum=bad\n',templateProps+'unknown=value\n'])assert.throws(()=>pinGradleWrapper(text,GRADLE.jarSha256));assert.throws(()=>pinGradleWrapper(templateProps,'a'.repeat(64)));});

test("patch only the expected native host", function(){assert.ok(patchMainApplication(hostText,factoryText).includes('useDevSupport = false,'));assert.throws(()=>patchMainApplication(hostText,'other'));assert.throws(()=>patchMainApplication(hostText.replace('com.tanik','com.tanik.tio'),factoryText));assert.throws(()=>patchMainApplication(patchMainApplication(hostText,factoryText),factoryText));});

test("debug variant consumes embedded JS and rejects identity or variant drift", function(){assert.ok(patchAppGradle(gradleText).includes('debuggableVariants = ["debug"]'));for(const g of [gradleText.replace('com.tanik','com.tanik.tio'),gradleText+'applicationIdSuffix ".bad"\n',gradleText+'react {\n}\n',patchAppGradle(gradleText)])assert.throws(()=>patchAppGradle(g));});

test("manifest permits canonical scheme and dynamic authority, requires backup rules after patch", function(){const xml=manifestFixture(),app=verifyNativeManifest(xml);app.$['android:fullBackupContent']='@xml/tanik_qa_backup_rules';app.$['android:dataExtractionRules']='@xml/tanik_qa_data_extraction_rules';blockQaLocalNetwork(xml);assert.equal(verifyNativeManifest(xml,true),app);assert.throws(()=>verifyNativeManifest(xml));});

test("manifest rejects production schemes, OTA, shared UID, backup and provider drift", function(){for(const edit of [m=>{m.$['android:sharedUserId']='other';},m=>{m.application[0].$['android:allowBackup']='true';},m=>{m.application[0]['meta-data'][0].$['android:value']='true';},m=>{m.application[0]['meta-data'].push({$:{'android:name':'expo.modules.updates.EXPO_UPDATE_URL','android:value':'https://u.expo.dev/other'}});},m=>{m.application[0].activity[0]['intent-filter'][0].data[0].$['android:scheme']='tanik-qa';},m=>{m.application[0].provider[0].$['android:authorities']='com.tanik.tio.provider';},m=>{m.application[0].provider[0].$['android:authorities']='com.tanik.tio.qa.provider';},m=>{m.application[0].provider[0].$['android:authorities']='${applicationId}.tio.provider';},m=>{m.application[0].provider[0].$['android:authorities']='${applicationId}.tio.qa.provider';},m=>{m.application[0].$['android:dataExtractionRules']='@xml/other';}]){const xml=manifestFixture();edit(xml.manifest);assert.throws(()=>verifyNativeManifest(xml));}});

test('SDK 58 SecureStore backup references are accepted only as a complete prebuild pair', () => {
  const xml=manifestFixture(),attrs=xml.manifest.application[0].$;
  attrs['android:fullBackupContent']='@xml/secure_store_backup_rules';
  assert.throws(()=>verifyNativeManifest(xml));
  attrs['android:dataExtractionRules']='@xml/secure_store_data_extraction_rules';
  assert.equal(verifyNativeManifest(xml).$,attrs);
  assert.throws(()=>verifyNativeManifest(xml,true));
  attrs['android:backupAgent']='custom';
  assert.throws(()=>verifyNativeManifest(xml));
  delete attrs['android:backupAgent'];
  delete attrs['android:fullBackupContent'];
  assert.throws(()=>verifyNativeManifest(xml));
  attrs['android:fullBackupContent']='@xml/other';
  assert.throws(()=>verifyNativeManifest(xml));
});

test('generated manifest accepts a literal canonical authority but rejects former QA package', () => {
  const valid=manifestFixture();
  valid.manifest.$.package='com.tanik';
  valid.manifest.application[0].provider[0].$['android:authorities']='com.tanik.FileProvider';
  verifyNativeManifest(valid);
  for(const pkg of ['com.tanik.tio','com.tanik.tio.qa']){
    const xml=manifestFixture();xml.manifest.$.package=pkg;assert.throws(()=>verifyNativeManifest(xml));
  }
});

test("backup rules exclude listed domains in cloud and device transfer", function(){const rules=backupRules();for(const domain of DOMAINS){assert.equal(rules.legacy.split('domain="'+domain+'"').length-1,1);assert.equal(rules.extraction.split('domain="'+domain+'"').length-1,2);}assert.ok(rules.extraction.includes('<cloud-backup>'));assert.ok(rules.extraction.includes('<device-transfer>'));});

test("verify development bundle prelude and reject missing or release marker", function(){const text='/* synthetic fixture */\n'.repeat(10)+'global.__DEV__ = true;';verifyDevelopmentBundle(text);assert.throws(()=>verifyDevelopmentBundle(text.replace('true','false')));assert.throws(()=>verifyDevelopmentBundle(text+'\n__DEV__ = false;'));assert.throws(()=>verifyDevelopmentBundle('tiny'));});

test('manual prebuild revalidates admission and executes selected app without Actions credentials',()=>{
  const workflow=readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml',import.meta.url),'utf8').replace(/\r\n/g,'\n').split('\n  sign:\n')[0];
  const helper=readFileSync(new URL('../../scripts/native/prepare-mobile-qa-native.mjs',import.meta.url),'utf8');
  assert.match(workflow,/Revalidate source after locked install/);
  assert.match(workflow,/env -i/);
  assert.match(workflow,/prepare-mobile-qa-native\.mjs/);
  assert.match(helper,/'prebuild','--platform','android','--no-install','--template',template/);
  assert.match(helper,/'export:embed'/);
  assert.match(helper,/'--dev','true'/);
  assert.match(helper,/unlinkSync\(regular\(templateKey,root\)\)/);
  assert.doesNotMatch(workflow,/assembleDebug|assembleRelease|secrets\./);
});

const repoRoot=fileURLToPath(new URL('../../',import.meta.url));
const require=createRequire(import.meta.url);

function configFixture(t) {
  const root=mkdtempSync(join(realpathSync(tmpdir()),'tanik-qa-config-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const app=JSON.parse(readFileSync(join(repoRoot,'app.json'),'utf8')).expo;
  const qa=withProductionExpoIdentity(()=>{
    const project={...JSON.parse(readFileSync(join(repoRoot,'config/expo-project.json'),'utf8')),...resolveExpoProject()};
    return createMobileQaConfig(require('../../app.config.js')({config:app}),project);
  });
  const write=(exp)=>writeFileSync(join(root,'app.json'),JSON.stringify({expo:exp},null,2)+'\n');
  write(qa);
  return {root,qa,write};
}

test('config verification uses the projected and evaluated plugin lists, not the skipped-plugin view', t=>{
  const {root,qa,write}=configFixture(t);
  function resolver(change=(exp,opts)=>exp) {
    return name=>{
      assert.equal(name,'@expo/config');
      return {getConfig:(path,opts)=>{
        assert.equal(path,root);
        assert.equal(opts.isPublicConfig,true);
        const exp=structuredClone(qa);
        exp.sdkVersion='58.0.0';
        if(opts.skipPlugins)delete exp.plugins;
        else exp.extra.router={asyncRoutes:{web:true}};
        return {exp:change(exp,opts)};
      }};
    };
  }
  assert.doesNotThrow(()=>verifyResolvedConfig(root,resolver(),qa));
  const changed=structuredClone(qa);
  changed.plugins.push('unreviewed-plugin');
  write(changed);
  let called=false;
  assert.throws(()=>verifyResolvedConfig(root,()=>{called=true;throw Error('unexpected plugin execution');},qa),/Projected QA plugin list changed/);
  assert.equal(called,false);
  write(qa);
  for(const change of [
    (exp,opts)=>{if(!opts.skipPlugins)exp.plugins.reverse();return exp;},
    (exp,opts)=>{if(!opts.skipPlugins)exp.plugins[1][1].backgroundColor='#000000';return exp;},
    (exp,opts)=>{if(!opts.skipPlugins)delete exp.plugins;return exp;},
    (exp,opts)=>{if(!opts.skipPlugins)exp.extra.router.asyncRoutes.android=true;return exp;},
    (exp,opts)=>{if(!opts.skipPlugins)exp.extra.eas={projectId:'unreviewed'};return exp;},
    (exp,opts)=>{if(!opts.skipPlugins)exp.updates.enabled=true;return exp;},
    (exp,opts)=>{if(opts.skipPlugins)exp.android.allowBackup=true;return exp;},
    (exp,opts)=>{if(opts.skipPlugins)exp.plugins=qa.plugins;return exp;}
  ])assert.throws(()=>verifyResolvedConfig(root,resolver(change),qa));
});

test('actual locked Expo resolver verifies the isolated QA config before native generation', {skip:process.platform==='win32'}, t=>{
  const {root,qa}=configFixture(t);
  copyFileSync(join(repoRoot,'package.json'),join(root,'package.json'));
  symlinkSync(realpathSync(join(repoRoot,'node_modules')),join(root,'node_modules'),'dir');
  const req=createRequire(join(root,'package.json'));
  const lock=JSON.parse(readFileSync(join(repoRoot,'package-lock.json'),'utf8'));
  assert.equal(req('@expo/config/package.json').version,lock.packages['node_modules/@expo/config'].version);
  const {exp}=req('@expo/config').getConfig(root,{skipPlugins:true,isPublicConfig:true});
  assert.equal(Object.hasOwn(exp,'plugins'),false);
  assert.doesNotThrow(()=>verifyResolvedConfig(root,req,qa));
});

test('wrapper repair only admits the reviewed Expo template or already pinned official JAR',()=>{
  const canonical=pinGradleWrapper(templateProps,GRADLE.jarSha256);
  assert.deepEqual(planGradleWrapperRepair(templateProps,GRADLE.templateJarSha256),{properties:canonical,replace:true});
  assert.deepEqual(planGradleWrapperRepair(canonical,GRADLE.jarSha256),{properties:canonical,replace:false});
  assert.throws(()=>planGradleWrapperRepair(templateProps,'a'.repeat(64)),/Unexpected generated Gradle wrapper JAR checksum/);
  assert.throws(()=>planGradleWrapperRepair(templateProps.replace('9.4.1','9.5.0'),GRADLE.templateJarSha256));
  assert.throws(()=>pinGradleWrapper(canonical,GRADLE.templateJarSha256));
});

test('wrapper download rejects wrong bytes, oversized streams, HTTP errors and redirects',async()=>{
  const stub=response=>async(url,options)=>{
    assert.equal(url,GRADLE.jarUrl);
    assert.equal(options.redirect,'error');
    assert.ok(options.signal);
    return response;
  };
  await assert.rejects(downloadPinnedGradleWrapper(stub(new Response(Buffer.alloc(GRADLE.jarBytes)))),/checksum mismatch/);
  await assert.rejects(downloadPinnedGradleWrapper(stub(new Response(Buffer.alloc(GRADLE.jarBytes+1)))),/exceeds pinned size/);
  await assert.rejects(downloadPinnedGradleWrapper(stub(new Response('short'))),/checksum mismatch/);
  await assert.rejects(downloadPinnedGradleWrapper(stub(new Response('not found',{status:404}))),/download failed/);
  const redirected=new Response(Buffer.alloc(GRADLE.jarBytes));
  Object.defineProperty(redirected,'redirected',{value:true});
  await assert.rejects(downloadPinnedGradleWrapper(stub(redirected)),/download failed/);
});

test('actual locked Expo template wrapper bytes and properties match reviewed repair plan',{skip:process.platform!=='linux'},()=>{
  const template=join(repoRoot,'node_modules/expo/template.tgz');
  const entries=execFileSync('tar',['-tzf',template],{encoding:'utf8',timeout:30000,maxBuffer:4*1024*1024}).split('\n');
  const entry=name=>{
    const matches=entries.filter(p=>p==='package/android/gradle/wrapper/'+name||p==='android/gradle/wrapper/'+name||p==='./android/gradle/wrapper/'+name||p==='./package/android/gradle/wrapper/'+name);
    assert.equal(matches.length,1,name);
    return matches[0];
  };
  const read=name=>execFileSync('tar',['-xOf',template,entry(name)],{timeout:30000,maxBuffer:1024*1024});
  const digest=createHash('sha256').update(read('gradle-wrapper.jar')).digest('hex');
  const plan=planGradleWrapperRepair(read('gradle-wrapper.properties').toString('utf8'),digest);
  assert.equal(digest,GRADLE.templateJarSha256);
  assert.equal(plan.replace,true);
  assert.match(plan.properties,new RegExp('distributionSha256Sum='+GRADLE.distributionSha256));
});

test('actual locked Expo startup and React Native debug manifest require the scoped local-network patch',()=>{
  const root=new URL('../../',import.meta.url),lock=JSON.parse(readFileSync(new URL('package-lock.json',root),'utf8'));
  verifyInstalledNativeBaseline(lock,path=>readFileSync(new URL(path,root)));
  const original=readFileSync(new URL(QA_LOCAL_NETWORK_PATH,root),'utf8');
  const debugManifest=readFileSync(new URL('node_modules/react-native/ReactAndroid/src/debug/AndroidManifest.xml',root),'utf8');
  assert.match(debugManifest,/android:name="android\.permission\.ACCESS_LOCAL_NETWORK"/);
  assert.match(original,/ReactBuildConfig\.DEBUG/);
  const patched=patchQaLocalNetworkRequest(original);
  assert.equal(patched,QA_LOCAL_NETWORK_SOURCE);
  assert.match(patched,/fun shouldRequest\(activity: Activity\): Boolean = false/);
  assert.doesNotMatch(patched,/checkSelfPermission|ReactBuildConfig\.DEBUG/);
  verifyQaLocalNetworkRequest(patched);
  assert.throws(()=>patchQaLocalNetworkRequest(original+'\n'));
  assert.throws(()=>patchQaLocalNetworkRequest(patched));
  assert.throws(()=>verifyQaLocalNetworkRequest(original));
  assert.throws(()=>verifyQaLocalNetworkRequest(patched.replace('= false','= true')));
});

test('QA manifest removes only the Metro permission, preserves others and rejects declaration drift',()=>{
  const permission='android.permission.ACCESS_LOCAL_NETWORK';
  const entry={$:{'android:name':permission}},internet={$:{'android:name':'android.permission.INTERNET'}};
  const xml=manifestFixture();
  xml.manifest['uses-permission']=[internet,structuredClone(entry)];
  blockQaLocalNetwork(xml);
  assert.deepEqual(xml.manifest['uses-permission'],[internet,{$:{'android:name':permission,'tools:node':'remove'}}]);
  verifyQaLocalNetworkManifest(xml);
  blockQaLocalNetwork(xml);
  assert.equal(xml.manifest['uses-permission'].length,2);
  const missing=manifestFixture();assert.throws(()=>verifyQaLocalNetworkManifest(missing));
  for(const change of [
    x=>x.manifest.$['xmlns:tools']='https://example.invalid',
    x=>x.manifest['uses-permission']=[structuredClone(entry),structuredClone(entry)],
    x=>x.manifest['uses-permission-sdk-23']=[structuredClone(entry)],
    x=>x.manifest['uses-permission']=[{$:{'android:name':permission,'tools:node':'replace'}}]
  ]){
    const bad=manifestFixture();change(bad);assert.throws(()=>blockQaLocalNetwork(bad));
  }
  delete xml.manifest['uses-permission'][1].$['tools:node'];
  assert.throws(()=>verifyQaLocalNetworkManifest(xml));
});


// Proposed tests; not executed against authoritative source.
test('Reset-only QA removal requires explicit scope and retains baseline permissions', () => {
  const xml = manifestFixture();
  const app = xml.manifest.application[0];
  app.$['android:fullBackupContent'] = '@xml/tanik_qa_backup_rules';
  app.$['android:dataExtractionRules'] = '@xml/tanik_qa_data_extraction_rules';
  blockQaLocalNetwork(xml);
  const baseline = structuredClone(xml);
  assert.throws(() => blockResetOnlyQaDeferredSurfaces(xml, 'all'));
  assert.deepEqual(xml, baseline);
  blockResetOnlyQaDeferredSurfaces(xml, 'pr47-reset-only');
  assert.equal(xml.manifest['uses-permission'].filter(x => x.$['tools:node'] === 'remove').length, 20);
  assert.ok(app.service.some(x => x.$['android:name'].endsWith('RevocationBoundService') && x.$['tools:node'] === 'remove'));
  assert.equal(verifyNativeManifest(xml, true), app);
});
