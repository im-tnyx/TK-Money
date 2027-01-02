import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, X509Certificate, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { acceptanceContext, bindAcceptance } from '../../scripts/native/qa-acceptance-scope.mjs';
import { patchQaSigning, restoreQaSigning, verifyOutputMetadata, verifyBadging, verifyCertificate, verifyApkEntries, verifyPreparation, certificateDigestFromDer, verifyGradleSigningReport, formatGradleFailure, runGradle } from '../../scripts/native/compile-mobile-qa-apk.mjs';

const TEMPLATE_SIGNING="    signingConfigs {\n        debug {\n            storeFile file('debug.keystore')\n            storePassword 'android'\n            keyAlias 'androiddebugkey'\n            keyPassword 'android'\n        }\n    }";
const gradleFixture="react {\n    debuggableVariants = [\"debug\"]\n}\nandroid {\n    signingConfigs {\n        debug {\n            storeFile file('debug.keystore')\n            storePassword 'android'\n            keyAlias 'androiddebugkey'\n            keyPassword 'android'\n        }\n    }\n    buildTypes {\n        debug {\n            signingConfig signingConfigs.debug\n        }\n    }\n}\n";
const version={"versionName":"0.1.0","versionCode":1};
const goodBadging="package: name='com.tanik' versionCode='1' versionName='0.1.0' platformBuildVersionName='16'\napplication-label:'Tanik'\napplication-debuggable\nnative-code: 'arm64-v8a' 'x86_64'\n";
// Public certificate only, generated for parser fixtures. Private key discarded.
const signerPem="-----BEGIN CERTIFICATE-----\nMIIDMzCCAhugAwIBAgIUZAMob058xMNOaldT7EulshqKOfYwDQYJKoZIhvcNAQEL\nBQAwKTEnMCUGA1UEAwweVGFuaWsgU3ludGhldGljIFBhcnNlciBGaXh0dXJlMB4X\nDTI2MTIxMDEyMTMwNVoXDTI2MTIxMTEyMTMwNVowKTEnMCUGA1UEAwweVGFuaWsg\nU3ludGhldGljIFBhcnNlciBGaXh0dXJlMIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A\nMIIBCgKCAQEAx74mCYE2NHAGjKvY7p80mYPdZc0Yrp6cyfnO9QUcUcRafn7sFGXr\neyipHAVfH/xOoPQ8MmLqM7n2SUMfDmWgwQIs+yGVQxDDPuiwN0O0c1SfzFSue6+E\nTtCEf236jaQE8Nu95emjBWm+niCzVkc3gFs/89QvCpl/0LKoEoZyVTXYlMnRb7G9\nwuFgkFr7iNE8dl3seDQ8qEzj1AyiGKMOabo5iqGvqyBa4ARomvD83SMXQul4e/Oa\n6mJwMlwJE33gSlw7W+EFjYmGguZO2o1R7yHqtCgELnQexv1d5bupzAyaraTJCqA5\niZK1L27I/lkkQuLSpvYYe6qoMTsGWp1UAQIDAQABo1MwUTAdBgNVHQ4EFgQUsezF\nqZXVyH3tLjHRcO6m/ozGiH8wHwYDVR0jBBgwFoAUsezFqZXVyH3tLjHRcO6m/ozG\niH8wDwYDVR0TAQH/BAUwAwEB/zANBgkqhkiG9w0BAQsFAAOCAQEAhfLg71qv2ZzU\n77MeP0IJ134nFOwZQjwBrKsH6xW6E4kw1jF2Ef0cHArSozrFnOcsQm8lm6bLck34\nwq85HofRvfEIXTgiAJVN4ieYa3kAE7U1y4uJwco9x0ckV97C+TUc03f0a5e+bB5l\nz8qlMECeY5CWFoxSOWk9ZSIH/SI3iq4qWu5u9NeyA/EOkrMSW+vG7p1tPMQQJeuQ\nbUQxA8aVQJXuvK0TmaUxXVkeoaFnUvwxgusuhpmojx6mjh5yVzXB6YOnzkDSzcL9\nY6LNWD137pcXvKrIJ+1wfqNtKXEjQim4cX7o+6nQl7gZv/Rt7zYhZVbIUp77MtoQ\nAyRbWB3bSg==\n-----END CERTIFICATE-----\n";
const cert="704dc342a89691638e9d8059b58ca210ca4cdb4cf06296dcbe3431a72b3c9687";
const goodCert="Number of signers: 1\nSigner #1 certificate SHA-256 digest: "+cert+"\n"+signerPem;
const entries="AndroidManifest.xml\nclasses.dex\nassets/index.android.bundle\nlib/arm64-v8a/libreactnative.so\nlib/arm64-v8a/libhermesvm.so\nlib/x86_64/libreactnative.so\nlib/x86_64/libhermesvm.so\n";
const digestKeys=["appConfigSha256","appGradleSha256","wrapperPropertiesSha256","gradleWrapperJarSha256","bundleSha256","manifestSha256","debugManifestSha256","hostSha256","legacyBackupSha256","extractionBackupSha256","templateSha256","localNetworkPolicySha256"];
function metadataFixture(){return {artifactType:{type:'APK'},applicationId:'com.tanik',variantName:'debug',elements:[{outputFile:'app-debug.apk',type:'SINGLE',filters:[],versionName:'0.1.0',versionCode:1}]};}
const expectedAcceptance = acceptanceContext({route:'hosted',scope:'standard'});
function preparedFixture(){
  // Synthetic contract fixture only; no native files or device acceptance measured.
  const evidence = {sourceSha:'b'.repeat(40),applicationId:'com.tanik',label:'Tanik',mode:'embedded-development-synthetic-only',bundleBytes:512,apkBuilt:false,deviceAccepted:false,...Object.fromEntries(digestKeys.map(k=>[k,'a'.repeat(64)]))};
  return {...evidence,acceptance:bindAcceptance(expectedAcceptance,evidence.sourceSha,evidence)};
}

