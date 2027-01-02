import { acceptanceContext, bindAcceptance, ACCEPTANCE_ARTIFACT_KEYS } from '../../scripts/native/qa-acceptance-scope.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, readdirSync, rmSync, symlinkSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { artifactName, signingInputArtifactName, persistentTestArtifactName, publicBuildInfo, checksumText, stageFiles, checkStagedFiles } from '../../scripts/native/stage-mobile-qa-artifact.mjs';

const PKG="com.tanik",FIXED={"node":"v24.22.3","npm":"11.19.1","androidPlatform":"android-37.0","buildTools":"37.0.0","ndk":"27.1.12297006","cmake":"3.22.1","gradle":"9.4.1","gradleDistributionSha256":"2ab2958f2a1e51120c326cad6f385153bb11ee93b3c216c5fccebfdfbb7ec6cb","gradleWrapperJarSha256":"55243ef57851f12b070ad14f7f5bb8302daceeebc5bce5ece5fa6edb23e1145c"},CHECKS=["signature","zipIntegrity","zipAlignment16KiB","embeddedBundle","elfArchitecture","elfLoadAlignment16KiB","finalManifest","backupResources","sourceProvenance"];
function fixture(){
  const context={repository:'im-tnyx/TK-Money',source:'pr',platform:'android',mode:'build',sourceSha:'a'.repeat(40),baseSha:'b'.repeat(40),orchestrationSha:'b'.repeat(40),prNumber:'31',runId:'123',runNumber:'9',attempt:'1',manifestDigest:'c'.repeat(64),lockDigest:'d'.repeat(64)};
  const apk={name:'app-debug.apk',package:PKG,label:'Tanik',variant:'debug',abi:'arm64-v8a,x86_64',signingMode:'ephemeral-debug',versionName:'0.1.0',versionCode:1,sha256:'e'.repeat(64),bytes:1234,certificateSha256:'f'.repeat(64),bundleSha256:'1'.repeat(64),bundleBytes:200};
  const report={schemaVersion:2,repository:context.repository,platform:context.platform,buildMode:context.mode,source:{kind:context.source,prNumber:context.prNumber,sha:context.sourceSha,baseSha:context.baseSha,orchestrationSha:context.orchestrationSha,manifestSha256:context.manifestDigest,lockSha256:context.lockDigest},run:{id:context.runId,number:context.runNumber,attempt:context.attempt},toolchain:{...FIXED,java:'openjdk 17.0.17 2025-10-21'},apk,
    prepared:{templateSha256:'2'.repeat(64),manifestSha256:'3'.repeat(64),hostSha256:'4'.repeat(64),appGradleSha256:'6'.repeat(64),signedGradleSha256:'7'.repeat(64)},nativeLibraries:['arm64-v8a','x86_64'].flatMap(abi=>['libreactnative.so','libhermesvm.so'].map(name=>'lib/'+abi+'/'+name)).map((name,i)=>({name,sha256:'5'.repeat(64),bytes:100,loadSegments:i+2,minLoadAlignment:i===0?16384:32768})),
    manifest:{allowBackup:false,otaEnabled:false,schemes:['tanik'],legacyBackupResource:'res/Qb.xml',extractionResource:'res/Qc.xml'},checks:Object.fromEntries(CHECKS.map(k=>[k,true])),dataMode:'synthetic-only',fullIntegrityAccepted:true,deviceAccepted:false};
  const compile={sourceSha:context.sourceSha,applicationId:PKG,label:'Tanik',mode:'embedded-development-synthetic-only',abi:apk.abi,variant:apk.variant,signingMode:apk.signingMode,apkName:apk.name,apkBuilt:true,fullIntegrityAccepted:false,deviceAccepted:false,versionCode:apk.versionCode,versionName:apk.versionName,certificateSha256:apk.certificateSha256,apkSha256:apk.sha256,apkBytes:apk.bytes,bundleSha256:apk.bundleSha256,signedGradleSha256:'7'.repeat(64)};
  report.acceptance=bindAcceptance(acceptanceContext(),context.sourceSha,{...Object.fromEntries(ACCEPTANCE_ARTIFACT_KEYS.map(k=>[k,'1'.repeat(64)])),bundleBytes:200});
  compile.acceptance=report.acceptance;
  return {context,report,compile,measured:{sha256:apk.sha256,bytes:apk.bytes}};
}

