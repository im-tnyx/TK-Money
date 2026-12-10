import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, X509Certificate, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { patchQaSigning, restoreQaSigning, verifyOutputMetadata, verifyBadging, verifyCertificate, verifyApkEntries, verifyPreparation, certificateDigestFromDer, verifyGradleSigningReport } from '../../scripts/native/compile-mobile-qa-apk.mjs';

const TEMPLATE_SIGNING="    signingConfigs {\n        debug {\n            storeFile file('debug.keystore')\n            storePassword 'android'\n            keyAlias 'androiddebugkey'\n            keyPassword 'android'\n        }\n    }";
const gradleFixture="react {\n    debuggableVariants = [\"debug\"]\n}\nandroid {\n    signingConfigs {\n        debug {\n            storeFile file('debug.keystore')\n            storePassword 'android'\n            keyAlias 'androiddebugkey'\n            keyPassword 'android'\n        }\n    }\n    buildTypes {\n        debug {\n            signingConfig signingConfigs.debug\n        }\n    }\n}\n";
const version={"versionName":"0.1.0","versionCode":1};
const goodBadging="package: name='com.tanik' versionCode='1' versionName='0.1.0' platformBuildVersionName='16'\napplication-label:'Tanik'\napplication-debuggable\nnative-code: 'arm64-v8a'\n";
const cert="aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
const goodCert="Number of signers: 1\nSigner #1 certificate SHA-256 digest: aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa\n";
const entries="AndroidManifest.xml\nclasses.dex\nassets/index.android.bundle\nlib/arm64-v8a/libreactnative.so\n";
const digestKeys=["appConfigSha256","appGradleSha256","wrapperPropertiesSha256","gradleWrapperJarSha256","bundleSha256","manifestSha256","hostSha256","legacyBackupSha256","extractionBackupSha256","templateSha256"];
function metadataFixture(){return {artifactType:{type:'APK'},applicationId:'com.tanik',variantName:'debug',elements:[{outputFile:'app-debug.apk',type:'SINGLE',filters:[],versionName:'0.1.0',versionCode:1}]};}
function preparedFixture(){return {sourceSha:'b'.repeat(40),applicationId:'com.tanik',label:'Tanik',mode:'embedded-development-synthetic-only',bundleBytes:512,apkBuilt:false,deviceAccepted:false,...Object.fromEntries(digestKeys.map(k=>[k,'a'.repeat(64)]))};}

test("patch reviewed Gradle signing exactly once without embedding a password", function(){const patched=patchQaSigning(gradleFixture);assert.ok(patched.includes("System.getenv('TANIK_QA_KEY_PASSWORD')"));assert.ok(!patched.includes("storePassword 'android'"));for(const text of [gradleFixture.replace("file('debug.keystore')","file('other.jks')"),gradleFixture+TEMPLATE_SIGNING,gradleFixture.replace('debuggableVariants','other'),patched,gradleFixture+'applicationIdSuffix ".other"\n'])assert.throws(()=>patchQaSigning(text));});

test("accept only one exact debug APK metadata record and expected version", function(){assert.deepEqual(verifyOutputMetadata(metadataFixture(),['app-debug.apk'],'0.1.0'),version);for(const edit of [m=>{m.applicationId='com.tanik.tio';},m=>{m.applicationId='com.tanik.tio.qa';},m=>{m.variantName='release';},m=>{m.elements.push(m.elements[0]);},m=>{m.elements[0].outputFile='../app.apk';},m=>{m.elements[0].versionCode=0;},m=>{m.elements[0].filters.push({});}]){const m=metadataFixture();edit(m);assert.throws(()=>verifyOutputMetadata(m,['app-debug.apk'],'0.1.0'));}assert.throws(()=>verifyOutputMetadata(metadataFixture(),['app-debug.apk','other.apk'],'0.1.0'));});

test("APK badging rejects production identity, incorrect version, nondebug or wrong ABI", function(){verifyBadging(goodBadging,version);for(const b of [goodBadging.replace('com.tanik','com.tanik.tio'),goodBadging.replace('com.tanik','com.tanik.tio.qa'),goodBadging.replace("versionCode='1'","versionCode='2'"),goodBadging.replace("application-label:'Tanik'","application-label:'Tanik QA'"),goodBadging.replace('application-debuggable',''),goodBadging.replace('arm64-v8a','x86_64'),goodBadging.replace("'arm64-v8a'","'arm64-v8a' 'x86_64'")])assert.throws(()=>verifyBadging(b,version));});

