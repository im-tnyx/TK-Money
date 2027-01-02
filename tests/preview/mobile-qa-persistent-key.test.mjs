import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { verifyAndroidTestKey, requirePreverifiedInput, signVerifiedTestApk } from '../../scripts/native/sign-mobile-qa-test-apk.mjs';

test('actual synthetic JKS key verification proves private-key access and fingerprint, then removes key material',t=>{
  if(process.platform!=='linux'){t.skip('Linux signing runner contract');return;}
  const candidate=process.env.JAVA_HOME_17_X64||process.env.JAVA_HOME;
  const javaHome=candidate?realpathSync(candidate):dirname(dirname(realpathSync(execFileSync('which',['java'],{encoding:'utf8'}).trim())));
  const java=join(javaHome,'bin/java'),keytool=join(javaHome,'bin/keytool');
  const version=spawnSync(java,['--version'],{encoding:'utf8'});
  if(version.status!==0||!/^openjdk 17(?:\.|\s)/.test(version.stdout)){
    if(!process.env.CI){t.skip('OpenJDK 17 required');return;}
    assert.fail('OpenJDK 17 unavailable in CI');
  }
  const root=realpathSync(mkdtempSync(join(tmpdir(),'tanik-test-key-fixture.')));
  try{
    const path=join(root,'fixture.jks');
    const env={PATH:process.env.PATH,JAVA_HOME:javaHome,HOME:root,LANG:'C.UTF-8',
      FIXTURE_STORE:randomBytes(24).toString('hex'),FIXTURE_KEY:randomBytes(24).toString('hex')};
    const run=args=>execFileSync(keytool,args,{env,cwd:root,stdio:['ignore','pipe','pipe'],timeout:120000});
    run(['-genkeypair','-alias','tanik-test','-keystore',path,'-storetype','JKS',
      '-storepass:env','FIXTURE_STORE','-keypass:env','FIXTURE_KEY','-keyalg','RSA','-keysize','2048',
      '-validity','30','-dname','CN=Synthetic Test,O=Fixture,C=IN','-noprompt']);
    const cert=run(['-exportcert','-alias','tanik-test','-keystore',path,'-storetype','JKS','-storepass:env','FIXTURE_STORE']);
    const fingerprint=createHash('sha256').update(cert).digest('hex');
    const settings={MOBILE_SIGNING_ENABLED:'true',ANDROID_KEYSTORE_BASE64:readFileSync(path).toString('base64'),
      ANDROID_KEY_ALIAS:'tanik-test',ANDROID_KEYSTORE_PASSWORD:env.FIXTURE_STORE,ANDROID_KEY_PASSWORD:env.FIXTURE_KEY,
      ANDROID_CERT_SHA256:fingerprint};
    const verify=changes=>verifyAndroidTestKey({settings:{...settings,...changes},runnerTemp:root,javaHome});
    assert.deepEqual(verify({}),{certificateSha256:fingerprint,storeType:'JKS',privateKeyVerified:true});
    assert.deepEqual(readdirSync(root),['fixture.jks']);
    for(const changes of [{MOBILE_SIGNING_ENABLED:'false'},{ANDROID_CERT_SHA256:'0'.repeat(64)},
      {ANDROID_KEYSTORE_PASSWORD:'incorrect-store'},{ANDROID_KEY_PASSWORD:'incorrect-key'},
      {ANDROID_KEY_ALIAS:'other'},{ANDROID_KEYSTORE_BASE64:'A'.repeat(64)}]){
      assert.throws(()=>verify(changes),err=>{
        assert.ok(!String(err).includes(env.FIXTURE_STORE));assert.ok(!String(err).includes(env.FIXTURE_KEY));
        return true;
      });
      assert.deepEqual(readdirSync(root),['fixture.jks']);
    }
  }finally{rmSync(root,{recursive:true,force:true});}
});
test('signing input requires matching run, APK, signer, bundle and native measurement',()=>{
  const c={sourceSha:'a'.repeat(40),runId:'12',attempt:'1'};
  const receipt={sourceSha:c.sourceSha,runId:c.runId,attempt:c.attempt,archiveSha256:'b'.repeat(64),
    inputApkSha256:'c'.repeat(64),inputApkBytes:1000,inputCertificateSha256:'d'.repeat(64),bundleSha256:'e'.repeat(64)};
  const preflight={apkSha256:receipt.inputApkSha256,apkBytes:1000,certificateSha256:receipt.inputCertificateSha256,
    bundleSha256:receipt.bundleSha256,nativeLibraryCount:4,minNativeLoadAlignment:16384};
  const measured={sha256:receipt.inputApkSha256,bytes:1000};
  assert.equal(requirePreverifiedInput(c,receipt,preflight,measured),true);
  for(const bad of [{sourceSha:'f'.repeat(40)},{runId:'13'},{attempt:'2'},{archiveSha256:'false'}]){
    assert.throws(()=>requirePreverifiedInput(c,{...receipt,...bad},preflight,measured));
  }
  for(const bad of [{apkSha256:'f'.repeat(64)},{apkBytes:1001},{certificateSha256:'f'.repeat(64)},
    {bundleSha256:'f'.repeat(64)},{nativeLibraryCount:1},{nativeLibraryCount:3},{minNativeLoadAlignment:4096}]){
    assert.throws(()=>requirePreverifiedInput(c,receipt,{...preflight,...bad},measured));
  }
  assert.throws(()=>requirePreverifiedInput(c,receipt,preflight,{...measured,bytes:1001}));
});
test('signer rejects disabled or PR context before opening any path or key',()=>{
  const sha='a'.repeat(40),context={repository:'im-tnyx/TK-Money',source:'main',platform:'android',mode:'build',
    sourceSha:sha,baseSha:sha,orchestrationSha:sha,prNumber:'',runId:'1',runNumber:'1',attempt:'1',
    manifestDigest:'b'.repeat(64),lockDigest:'c'.repeat(64)};
  assert.throws(()=>signVerifiedTestApk({context,runtime:{MOBILE_SIGNING_ENABLED:'false'}}),/disabled/);
  assert.throws(()=>signVerifiedTestApk({context:{...context,source:'pr',sourceSha:'d'.repeat(40),prNumber:'33'}}),/reviewed main/);
});
test('persistent signer is excluded from the build job',()=>{
  const workflow=readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml',import.meta.url),'utf8').replace(/\r\n/g,'\n').split('\n  sign:\n')[0];
  assert.doesNotMatch(workflow,/sign-mobile-qa-test-apk|VerifyAndroidTestKey|environment:\s*mobile-signing/);
});
