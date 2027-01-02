import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { requireArtifactRedirect, downloadSigningInput } from '../../scripts/native/download-mobile-qa-signing-input.mjs';
import { persistentBuildInfo } from '../../scripts/native/finalize-mobile-qa-test-apk.mjs';
import { QA_BUILD_TOOLCHAIN, signingInputArtifactName, persistentTestArtifactName } from '../../scripts/native/stage-mobile-qa-artifact.mjs';
import { FINAL_CHECKS } from '../../scripts/native/verify-mobile-qa-apk.mjs';

const SHA='a'.repeat(40),D='b'.repeat(64),OLD='c'.repeat(64),CERT='d'.repeat(64);
const INPUT='e'.repeat(64),FINAL='f'.repeat(64),BUNDLE='1'.repeat(64),REPORT='2'.repeat(64);
const hash=b=>createHash('sha256').update(b).digest('hex');
const context=()=>({repository:'im-tnyx/TK-Money',source:'main',platform:'android',mode:'build',sourceSha:SHA,
  baseSha:SHA,orchestrationSha:SHA,prNumber:'',runId:'123',runNumber:'9',attempt:'1',manifestDigest:D,lockDigest:D});
function artifact(c,bytes){
  const archiveSha=hash(bytes);
  return {upload:{id:'321',digest:archiveSha},meta:{id:321,name:signingInputArtifactName(c),expired:false,
    size_in_bytes:bytes.length,digest:'sha256:'+archiveSha,workflow_run:{id:123,repository_id:1475367706,
      head_repository_id:1475367706,head_branch:'main',head_sha:SHA}}};
}
test('artifact redirect is HTTPS and limited to documented storage hosts',()=>{
  assert.equal(requireArtifactRedirect('https://test.blob.core.windows.net/archive?sig=fake'),'https://test.blob.core.windows.net/archive?sig=fake');
  assert.equal(requireArtifactRedirect('https://results-receiver.actions.githubusercontent.com/archive'),'https://results-receiver.actions.githubusercontent.com/archive');
  for(const url of ['http://test.blob.core.windows.net/archive','https://test.blob.core.windows.net.evil.example/archive',
    'https://test.blob.core.windows.net@evil.example/archive','https://user@test.blob.core.windows.net/archive',
    'https://test.blob.core.windows.net:444/archive','https://test.blob.core.windows.net/archive#x','/relative',
    'https://127.0.0.1/archive','https://api.github.com/archive'])assert.throws(()=>requireArtifactRedirect(url));
});
test('authenticated download binds artifact and strips authorization on archive request',async()=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'tanik-final-download.')));
  try{
    const c=context(),bytes=Buffer.from('synthetic archive fixture'),{upload,meta}=artifact(c,bytes);
    const calls=[],token='fixture-token-not-real';
    const request=async(url,opts)=>{
      calls.push({url,opts});
      if(calls.length===1)return new Response(JSON.stringify({...meta,untrusted:'ignore-me'}),{status:200});
      if(calls.length===2)return new Response(null,{status:302,headers:{location:'https://test.blob.core.windows.net/archive?sig=fake'}});
      return new Response(bytes,{status:200,headers:{'content-length':String(bytes.length)}});
    };
    const result=await downloadSigningInput({context:c,upload,token,runnerTemp:root,request});
    assert.deepEqual(readFileSync(result.archive),bytes);assert.deepEqual(result.artifact,meta);assert.equal(calls.length,3);
    assert.equal(calls[0].url,'https://api.github.com/repos/im-tnyx/TK-Money/actions/artifacts/321');
    assert.equal(calls[1].url,calls[0].url+'/zip');
    for(const call of calls.slice(0,2))assert.equal(call.opts.headers.Authorization,'Bearer '+token);
    assert.equal(calls[2].opts.headers.Authorization,undefined);
    for(const call of calls)assert.equal(call.opts.redirect,'manual');
    assert.ok(!JSON.stringify(result).includes('fixture-token'));assert.ok(!JSON.stringify(result).includes('sig=fake'));
  }finally{rmSync(root,{recursive:true,force:true});}
});
test('download rejects wrong run, redirects, archive bytes and size, with no partial output',async()=>{
  const root=realpathSync(mkdtempSync(join(tmpdir(),'tanik-final-reject.')));
  try{
    const c=context(),bytes=Buffer.from('fixture data'),{upload,meta}=artifact(c,bytes);
    for(const edit of ['run','name','metadata-digest','redirect','second-redirect','length','encoding','digest','oversize','short']){
      let count=0;
      const request=async()=>{
        count++;
        if(count===1){
          const m=JSON.parse(JSON.stringify(meta));
          if(edit==='run')m.workflow_run.id=999;
          if(edit==='name')m.name='other';
          if(edit==='metadata-digest')m.digest='sha256:'+D;
          return new Response(JSON.stringify(m),{status:200});
        }
        if(count===2)return new Response(null,{status:302,headers:{location:edit==='redirect'?'https://evil.example/archive':'https://test.blob.core.windows.net/archive?sig=never-log'}});
        if(edit==='second-redirect')return new Response(null,{status:302,headers:{location:'https://evil.example/archive'}});
        if(edit==='length')return new Response(bytes,{status:200,headers:{'content-length':'1'}});
        if(edit==='encoding')return new Response(bytes,{status:200,headers:{'content-encoding':'gzip'}});
        const body=edit==='digest'?Buffer.alloc(bytes.length,65):edit==='oversize'?Buffer.alloc(bytes.length+1):edit==='short'?bytes.subarray(0,1):bytes;
        return new Response(body,{status:200});
      };
      await assert.rejects(downloadSigningInput({context:c,upload,token:'synthetic-token',runnerTemp:root,request}),/download rejected/);
      assert.deepEqual(readdirSync(root),[]);
      if(['run','name','metadata-digest'].includes(edit))assert.equal(count,1);
      if(edit==='redirect')assert.equal(count,2);
    }
  }finally{rmSync(root,{recursive:true,force:true});}
});
function fixture(){
  const c=context(),info={schemaVersion:2,artifact:{name:signingInputArtifactName(c),role:'signing-input',retentionDays:1},
    repository:c.repository,platform:'android',buildMode:'build',source:{kind:'main',prNumber:null,sha:SHA,baseSha:SHA,
      orchestrationSha:SHA,manifestSha256:D,lockSha256:D},run:{id:'123',number:'9',attempt:'1'},
    toolchain:{...QA_BUILD_TOOLCHAIN,javaVersion:'17.0.17'},
    prepared:Object.fromEntries(['templateSha256','manifestSha256','hostSha256','appGradleSha256','signedGradleSha256'].map(k=>[k,D])),
    apk:{name:'Tanik-debug.apk',package:'com.tanik',label:'Tanik',variant:'debug',abi:'arm64-v8a,x86_64',versionName:'0.1.0',
      versionCode:1,sha256:INPUT,bytes:1000,certificateSha256:OLD,signingMode:'ephemeral-debug',bundleSha256:BUNDLE,bundleBytes:500},
    nativeLibraryCount:4,minNativeLoadAlignment:16384,checks:Object.fromEntries(FINAL_CHECKS.map(k=>[k,true])),
    allowBackup:false,otaEnabled:false,dataMode:'synthetic-only',fullIntegrityAccepted:true,deviceAccepted:false};
  const receipt={artifactId:'321',archiveSha256:D,archiveBytes:2000,inputInfoSha256:REPORT,sourceSha:SHA,runId:'123',attempt:'1',
    inputApkSha256:INPUT,inputApkBytes:1000,inputCertificateSha256:OLD,bundleSha256:BUNDLE,versionCode:1};
  const preflight={apkSha256:INPUT,apkBytes:1000,certificateSha256:OLD,bundleSha256:BUNDLE,nativeLibraryCount:4,minNativeLoadAlignment:16384};
  const postflight={...preflight,apkSha256:FINAL,apkBytes:1100,certificateSha256:CERT};
  const signed={sha256:FINAL,bytes:1100,certificateSha256:CERT,signingMode:'persistent-test',fullIntegrityAccepted:false,deviceAccepted:false};
  const entries=[{name:'assets/index.android.bundle',sha256:BUNDLE,bytes:500,method:8}];
  return {context:c,info,receipt,preflight,postflight,signed,before:{apkSha256:INPUT,apkBytes:1000,entries},
    after:{apkSha256:FINAL,apkBytes:1100,entries:entries.map(x=>({...x}))},expectedCertificate:CERT};
}
test('persistent output rebuilds new certificate, digest, provenance and narrow schema',()=>{
  const f=fixture();
  f.info.arbitrary='do-not-copy';f.info.toolchain.extra='do-not-copy';f.signed.path='private-do-not-copy';
  const result=persistentBuildInfo(f);
  assert.equal(result.schemaVersion,3);assert.equal(result.artifact.name,persistentTestArtifactName(f.context));
  assert.equal(result.artifact.role,'persistent-test');assert.equal(result.artifact.retentionDays,7);
  assert.equal(result.apk.sha256,FINAL);assert.equal(result.apk.certificateSha256,CERT);
  assert.equal(result.apk.bytes,1100);assert.equal(result.input.apkSha256,INPUT);
  assert.equal(result.input.certificateSha256,OLD);assert.equal(result.input.buildInfoSha256,REPORT);
  assert.equal(result.checks.payloadUnchanged,true);assert.equal(result.fullIntegrityAccepted,true);
  assert.equal(result.deviceAccepted,false);assert.ok(!JSON.stringify(result).includes('do-not-copy'));
});
test('finalization rejects stale input, failed verification, changed payload and wrong signer',()=>{
  for(const mutate of [
    f=>f.context.source='pr',f=>f.info.artifact.role='final',f=>f.info.source.lockSha256=REPORT,
    f=>f.receipt.inputInfoSha256='false',f=>f.receipt.archiveBytes=0,f=>f.receipt.runId='999',
    f=>f.info.apk.versionCode=2,f=>f.info.apk.certificateSha256=CERT,
    f=>f.info.toolchain.buildTools='other',f=>f.info.prepared.hostSha256='false',
    f=>f.info.checks.signature=false,f=>f.info.allowBackup=true,f=>f.info.otaEnabled=true,
    f=>f.preflight.apkSha256=FINAL,f=>f.signed.fullIntegrityAccepted=true,f=>f.signed.certificateSha256=OLD,
    f=>f.signed.sha256=INPUT,f=>f.expectedCertificate=OLD,f=>f.postflight.certificateSha256=OLD,
    f=>f.postflight.nativeLibraryCount=3,f=>f.postflight.minNativeLoadAlignment=4096,
    f=>f.postflight.apkBytes=1001,f=>f.after.entries[0].sha256=REPORT,f=>f.after.apkSha256=INPUT
  ]){const f=fixture();mutate(f);assert.throws(()=>persistentBuildInfo(f));}
});
test('credential-free transport and finalization are excluded from the build job',()=>{
  const workflow=readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml',import.meta.url),'utf8').replace(/\r\n/g,'\n').split('\n  sign:\n')[0];
  assert.doesNotMatch(workflow,/download-mobile-qa-signing-input|finalize-mobile-qa-test-apk|environment:\s*mobile-signing|secrets\./);
});