test("signature must match the generated certificate and have one signer", function(){assert.equal(verifyCertificate(goodCert,cert),cert);assert.throws(()=>verifyCertificate(goodCert,'b'.repeat(64)));assert.throws(()=>verifyCertificate(goodCert.replace('Number of signers: 1','Number of signers: 2'),cert));assert.throws(()=>verifyCertificate(goodCert+goodCert,cert));});

test("ZIP entries reject missing assets, mixed ABIs, private signing files and duplicate paths", function(){verifyApkEntries(entries);for(const list of [entries.replace('assets/index.android.bundle\n',''),entries+'lib/x86_64/libreactnative.so\n',entries+'assets/test.jks\n',entries+'assets/../x\n',entries+'assets/index.android.bundle\n',entries.replace('classes.dex\n','')])assert.throws(()=>verifyApkEntries(list));});

test("prepared native evidence must match each digest and source before compilation", function(){const e=preparedFixture();verifyPreparation(e,e.sourceSha,e);for(const k of digestKeys)assert.throws(()=>verifyPreparation(e,e.sourceSha,{...e,[k]:'c'.repeat(64)}));assert.throws(()=>verifyPreparation({...e,apkBuilt:true},e.sourceSha,e));assert.throws(()=>verifyPreparation(e,'c'.repeat(40),e));assert.throws(()=>verifyPreparation(e,e.sourceSha,{...e,bundleBytes:1}));});