test("patch reviewed Gradle signing exactly once without embedding a password", function(){const patched=patchQaSigning(gradleFixture);assert.ok(patched.includes("System.getenv('TANIK_QA_KEY_PASSWORD')"));assert.ok(!patched.includes("storePassword 'android'"));for(const text of [gradleFixture.replace("file('debug.keystore')","file('other.jks')"),gradleFixture+TEMPLATE_SIGNING,gradleFixture.replace('debuggableVariants','other'),patched,gradleFixture+'applicationIdSuffix ".other"\n'])assert.throws(()=>patchQaSigning(text));});

test("accept only one exact debug APK metadata record and expected version", function(){assert.deepEqual(verifyOutputMetadata(metadataFixture(),['app-debug.apk'],'0.1.0'),version);for(const edit of [m=>{m.applicationId='com.tanik.tio';},m=>{m.applicationId='com.tanik.tio.qa';},m=>{m.variantName='release';},m=>{m.elements.push(m.elements[0]);},m=>{m.elements[0].outputFile='../app.apk';},m=>{m.elements[0].versionCode=0;},m=>{m.elements[0].filters.push({});}]){const m=metadataFixture();edit(m);assert.throws(()=>verifyOutputMetadata(m,['app-debug.apk'],'0.1.0'));}assert.throws(()=>verifyOutputMetadata(metadataFixture(),['app-debug.apk','other.apk'],'0.1.0'));});

test("APK badging requires exactly both reviewed ABIs, identity, version and debug flag",()=>{
  verifyBadging(goodBadging,version);
  verifyBadging(goodBadging.replace("'arm64-v8a' 'x86_64'","'x86_64' 'arm64-v8a'"),version);
  for(const b of [goodBadging.replace('com.tanik','com.tanik.tio'),goodBadging.replace('com.tanik','com.tanik.tio.qa'),
    goodBadging.replace("versionCode='1'","versionCode='2'"),goodBadging.replace("application-label:'Tanik'","application-label:'Tanik QA'"),
    goodBadging.replace('application-debuggable',''),goodBadging.replace("'arm64-v8a' 'x86_64'","'arm64-v8a'"),
    goodBadging.replace("'arm64-v8a' 'x86_64'","'x86_64'"),goodBadging.replace("'arm64-v8a'","'x86_64'"),
    goodBadging.replace("'x86_64'","'x86_64' 'armeabi-v7a'"),goodBadging+"native-code: 'arm64-v8a' 'x86_64'\n"])
    assert.throws(()=>verifyBadging(b,version));
});

test("signature must match the generated certificate and have one signer", function(){assert.equal(verifyCertificate(goodCert,cert),cert);assert.throws(()=>verifyCertificate(goodCert,'b'.repeat(64)));assert.throws(()=>verifyCertificate(goodCert.replace('Number of signers: 1','Number of signers: 2'),cert));assert.throws(()=>verifyCertificate(goodCert+goodCert,cert));});

test("ZIP entries require both native runtimes and reject extra ABIs, private keys and duplicate paths",()=>{
  verifyApkEntries(entries);
  for(const name of ['lib/arm64-v8a/libreactnative.so','lib/arm64-v8a/libhermesvm.so','lib/x86_64/libreactnative.so','lib/x86_64/libhermesvm.so'])
    assert.throws(()=>verifyApkEntries(entries.replace(name+'\n','')));
  for(const list of [entries.replace('assets/index.android.bundle\n',''),entries+'lib/x86_64/libreactnative.so\n',
    entries+'lib/armeabi-v7a/libother.so\n',entries+'lib/x86/libother.so\n',entries+'lib/x86_64/subdir/libother.so\n',
    entries+'assets/test.jks\n',entries+'assets/../x\n',entries+'assets/index.android.bundle\n',entries.replace('classes.dex\n','')])
    assert.throws(()=>verifyApkEntries(list));
});