test("artifact name binds full source SHA, run ID and attempt",function(){const {context:c}=fixture();assert.equal(artifactName(c),'Tanik-Android-Build-'+c.sourceSha+'-run-123-attempt-1');for(const change of [{mode:'release'},{mode:undefined},{platform:'all'},{sourceSha:'main'},{runId:'../123'},{attempt:'2'},{repository:'other/repo'},{orchestrationSha:c.sourceSha},{prNumber:'31\n'}])assert.throws(()=>artifactName({...c,...change}));});

test('intermediate and persistent test artifact names are distinct, bound and main-only',()=>{
  const x=fixture(),c={...x.context,source:'main',sourceSha:x.context.baseSha,prNumber:''};
  const report={...x.report,source:{...x.report.source,kind:'main',prNumber:null,sha:c.sourceSha}};
  report.acceptance=bindAcceptance(acceptanceContext(),c.sourceSha,x.report.acceptance.artifacts);
  const compile={...x.compile,sourceSha:c.sourceSha,acceptance:report.acceptance};
  const info=publicBuildInfo(report,compile,c,x.measured,'signing-input');
  assert.equal(info.artifact.name,'Tanik-Android-Signing-Input-'+c.sourceSha+'-run-123-attempt-1');
  assert.equal(info.artifact.role,'signing-input');assert.equal(info.artifact.retentionDays,1);
  assert.equal(info.apk.signingMode,'ephemeral-debug');
  assert.equal(signingInputArtifactName(c),info.artifact.name);
  assert.equal(persistentTestArtifactName(c),'Tanik-Android-Persistent-Test-'+c.sourceSha+'-run-123-attempt-1');
  assert.notEqual(artifactName(c),persistentTestArtifactName(c));
  for(const name of [signingInputArtifactName,persistentTestArtifactName])assert.throws(()=>name(x.context));
  assert.throws(()=>publicBuildInfo(x.report,x.compile,x.context,x.measured,'signing-input'));
  assert.throws(()=>publicBuildInfo(report,compile,c,x.measured,'persistent-test'));
});

test("public build-info preserves validated identity and checks without copying unreviewed metadata",function(){const x=fixture();x.report.secret='do-not-copy';x.report.apk.rawLog='do-not-copy';x.report.source.token='do-not-copy';x.report.nativeLibraries[0].unreviewed='do-not-copy';const b=publicBuildInfo(x.report,x.compile,x.context,x.measured);assert.equal(b.schemaVersion,2);assert.equal(b.platform,'android');assert.equal(b.buildMode,'build');assert.equal(b.apk.name,'Tanik-debug.apk');assert.equal(b.apk.package,'com.tanik');assert.equal(b.apk.label,'Tanik');assert.equal(b.apk.abi,'arm64-v8a,x86_64');assert.equal(b.artifact.retentionDays,7);assert.equal(b.source.sha,x.context.sourceSha);assert.equal(b.deviceAccepted,false);assert.equal(b.fullIntegrityAccepted,true);assert.ok(!JSON.stringify(b).includes('do-not-copy'));});

test("reject missing final checks, wrong run/source, backup or OTA drift",function(){for(const edit of [r=>r.schemaVersion=1,r=>delete r.buildMode,r=>r.buildMode='release',r=>r.platform='ios',r=>delete r.checks.signature,r=>r.checks.zipIntegrity=false,r=>r.checks.extra=true,r=>r.fullIntegrityAccepted=false,r=>r.deviceAccepted=true,r=>r.source.sha='0'.repeat(40),r=>r.run.id='other',r=>r.manifest.allowBackup=true,r=>r.manifest.otaEnabled=true,r=>r.manifest.schemes=['tanik-qa'],r=>r.manifest.schemes=['tanik','com.tanik.tio'],r=>r.manifest.extractionResource=r.manifest.legacyBackupResource]){const x=fixture();edit(x.report);assert.throws(()=>publicBuildInfo(x.report,x.compile,x.context,x.measured));}});

