import { acceptanceContext, bindAcceptance, ACCEPTANCE_ARTIFACT_KEYS } from '../../scripts/native/qa-acceptance-scope.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { QA_NATIVE_HOST_PATH } from '../../scripts/native/mobile-qa-identity.mjs';
import { patchMainApplication, QA_LOCAL_NETWORK_SOURCE } from '../../scripts/native/prepare-mobile-qa-native.mjs';
import { collectPreparedNativeFiles, measurePreparedNativeFiles, patchQaSigning, verifyPreparation } from '../../scripts/native/compile-mobile-qa-apk.mjs';

// Synthetic native layout, with independent expected paths, not derived from
// the production collector. No Expo Prebuild, Gradle, Android SDK or real keys.
const CANONICAL='android/app/src/main/java/com/tanik/MainApplication.kt';
const LEGACY='android/app/src/main/java/com/tanik/tio/qa/MainApplication.kt';
const PATHS={
  appConfigSha256:'app.json',appGradleSha256:'android/app/build.gradle',
  wrapperPropertiesSha256:'android/gradle/wrapper/gradle-wrapper.properties',
  gradleWrapperJarSha256:'android/gradle/wrapper/gradle-wrapper.jar',
  bundleSha256:'android/app/src/main/assets/index.android.bundle',
  manifestSha256:'android/app/src/main/AndroidManifest.xml',hostSha256:CANONICAL,
  debugManifestSha256:'android/app/src/debug/AndroidManifest.xml',
  legacyBackupSha256:'android/app/src/main/res/xml/tanik_qa_backup_rules.xml',
  extractionBackupSha256:'android/app/src/main/res/xml/tanik_qa_data_extraction_rules.xml',
  templateSha256:'node_modules/expo/template.tgz',
  localNetworkPolicySha256:'node_modules/expo/android/src/main/java/expo/modules/LocalNetworkPermission.kt'
};
const HOST='package com.tanik\nclass MainApplication { val host = ExpoReactHostFactory.getDefaultReactHost(\n context = applicationContext,\n packageList = packages\n) }\n';
const FACTORY='fun getDefaultReactHost(jsBundleAssetPath: String = "index.android.bundle", useDevSupport: Boolean = true) {}';
const GRADLE='react {\n    debuggableVariants = ["debug"]\n}\nandroid {\n    signingConfigs {\n        debug {\n            storeFile file(\'debug.keystore\')\n            storePassword \'android\'\n            keyAlias \'androiddebugkey\'\n            keyPassword \'android\'\n        }\n    }\n    buildTypes {\n        debug {\n            signingConfig signingConfigs.debug\n        }\n    }\n}\n';
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const SOURCE='b'.repeat(40);
function withLayout(fn){
  const root=realpathSync(mkdtempSync(join(tmpdir(),'tanik-qa-layout.')));
  try{
    const host=patchMainApplication(HOST,FACTORY);
    const contents={...Object.fromEntries(Object.keys(PATHS).map(k=>[k,'synthetic '+k])),
      appGradleSha256:GRADLE,hostSha256:host,localNetworkPolicySha256:QA_LOCAL_NETWORK_SOURCE,bundleSha256:'/* synthetic development JS */\n'.repeat(10)+'global.__DEV__ = true;'};
    for(const [key,path] of Object.entries(PATHS)){
      const file=join(root,path);
      mkdirSync(dirname(file),{recursive:true});
      writeFileSync(file,contents[key]);
    }
    const evidence={sourceSha:SOURCE,applicationId:'com.tanik',label:'Tanik',mode:'embedded-development-synthetic-only',
      apkBuilt:false,deviceAccepted:false,bundleBytes:Buffer.byteLength(contents.bundleSha256),
      ...Object.fromEntries(Object.entries(contents).map(([key,value])=>[key,digest(value)]))};
    evidence.acceptance=bindAcceptance(acceptanceContext(),SOURCE,evidence);
    fn(root,evidence,host);
  }finally{rmSync(root,{recursive:true,force:true});}
}