test('compile step stays isolated, bounded, ephemeral and release-free',()=>{
  const workflow=readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml',import.meta.url),'utf8').split('\n  sign:\n')[0];
  const helper=readFileSync(new URL('../../scripts/native/compile-mobile-qa-apk.mjs',import.meta.url),'utf8');
  assert.match(workflow,/timeout-minutes: 105/);
  assert.match(workflow,/tanik-mobile-qa-build-home\./);
  assert.match(workflow,/compile-mobile-qa-apk\.mjs/);
  assert.match(helper,/'-storepass:env','TANIK_QA_KEY_PASSWORD'/);
  assert.match(helper,/randomBytes\(32\)/);
  assert.match(helper,/':app:assembleDebug'/);
  assert.match(helper,/'-PreactNativeArchitectures='\+ABI/);
  assert.match(helper,/rmSync\(signingDir,\{recursive:true,force:true\}\)/);
  assert.doesNotMatch(workflow,/secrets\.|assembleRelease/);
  assert.doesNotMatch(helper,/'?:app:assembleRelease/);
});

test('signed Gradle script reverses exactly and rejects unrelated signing changes',()=>{
  const fixture=gradleFixture;
  (function signingTest(){
  const patched=patchQaSigning(fixture);
  assert.equal(restoreQaSigning(patched),fixture);
  for(const text of [fixture,patched+patched,patched.replace('tanikqa','other'),patched.replace('debuggableVariants','other'),patched+'\n// TANIK_QA_KEYSTORE'])assert.throws(()=>restoreQaSigning(text));
})();
});

test('certificate verification distinguishes count/format drift from an actual fingerprint mismatch',()=>{
  assert.equal(verifyCertificate(goodCert.replaceAll('\n','\r\n'),cert),cert);
  assert.equal(verifyCertificate(goodCert.replace(cert,cert.toUpperCase()),cert),cert);
  for(const text of [
    goodCert+'Number of signers: 1\n',
    goodCert.replace('Signer #1','Signer #2'),
    goodCert.replace('Signer #1','Signer (minSdkVersion=24, maxSdkVersion=37)'),
    goodCert+'Signer #2 certificate SHA-256 digest: '+cert+'\n',
    goodCert+'Signer (minSdkVersion=33, maxSdkVersion=37) certificate SHA-256 digest: '+cert+'\n',
    goodCert.replace('Number of signers: 1','Number of signers: 2'),
    goodCert.replace('certificate SHA-256','public key SHA-256')
  ])assert.throws(()=>verifyCertificate(text,cert),/exactly one numbered signer/);
  assert.throws(()=>verifyCertificate(goodCert,'b'.repeat(64)),/Expected SHA-256 b{64}; observed a{64}/);
});

test('effective Gradle debug variant must use the fresh key and certificate',()=>{
  const key='/private/runner/qa.jks',fingerprint=cert.match(/../g).join(':').toUpperCase();
  const report='> Task :app:signingReport\nVariant: debug\nConfig: debug\nStore: '+key+
    '\nAlias: tanikqa\nSHA-256: '+fingerprint+'\n----------\nVariant: debugAndroidTest\nConfig: debug\n----------\n';
  assert.equal(verifyGradleSigningReport(report,cert,key),cert);
  assert.equal(verifyGradleSigningReport(report.replaceAll('\n','\r\n'),cert,key),cert);
  for(const text of [
    report.replace('Variant: debug\n','Variant: release\n'),
    report.replace('Config: debug','Config: other'),
    report.replace(key,'/other/debug.keystore'),
    report.replace('Alias: tanikqa','Alias: androiddebugkey'),
    report.replace(fingerprint,'A:BB'),
    report.replace('SHA-256: '+fingerprint+'\n',''),
    report.replace('Alias: tanikqa','Error: Missing keystore\nAlias: tanikqa'),
    report.replace('Alias: tanikqa','Alias: tanikqa\nAlias: tanikqa'),
    report+report
  ])assert.throws(()=>verifyGradleSigningReport(text,cert,key));
  assert.throws(()=>verifyGradleSigningReport(report,'b'.repeat(64),key),/Gradle debug signing certificate mismatch/);
});

test('actual keytool DER export matches the canonical public certificate hash',{skip:process.platform!=='linux'},t=>{
  const dir=mkdtempSync(join(tmpdir(),'tanik-qa-cert-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const keystore=join(dir,'fixture.jks'),env={...process.env,TANIK_FIXTURE_PASSWORD:randomBytes(24).toString('hex')};
  const keytool=process.env.JAVA_HOME?join(process.env.JAVA_HOME,'bin/keytool'):'keytool';
  const args=['-alias','fixture','-keystore',keystore,'-storetype','JKS','-storepass:env','TANIK_FIXTURE_PASSWORD'];
  execFileSync(keytool,['-genkeypair',...args,'-keypass:env','TANIK_FIXTURE_PASSWORD','-keyalg','RSA',
    '-keysize','2048','-validity','1','-dname','CN=Synthetic QA fixture','-noprompt'],
    {cwd:dir,env,stdio:['ignore','pipe','pipe'],timeout:30000});
  const der=execFileSync(keytool,['-exportcert',...args],{cwd:dir,env,stdio:['ignore','pipe','pipe'],timeout:30000});
  const actual=certificateDigestFromDer(der);
  assert.equal(actual,createHash('sha256').update(der).digest('hex'));
  assert.equal(actual,new X509Certificate(der).fingerprint256.replaceAll(':','').toLowerCase());
  for(const bytes of [Buffer.alloc(128),Buffer.concat([der,Buffer.from('extra')]),Buffer.from(new X509Certificate(der).toString())])
    assert.throws(()=>certificateDigestFromDer(bytes));
});

test('native compile verifies the real SDK signing probe and effective Gradle report before assembly',()=>{
  const helper=readFileSync(new URL('../../scripts/native/compile-mobile-qa-apk.mjs',import.meta.url),'utf8');
  const build=helper.slice(helper.indexOf('export function compileMobileQa('));
  assert.ok(build.indexOf('probeQaSigning({')>=0);
  assert.ok(build.indexOf('probeQaSigning({')<build.indexOf("':app:signingReport'"));
  assert.ok(build.indexOf("':app:signingReport'")<build.indexOf('verifyGradleSigningReport(signingReport,certSha256,keystore)'));
  assert.ok(build.indexOf('verifyGradleSigningReport(signingReport,certSha256,keystore)')<build.indexOf("':app:assembleDebug'"));
  assert.match(helper,/'--v2-signing-enabled','true'/);
  assert.match(helper,/'--v4-signing-enabled','false'/);
  assert.match(helper,/'--ks-pass','env:TANIK_QA_KEY_PASSWORD'/);
  assert.match(build,/verifyCertificate\(signatures,certSha256\)/);
});