test("reject altered APK bytes, wrong cert, version, toolchain or native library evidence",function(){for(const edit of [x=>x.measured.sha256='0'.repeat(64),x=>x.measured.bytes=1,x=>x.compile.certificateSha256='0'.repeat(64),x=>x.report.apk.package='com.tanik.tio',x=>x.report.apk.package='com.tanik.tio.qa',x=>x.report.apk.label='Tanik QA',x=>x.compile.applicationId='com.tanik.tio.qa',x=>x.report.apk.versionCode=0,x=>x.report.apk.abi='arm64-v8a',x=>x.compile.abi='x86_64',x=>x.report.toolchain.node='v22.0.0',x=>x.report.nativeLibraries.pop(),x=>x.report.nativeLibraries[0].name='lib/x86_64/libreactnative.so']){const x=fixture();edit(x);assert.throws(()=>publicBuildInfo(x.report,x.compile,x.context,x.measured));}});

test("checksums have exact filenames and two validated lowercase digests",function(){const a='a'.repeat(64),b='b'.repeat(64);assert.equal(checksumText(a,b),a+'  Tanik-debug.apk\n'+b+'  build-info.json\n');assert.throws(()=>checksumText('invalid',b));assert.throws(()=>checksumText(a,b.toUpperCase()));});

test('filesystem staging copies only three files and detects alteration or extra files',()=>{
  const root=mkdtempSync(join(realpathSync(tmpdir()),'tanik-qa-fixture-'));
  try{
    const input=join(root,'fixture.apk'),stage=join(root,'stage'),bytes=Buffer.from('synthetic bytes, not a real APK');
    mkdirSync(stage);writeFileSync(input,bytes);writeFileSync(join(root,'do-not-stage.jks'),'synthetic marker');
    const x=fixture(),sha=createHash('sha256').update(bytes).digest('hex');
    x.report.apk.sha256=sha;x.report.apk.bytes=bytes.length;x.compile.apkSha256=sha;x.compile.apkBytes=bytes.length;x.measured={sha256:sha,bytes:bytes.length};
    const info=publicBuildInfo(x.report,x.compile,x.context,x.measured);
    stageFiles(input,stage,info);
    assert.deepEqual(readdirSync(stage).sort(),['SHA256SUMS','Tanik-debug.apk','build-info.json']);
    assert.deepEqual(readFileSync(join(stage,'Tanik-debug.apk')),bytes);
    checkStagedFiles(stage,info);assert.throws(()=>stageFiles(input,stage,info));
    writeFileSync(join(stage,'unexpected.txt'),'extra');assert.throws(()=>checkStagedFiles(stage,info));
    rmSync(join(stage,'unexpected.txt'));writeFileSync(join(stage,'Tanik-debug.apk'),'altered');assert.throws(()=>checkStagedFiles(stage,info));
    let linked=join(root,'linked.apk'); const empty=join(root,'empty');mkdirSync(empty);
    if(process.platform==='win32'){
      const target=join(root,'alias-target'),alias=join(root,'alias');mkdirSync(target);
      writeFileSync(join(target,'fixture.apk'),readFileSync(input));symlinkSync(target,alias,'junction');linked=join(alias,'fixture.apk');
    }else symlinkSync(input,linked);
    assert.throws(()=>stageFiles(linked,empty,info));assert.deepEqual(readdirSync(empty),[]);
  }finally{rmSync(root,{recursive:true,force:true});}
});

