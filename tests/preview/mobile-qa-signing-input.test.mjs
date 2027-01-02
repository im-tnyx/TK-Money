import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, readdirSync, realpathSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { snapshotApk, requireUnchangedApkPayload } from '../../scripts/native/inspect-mobile-qa-signing-input.mjs';

const SCRIPT=fileURLToPath(new URL('../../scripts/native/mobile-qa-archive.py',import.meta.url));
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
function withTemp(t,fn){
  if(process.platform==='win32'){t.skip('Linux protected signing runner contract');return;}
  if(spawnSync('python3',['--version']).error&&!process.env.CI){t.skip('Python 3 required');return;}
  const root=realpathSync(mkdtempSync(join(tmpdir(),'tanik-intake-fixture.')));
  try{fn(root);}finally{rmSync(root,{recursive:true,force:true});}
}
const CREATE="import sys,json,zipfile,stat,warnings\nwarnings.simplefilter('ignore', UserWarning)\nwith zipfile.ZipFile(sys.argv[1],'w') as z:\n for name,content,kind in json.load(sys.stdin):\n  entry=zipfile.ZipInfo(name)\n  entry.compress_type=zipfile.ZIP_DEFLATED\n  entry.create_system=3\n  entry.external_attr=((stat.S_IFLNK if kind=='link' else stat.S_IFREG)|0o600)<<16\n  z.writestr(entry,content)\n";
function zip(path,rows){
  execFileSync('python3',['-B','-c',CREATE,path],{input:JSON.stringify(rows),stdio:['pipe','pipe','pipe']});
}
function invoke(root,args){
  return spawnSync('python3',['-B',SCRIPT,...args],{cwd:root,encoding:'utf8'});
}
function handoff(root,path,digest=sha(readFileSync(path)),size=readFileSync(path).length){
  return invoke(root,['handoff',path,root,digest,String(size)]);
}
const rows=()=>[['Tanik-debug.apk','fake test APK bytes','file'],['build-info.json','{"fixture":true}','file'],['SHA256SUMS','synthetic checksums','file']];
test('handoff reads only three exact regular files and independently measures bytes',t=>withTemp(t,root=>{
  const path=join(root,'handoff.zip');zip(path,rows());
  const result=handoff(root,path);
  assert.equal(result.status,0,result.stderr);
  const m=JSON.parse(result.stdout);
  assert.equal(m.archiveSha256,sha(readFileSync(path)));
  assert.equal(m.apkSha256,sha('fake test APK bytes'));
  assert.equal(m.infoSha256,sha('{"fixture":true}'));
  assert.deepEqual(readdirSync(m.directory).sort(),['SHA256SUMS','Tanik-debug.apk','build-info.json']);
}));
test('handoff rejects changed digest, size, unsafe entries, duplicate names, links and invalid JSON',t=>withTemp(t,root=>{
  const path=join(root,'handoff.zip');zip(path,rows());
  const reject=result=>{assert.notEqual(result.status,0);assert.equal(result.stdout,'');assert.match(result.stderr,/inspection failed/);assert.ok(!readdirSync(root).some(x=>x.startsWith('tanik-signing-intake.')));};
  reject(handoff(root,path,'0'.repeat(64)));
  reject(handoff(root,path,sha(readFileSync(path)),1));
  for(const mutate of [
    x=>x.push(['extra.txt','bad','file']),x=>x.push(x[0]),x=>x.pop(),x=>x[0][0]='../Tanik-debug.apk',
    x=>x[0][2]='link',x=>x[1][1]='{"x":1,"x":2}',x=>x[1][1]='{"x":NaN}',x=>x[2][1]='x'.repeat(1025)
  ]){
    const x=rows();mutate(x);zip(path,x);reject(handoff(root,path));
  }
  const link=join(root,'linked.zip');symlinkSync(path,link);reject(handoff(root,link));
}));
const apkRows=()=>[
  ['AndroidManifest.xml','manifest','file'],['classes.dex','dex','file'],
  ['assets/index.android.bundle','bundle','file'],['lib/arm64-v8a/libreactnative.so','rn','file'],
  ['lib/arm64-v8a/libhermesvm.so','hermes','file'],['META-INF/TANIKQA.SF','old signature','file'],
  ['META-INF/NOTICE','license','file'],['lib/x86_64/libreactnative.so','rn-x86','file'],
  ['lib/x86_64/libhermesvm.so','hermes-x86','file']
];
test('APK payload comparison ignores only v1 signature metadata, not other content',t=>withTemp(t,root=>{
  const a=join(root,'a.apk'),b=join(root,'b.apk');zip(a,apkRows());
  const before=snapshotApk(a);
  const x=apkRows();x[5]=['META-INF/TANIK.SF','new signature','file'];zip(b,x);
  assert.equal(requireUnchangedApkPayload(before,snapshotApk(b)),true);
  x[6][1]='changed license';zip(b,x);assert.throws(()=>requireUnchangedApkPayload(before,snapshotApk(b)));
  x[6][1]='license';x[2][1]='changed bundle';zip(b,x);assert.throws(()=>requireUnchangedApkPayload(before,snapshotApk(b)));
}));
test('APK snapshot rejects unsafe names, duplicated entries, sensitive files, links and missing required content',t=>withTemp(t,root=>{
  const path=join(root,'bad.apk');
  for(const mutate of [x=>x.push(x[0]),x=>x.push(['../evil','bad','file']),
    x=>x.push(['assets/secret.jks','bad','file']),x=>x.push(['assets/.env','bad','file']),
    x=>x[2][2]='link',x=>x.splice(3,1),x=>x.push(['assets','file collision','file'])]){
    const x=apkRows();mutate(x);zip(path,x);
    assert.throws(()=>snapshotApk(path));
  }
}));
test('QA4d-B2 intake stays separate from the build job',()=>{
  const workflow=readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml',import.meta.url),'utf8').replace(/\r\n/g,'\n').split('\n  sign:\n')[0];
  assert.doesNotMatch(workflow,/inspect-mobile-qa-signing-input|mobile-qa-archive|environment:\s*mobile-signing/);
  assert.throws(()=>requireUnchangedApkPayload({entries:[]},{entries:[]}));
});