test("prepared native evidence must match each digest and source before compilation", function(){const e=preparedFixture();verifyPreparation(e,e.sourceSha,e,expectedAcceptance);for(const k of digestKeys)assert.throws(()=>verifyPreparation(e,e.sourceSha,{...e,[k]:'c'.repeat(64)},expectedAcceptance));assert.throws(()=>verifyPreparation({...e,apkBuilt:true},e.sourceSha,e,expectedAcceptance));assert.throws(()=>verifyPreparation(e,'c'.repeat(40),e,expectedAcceptance));assert.throws(()=>verifyPreparation(e,e.sourceSha,{...e,bundleBytes:1},expectedAcceptance));
  for(const acceptance of [undefined,{...e.acceptance,sha256:'c'.repeat(64)},bindAcceptance(expectedAcceptance,'c'.repeat(40),e),bindAcceptance(expectedAcceptance,e.sourceSha,{...e,bundleSha256:'c'.repeat(64)}),bindAcceptance(expectedAcceptance,e.sourceSha,{...e,bundleBytes:513})])
    assert.throws(()=>verifyPreparation({...e,acceptance},e.sourceSha,e,expectedAcceptance));
  assert.throws(()=>verifyPreparation(e,e.sourceSha,e,{route:'local',scope:'pr47-reset-only'}));
});