test('canonical prepared Kotlin host reaches compiler and final verifier evidence measurement',()=>{
  assert.equal(QA_NATIVE_HOST_PATH,CANONICAL);
  withLayout((root,evidence,host)=>{
    const files=collectPreparedNativeFiles(root);
    assert.deepEqual(files,Object.fromEntries(Object.entries(PATHS).map(([key,path])=>[key,join(root,path)])));
    assert.equal(readFileSync(files.hostSha256,'utf8'),host);
    assert.ok(host.includes('useDevSupport = false,'));
    const before=measurePreparedNativeFiles(files);
    verifyPreparation(evidence,SOURCE,before);
    assert.equal(before.hostSha256,digest(host));
    writeFileSync(files.appGradleSha256,patchQaSigning(GRADLE));
    const after=measurePreparedNativeFiles(collectPreparedNativeFiles(root),{signedGradle:true});
    assert.deepEqual(after,before);
    verifyPreparation(evidence,SOURCE,after);
    writeFileSync(files.hostSha256,host+'\n// unexpected mutation\n');
    assert.throws(()=>verifyPreparation(evidence,SOURCE,measurePreparedNativeFiles(collectPreparedNativeFiles(root),{signedGradle:true})),/Prepared native digest mismatch: hostSha256/);
  });
});

test('old package host cannot substitute for canonical generated host',()=>{
  withLayout(root=>{
    const old=join(root,LEGACY);
    mkdirSync(dirname(old),{recursive:true});
    renameSync(join(root,CANONICAL),old);
    assert.throws(()=>collectPreparedNativeFiles(root));
  });
});

test('canonical Kotlin host symlink is rejected by shared regular-file collector',()=>{
  withLayout(root=>{
    const old=join(root,LEGACY),canonical=join(root,CANONICAL);
    mkdirSync(dirname(old),{recursive:true});
    renameSync(canonical,old);
    if(process.platform==='win32'){
      const target=join(root,'alias-target');mkdirSync(target);writeFileSync(join(target,'MainApplication.kt'),readFileSync(old));
      rmSync(dirname(canonical),{recursive:true,force:true});symlinkSync(target,dirname(canonical),'junction');
    }else symlinkSync(old,canonical,'file');
    assert.throws(()=>collectPreparedNativeFiles(root),/Expected a regular scratch file/);
  });
});

test('all executable native stages use shared path and fresh evidence collection',()=>{
  const source=name=>readFileSync(new URL('../../scripts/native/'+name,import.meta.url),'utf8');
  const preparation=source('prepare-mobile-qa-native.mjs');
  const compiler=source('compile-mobile-qa-apk.mjs');
  const verifier=source('verify-mobile-qa-apk.mjs');
  assert.match(preparation,/regular\(join\(root,QA_NATIVE_HOST_PATH\),root\)/);
  assert.match(compiler,/hostSha256:QA_NATIVE_HOST_PATH/);
  assert.match(compiler,/const nativeFiles=collectPreparedNativeFiles\(root\)/);
  assert.match(compiler,/const actual=measurePreparedNativeFiles\(nativeFiles\)/);
  assert.match(verifier,/nativeFiles=collectPreparedNativeFiles\(root\)/);
  assert.match(verifier,/const native=measurePreparedNativeFiles\(nativeFiles,\{signedGradle:true\}\)/);
  for(const text of [preparation,compiler,verifier])assert.ok(!text.includes(LEGACY));
});

test('modified Expo local-network request policy is rejected by both measurement stages',()=>{
  withLayout(root=>{
    const files=collectPreparedNativeFiles(root);
    writeFileSync(files.localNetworkPolicySha256,QA_LOCAL_NETWORK_SOURCE.replace('= false','= true'));
    assert.throws(()=>measurePreparedNativeFiles(files),/QA local-network request suppression changed/);
    assert.throws(()=>measurePreparedNativeFiles(files,{signedGradle:true}),/QA local-network request suppression changed/);
  });
});