test('protected APK archive accepts only the exact reviewed Expo public CA bytes',t=>withTemp(t,root=>{
  const path=join(root,'root.apk');
  const cert=readFileSync(new URL('../../node_modules/expo-updates/android/src/main/certificates/expo-root.pem',import.meta.url),'utf8');
  const digest='901e7b0da287ca154fc09d982d37769b09ee291255b239265b5b0a8b75165baa';
  assert.equal(sha(cert),digest);
  const entry='assets/expo-root.pem';
  zip(path,[...apkRows(),[entry,cert,'file']]);
  const accepted=snapshotApk(path);
  assert.deepEqual(accepted.entries.find(x=>x.name===entry),{name:entry,sha256:digest,bytes:1310,method:8});
  for(const rows of [
    [[entry,cert.slice(0,-1)+'x','file']],
    [[entry,cert+'private bytes','file']],
    [['assets/EXPO-ROOT.PEM',cert,'file']],
    [['other/expo-root.pem',cert,'file']],
    [[entry,cert,'link']],
    [[entry,cert,'file'],[entry,cert,'file']],
    [[entry,cert,'file'],['assets/other.key','bad','file']]
  ]){
    zip(path,[...apkRows(),...rows]);
    assert.throws(()=>snapshotApk(path));
  }
}));

test('protected archive requires both reviewed ABI Hermes VM runtimes, not a legacy or tooling library',t=>withTemp(t,root=>{
  const path=join(root,'hermes.apk'),vm='lib/arm64-v8a/libhermesvm.so';
  zip(path,apkRows());
  assert.ok(snapshotApk(path).entries.some(x=>x.name===vm));
  for(const replacement of ['lib/arm64-v8a/libhermes.so','lib/arm64-v8a/libhermestooling.so','lib/x86_64/libhermesvm.so']){
    const rows=apkRows();rows.find(x=>x[0]===vm)[0]=replacement;
    zip(path,rows);assert.throws(()=>snapshotApk(path));
  }
  for(const name of ['lib/arm64-v8a/libreactnative.so',vm,'lib/x86_64/libreactnative.so','lib/x86_64/libhermesvm.so']){
    zip(path,apkRows().filter(x=>x[0]!==name));
    assert.throws(()=>snapshotApk(path));
  }
  zip(path,[...apkRows(),['lib/x86/libother.so','bad','file']]);
  assert.throws(()=>snapshotApk(path));
}));