test('compile step stays isolated, bounded, ephemeral and release-free',()=>{
  const workflow=readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml',import.meta.url),'utf8').replace(/\r\n/g,'\n').split('\n  sign:\n')[0];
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

test('certificate verification measures PEM independently of printed fingerprint labels',()=>{
  const withoutLabel='Number of signers: 1\n'+signerPem;
  assert.equal(verifyCertificate(withoutLabel,cert),cert);
  assert.equal(verifyCertificate(goodCert.replaceAll('\n','\r\n'),cert),cert);
  assert.equal(verifyCertificate(goodCert.replace(cert,cert.toUpperCase()),cert),cert);
  assert.equal(verifyCertificate(withoutLabel+'Certificate fingerprint (SHA-256): '+cert+'\n',cert),cert);
  for(const text of [
    goodCert+'Number of signers: 1\n',
    goodCert.replace('Signer #1','Signer #2'),
    goodCert.replace('Signer #1','Signer (minSdkVersion=24, maxSdkVersion=37)'),
    goodCert+'Signer #2 certificate SHA-256 digest: '+cert+'\n',
    goodCert+'Verified using v3.1 scheme (APK Signature Scheme v3.1): true\n',
    goodCert+'Verified using v3.2 scheme (APK Signature Scheme v3.2): true\n',
    goodCert+'Verified for SourceStamp: true\n',
    goodCert+'Source Stamp Signer certificate DN: CN=Other\n',
    goodCert.replace('Number of signers: 1','Number of signers: 2'),
    goodCert+signerPem,
    goodCert.replace(signerPem,''),
    goodCert.replace('-----END CERTIFICATE-----',''),
    goodCert.replace('MIIDMz','!!!!Mz'),
    goodCert.replace(cert,'b'.repeat(64)),
    goodCert+'Signer #1 certificate SHA-256 digest: '+cert+'\n',
    'Number of signers: 1\n-----BEGIN CERTIFICATE-----\nYWJj\n-----END CERTIFICATE-----\n'
  ])assert.throws(()=>verifyCertificate(text,cert));
  assert.throws(()=>verifyCertificate(goodCert,'b'.repeat(64)),/Expected SHA-256 b{64}; observed 704dc342/);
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
  assert.equal(verifyCertificate('Number of signers: 1\n'+new X509Certificate(der).toString(),actual),actual);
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

test('every real APK certificate verification requests public PEM bytes',()=>{
  for(const name of ['compile-mobile-qa-apk','verify-mobile-qa-apk','stage-mobile-qa-artifact','sign-mobile-qa-test-apk','inspect-mobile-qa-signing-input']){
    const source=readFileSync(new URL('../../scripts/native/'+name+'.mjs',import.meta.url),'utf8');
    const calls=[...source.matchAll(/'verify','--verbose','--print-certs'(?:,'--print-certs-pem')?/g)].map(m=>m[0]);
    assert.equal(calls.length,name==='compile-mobile-qa-apk'?2:1,name);
    assert.ok(calls.every(call=>call.endsWith("'--print-certs-pem'")),name);
  }
});

test('real packaged debug manifest preflight runs before assembly and retains final verification',()=>{
  const compiler=readFileSync(new URL('../../scripts/native/compile-mobile-qa-apk.mjs',import.meta.url),'utf8');
  const verifier=readFileSync(new URL('../../scripts/native/verify-mobile-qa-apk.mjs',import.meta.url),'utf8');
  const build=compiler.slice(compiler.indexOf('export function compileMobileQa('));
  const task=build.indexOf("':app:processDebugManifestForPackage'");
  const gate=build.indexOf("verifyManifest(decodeApkXml(readFileSync(packagedManifest,'utf8')),notifications)");
  assert.ok(task>=0&&task<gate&&gate<build.indexOf("':app:assembleDebug'"));
  assert.match(compiler,/mobile-qa-manifest-policy\.mjs/);
  assert.match(verifier,/mobile-qa-manifest-policy\.mjs/);
  assert.match(verifier,/verifyManifest\(decoded,notifications\)/);
  assert.match(verifier,/\['manifest','print',apk\]/);
});

test('Gradle failure reports actual task and nested cause without raw argv, credentials or workflow commands',()=>{
  const password='fixture-qa-password-123',key='/private/qa-fixture.jks',token='fixture-api-value';
  const env={TANIK_QA_KEY_PASSWORD:password,TANIK_QA_KEYSTORE:key,CUSTOM_ENV:token};
  const error={status:1,message:'raw argv '+password,stack:'raw stack '+key,
    stdout:"> Task :app:processDebugManifestForPackage FAILED\nunrelated stdout",
    stderr:"FAILURE: Build failed with an exception.\n* Where:\nBuild file '/tmp/build.gradle' line: 17\n* What went wrong:\nExecution failed for task ':app:processDebugManifestForPackage'.\n> Manifest merger failed.\n> "+password+"\n> "+key+"\n> "+token+"\n> token=unknown-token-value\n> https://user:pass@example.org/build?key=query-secret\n> ::error::injected\n* Try:\nunrelated advice\nBUILD FAILED"};
  const report=formatGradleFailure(error,'manifest-preflight',env);
  assert.match(report,/Exit code: 1/);
  assert.match(report,/Failed task\(s\): :app:processDebugManifestForPackage/);
  assert.match(report,/Manifest merger failed/);
  assert.match(report,/build\.gradle.*line: 17/);
  assert.match(report,/sensitive diagnostic line redacted/);
  for(const value of [password,key,token,'unknown-token-value','user:pass','query-secret','::error::','raw argv','raw stack','unrelated stdout','unrelated advice'])assert.ok(!report.includes(value),value);
});

test('Gradle diagnostics distinguish configuration and launcher failures and bound output',()=>{
  const config=formatGradleFailure({status:1,stderr:"* What went wrong:\nA problem occurred configuring project ':app'.\n> Could not resolve plugin.\n* Try:\nignored"},'manifest-preflight',{});
  assert.match(config,/not reported \(configuration or launcher failure possible\)/);
  assert.match(config,/Could not resolve plugin/);
  const launch=formatGradleFailure({status:1,stderr:'Error: Could not find or load main class org.gradle.wrapper.GradleWrapperMain'},'manifest-preflight',{});
  assert.match(launch,/Could not find or load main class/);
  const timeout=formatGradleFailure({code:'ETIMEDOUT',signal:'SIGTERM',message:'raw command'},'apk-assembly',{});
  assert.match(timeout,/Exit code: unavailable; signal: SIGTERM; subprocess error: ETIMEDOUT/);
  assert.doesNotMatch(timeout,/raw command/);
  const bounded=formatGradleFailure({status:1,stdout:'x'.repeat(70000)+'\n* What went wrong:\n'+Array.from({length:100},(_,i)=>'> failure '+i).join('\n')+'\n* Try:'},'apk-assembly',{});
  assert.match(bounded,/Diagnostic output bounded/);
  assert.ok(bounded.length<5000);
});

test('real failing subprocess retains bounded safe Gradle details and exit status',()=>{
  // An arbitrary inherited value (e.g. LC_ALL=C) can redact the safe text under test.
  const env={TANIK_QA_KEY_PASSWORD:'test-child-private-value'};
  const child="console.log('> Task :app:assembleDebug FAILED'); console.error('* What went wrong:\\n> Compilation failed.\\n> '+process.env.TANIK_QA_KEY_PASSWORD); process.exit(7)";
  assert.throws(()=>runGradle(process.cwd(),process.execPath,['-e',child],{env,stage:'apk-assembly',timeout:10000}),error=>{
    assert.match(error.message,/Exit code: 7/);
    assert.match(error.message,/Failed task\(s\): :app:assembleDebug/);
    assert.match(error.message,/Compilation failed/);
    assert.doesNotMatch(error.message,/test-child-private-value|process\.exit/);
    return true;
  });
  assert.equal(runGradle(process.cwd(),process.execPath,['-e',"process.stdout.write('fixture report')"],{env,stage:'manifest-preflight',timeout:10000}),'fixture report');
});