test('only the success-gated pinned artifact upload receives the three staged paths',()=>{
  const workflow=readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml',import.meta.url),'utf8').replace(/\r\n/g,'\n').split('\n  sign:\n')[0];
  const upload=workflow.slice(workflow.indexOf('      - name: Upload verified QA artifact'));
  assert.ok(workflow.indexOf('Verify final APK and write provenance')<workflow.indexOf('Stage verified QA artifact'));
  assert.ok(workflow.indexOf('Stage verified QA artifact')<workflow.indexOf('Upload verified QA artifact'));
  assert.equal((workflow.match(/actions\/upload-artifact@/g)||[]).length,1);
  assert.match(upload,/uses: actions\/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9/);
  assert.match(upload,/if: success\(\)/);
  assert.match(upload,/retention-days: \$\{\{ steps\.artifact\.outputs\.retention \}\}/);
  const stage=workflow.slice(workflow.indexOf('      - name: Stage verified QA artifact'),workflow.indexOf('      - name: Upload verified QA artifact'));
  assert.match(stage,/role=ephemeral\n          prefix=Tanik-Android-Build\n          retention=7\n          if \[ "\$ADMITTED_SIGNING" = persistent-test \]; then\n            role=signing-input\n            prefix=Tanik-Android-Signing-Input\n            retention=1\n          fi/);
  assert.match(stage,/"\$MANIFEST_DIGEST" "\$LOCK_DIGEST" "\$role"/);
  assert.match(stage,/"\$retention" >> "\$GITHUB_OUTPUT"/);
  assert.match(upload,/if-no-files-found: error/);
  assert.match(upload,/overwrite: false/);
  assert.match(upload,/include-hidden-files: false/);
  assert.match(upload,/archive: true/);
  const pathBlock=upload.split('          path: |\n')[1].split('\n').filter(l=>l.startsWith('            ')).slice(0,3);
  assert.deepEqual(pathBlock.map(l=>l.trim().split('/').pop()),['Tanik-debug.apk','SHA256SUMS','build-info.json']);
  assert.match(workflow,/sha256sum --check --strict SHA256SUMS/);
  assert.ok(workflow.includes('prefix=Tanik-Android-Build'));
  assert.ok(workflow.includes('prefix=Tanik-Android-Signing-Input'));
  assert.doesNotMatch(workflow,/secrets\.|: write\b|assembleRelease/);
});

test('final report and artifact schema require identical signed Gradle and ELF acceptance evidence',()=>{
  const x=fixture(),info=publicBuildInfo(x.report,x.compile,x.context,x.measured);
  assert.equal(info.prepared.signedGradleSha256,x.compile.signedGradleSha256);
  assert.equal(info.minNativeLoadAlignment,16384);
  assert.equal(info.checks.elfLoadAlignment16KiB,true);
  assert.deepEqual(info.checks,x.report.checks);
  assert.equal(info.prepared.appGradleSha256,x.report.prepared.appGradleSha256);
  for(const [edit,expected] of [
    [y=>delete y.report.checks.elfLoadAlignment16KiB,/Missing or mismatched final verification/],
    [y=>y.report.checks.elfLoadAlignment16KiB=false,/Missing or mismatched final verification/],
    [y=>y.compile.signedGradleSha256='0'.repeat(64),/Compile evidence does not match final verification/],
    [y=>delete y.report.prepared.signedGradleSha256,/Compile evidence does not match final verification/],
    [y=>delete y.report.prepared.appGradleSha256,/Missing prepared native provenance/],
    [y=>y.report.prepared.appGradleSha256='not-a-digest',/Missing prepared native provenance/],
    [y=>delete y.report.nativeLibraries[0].minLoadAlignment,/Missing final native library evidence/],
    [y=>y.report.nativeLibraries[0].minLoadAlignment=4096,/Missing final native library evidence/],
    [y=>y.report.nativeLibraries[0].minLoadAlignment=24576,/Missing final native library evidence/],
    [y=>delete y.report.nativeLibraries[0].loadSegments,/Missing final native library evidence/],
    [y=>y.report.nativeLibraries[0].loadSegments=0,/Missing final native library evidence/],
  ]){
    const y=fixture();edit(y);assert.throws(()=>publicBuildInfo(y.report,y.compile,y.context,y.measured),expected);
  }
});

test('integrated verifier and staging contract retains all required gates',()=>{
  const verifier=readFileSync(new URL('../../scripts/native/verify-mobile-qa-apk.mjs',import.meta.url),'utf8');
  const stage=readFileSync(new URL('../../scripts/native/stage-mobile-qa-artifact.mjs',import.meta.url),'utf8');
  const shell=readFileSync(new URL('../../scripts/native/prepare-mobile-qa-toolchain.sh',import.meta.url),'utf8');
  const compiler=readFileSync(new URL('../../scripts/native/compile-mobile-qa-apk.mjs',import.meta.url),'utf8');
  assert.match(verifier,/measurePreparedNativeFiles\(nativeFiles,\{signedGradle:true\}\)/);
  assert.match(compiler,/digest\(restoreQaSigning\(signedScript\)\)/);
  assert.doesNotMatch(verifier,/appGradleSha256:prep\.appGradleSha256/);
  assert.match(verifier,/verifyElfLoadAlignment\(bytes,abi\)/);
  assert.match(stage,/FINAL_CHECKS as CHECKS/);
  assert.match(verifier,/Object\.fromEntries\(FINAL_CHECKS\.map/);
  for(const tool of ['apksigner','aapt2','zipalign','apkanalyzer','keytool','python3','unzip'])assert.ok(shell.includes(tool));
});

test('candidate artifact is separately labelled and cannot be a persistent signing input', () => {
  const x=fixture(),c={...x.context,source:'candidate',orchestrationSha:x.context.sourceSha};
  const report={...x.report,source:{...x.report.source,kind:'candidate',orchestrationSha:c.sourceSha}};
  const info=publicBuildInfo(report,x.compile,c,x.measured,'candidate-validation');
  assert.equal(info.artifact.name,'Tanik-Android-Candidate-'+c.sourceSha+'-run-123-attempt-1');
  assert.equal(info.artifact.role,'candidate-validation');
  assert.equal(info.source.kind,'candidate');
  assert.equal(info.deviceAccepted,false);
  for(const role of ['ephemeral','signing-input','persistent-test'])assert.throws(()=>publicBuildInfo(report,x.compile,c,x.measured,role));
  assert.throws(()=>publicBuildInfo(x.report,x.compile,x.context,x.measured,'candidate-validation'));
  assert.throws(()=>signingInputArtifactName(c));
  assert.throws(()=>persistentTestArtifactName(c));
});

test('staging requires the same exact Hermes VM runtime as final verification',()=>{
  const x=fixture();
  assert.equal(publicBuildInfo(x.report,x.compile,x.context,x.measured).nativeLibraryCount,4);
  for(const replacement of ['lib/arm64-v8a/libhermes.so','lib/arm64-v8a/libhermestooling.so','lib/x86_64/libhermesvm.so']){
    const y=fixture();
    y.report.nativeLibraries[1].name=replacement;
    assert.throws(()=>publicBuildInfo(y.report,y.compile,y.context,y.measured),/Missing final native library evidence/);
  }
  for(const missing of ['lib/x86_64/libreactnative.so','lib/x86_64/libhermesvm.so']){
    const y=fixture();
    y.report.nativeLibraries=y.report.nativeLibraries.filter(lib=>lib.name!==missing);
    assert.throws(()=>publicBuildInfo(y.report,y.compile,y.context,y.measured),/Missing final native library evidence/);
  }
  const y=fixture();
  y.report.nativeLibraries.push({...y.report.nativeLibraries[0],name:'lib/x86/libother.so'});
  assert.throws(()=>publicBuildInfo(y.report,y.compile,y.context,y.measured),/Missing final native library evidence/);
});
