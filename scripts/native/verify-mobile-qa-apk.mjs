import { execFileSync } from 'node:child_process';
import { createHash, X509Certificate } from 'node:crypto';
import { existsSync, lstatSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { QA_IDENTITY, validateMobileQaConfig, isQaProviderAuthority } from './mobile-qa-identity.mjs';
import { verifyBadging, verifyCertificate, verifyApkEntries, verifyOutputMetadata, verifyPreparation, collectPreparedNativeFiles, measurePreparedNativeFiles } from './compile-mobile-qa-apk.mjs';
import { GRADLE, pinGradleWrapper, verifyDevelopmentBundle } from './prepare-mobile-qa-native.mjs';

const PKG=QA_IDENTITY.androidPackage,SCHEME=QA_IDENTITY.scheme,A='android:';
const DOMAINS=Object.freeze(["root","file","database","sharedpref","external","device_root","device_file","device_database","device_sharedpref"]);
const BASE_PERMISSIONS=Object.freeze(["android.permission.INTERNET","android.permission.ACCESS_NETWORK_STATE","android.permission.VIBRATE","android.permission.SYSTEM_ALERT_WINDOW","android.permission.READ_EXTERNAL_STORAGE","android.permission.WRITE_EXTERNAL_STORAGE","android.permission.WAKE_LOCK","android.permission.FOREGROUND_SERVICE",PKG+".DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"]);
const NOTIFICATION_PERMISSIONS=Object.freeze(["android.permission.RECEIVE_BOOT_COMPLETED","android.permission.POST_NOTIFICATIONS","com.google.android.c2dm.permission.RECEIVE"]);
const EXPORTS=Object.freeze({"androidx.profileinstaller.ProfileInstallReceiver":"android.permission.DUMP","androidx.work.impl.diagnostics.DiagnosticsReceiver":"android.permission.DUMP","androidx.work.impl.background.systemjob.SystemJobService":"android.permission.BIND_JOB_SERVICE","com.google.firebase.iid.FirebaseInstanceIdReceiver":"com.google.android.c2dm.permission.SEND"});
const DIGEST=/^[a-f0-9]{64}$/,SHA=/^[a-f0-9]{40}$/;

function children(node,name){return node.children.filter(x=>x.tag===name);}

function one(node,name){const found=children(node,name);if(found.length!==1)throw Error('Expected one '+name+' element.');return found[0];}

function attr(node,name){return node.attrs[A+name];}

function componentName(name){if(typeof name!=='string'||!name)throw Error('Component name missing.');return name.startsWith('.')?PKG+name:name.includes('.')?name:PKG+'.'+name;}

export function verifyManifest(root,notifications=false){
  if(root.tag!=='manifest'||root.attrs.package!==PKG||attr(root,'sharedUserId')!==undefined||root.attrs.split!==undefined||attr(root,'isSplitRequired')==='true')throw Error('Unexpected final package, shared UID or split.');
  const app=one(root,'application');
  if(componentName(attr(app,'name'))!==PKG+'.MainApplication'||attr(app,'allowBackup')!=='false'||attr(app,'debuggable')!=='true'||attr(app,'backupAgent')!==undefined||attr(app,'testOnly')==='true')throw Error('Unexpected final application or backup/debug policy.');
  if(children(root,'instrumentation').length)throw Error('Unexpected instrumentation.');
  const permissions=[];
  const permitted=new Set([...BASE_PERMISSIONS,...(notifications?NOTIFICATION_PERMISSIONS:[])]);
  for(const node of root.children.filter(x=>/^uses-permission(?:-sdk-\d+)?$/.test(x.tag))){
    const name=attr(node,'name');
    if(!permitted.has(name))throw Error('Unreviewed APK permission: '+String(name));
    if(/(?:READ|WRITE)_EXTERNAL_STORAGE$/.test(name)&&(!/^\d+$/.test(attr(node,'maxSdkVersion')??'')||Number(attr(node,'maxSdkVersion'))>32))throw Error('Unbounded legacy storage permission.');
    permissions.push(name);
  }
  if(!permissions.includes('android.permission.INTERNET'))throw Error('Expected baseline permission missing.');
  for(const node of children(root,'permission')){
    if(attr(node,'name')!==PKG+'.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'||!['signature','0x00000002','0x2','2'].includes(attr(node,'protectionLevel')))throw Error('Unexpected custom permission declaration.');
  }
  const metadata=new Map();
  for(const node of children(app,'meta-data')){
    const name=attr(node,'name');
    if(name?.startsWith('expo.modules.updates.')){
      if(metadata.has(name))throw Error('Duplicate update metadata.');
      metadata.set(name,attr(node,'value'));
    }
  }
  if(metadata.get('expo.modules.updates.ENABLED')!=='false'||metadata.get('expo.modules.updates.EXPO_UPDATES_CHECK_ON_LAUNCH')!=='NEVER')throw Error('Final OTA metadata not disabled.');
  for(const name of metadata.keys())if(!['expo.modules.updates.ENABLED','expo.modules.updates.EXPO_UPDATES_CHECK_ON_LAUNCH','expo.modules.updates.EXPO_UPDATES_LAUNCH_WAIT_MS','expo.modules.updates.HAS_EMBEDDED_UPDATE','expo.modules.updates.ENABLE_BSDIFF_PATCH_SUPPORT','expo.modules.updates.EXPO_UPDATES_MAX_UPDATES_TO_KEEP'].includes(name))throw Error('Unreviewed final update metadata.');
  if(metadata.get('expo.modules.updates.HAS_EMBEDDED_UPDATE')==='false')throw Error('Embedded update explicitly disabled.');
  const exported=[],schemes=new Set(),authorities=new Set();
  let launcher=false;
  for(const node of app.children.filter(x=>['activity','activity-alias','service','receiver','provider'].includes(x.tag))){
    const name=componentName(attr(node,'name')),value=attr(node,'exported'),filters=children(node,'intent-filter');
    if(value!==undefined&&!['true','false'].includes(value))throw Error('Unresolved exported flag.');
    if(node.tag==='provider'){
      const list=(attr(node,'authorities')??'').split(';');
      if(value!=='false'||list.some(x=>!isQaProviderAuthority(x)||authorities.has(x)))throw Error('Unexpected provider exposure or authority.');
      list.forEach(x=>authorities.add(x));
    }
    if(value===undefined&&filters.length)throw Error('Intent component missing explicit exported flag.');
    if(value==='true'){
      if(node.tag==='activity'&&name===PKG+'.MainActivity'){
        if(!filters.some(f=>children(f,'action').some(x=>attr(x,'name')==='android.intent.action.MAIN')&&children(f,'category').some(x=>attr(x,'name')==='android.intent.category.LAUNCHER')))throw Error('QA launcher missing.');
        launcher=true;
      }else if(!Object.hasOwn(EXPORTS,name)||attr(node,'permission')!==EXPORTS[name]||(name.startsWith('com.google.firebase.')&&!notifications)){
        throw Error('Unreviewed exported component: '+name);
      }
      exported.push({name,kind:node.tag,permission:attr(node,'permission')??null});
    }
    for(const f of filters){
      if(attr(f,'autoVerify')==='true')throw Error('Unexpected verified app link.');
      for(const data of children(f,'data')){
        const scheme=attr(data,'scheme');
        if(![SCHEME,PKG].includes(scheme)||name!==PKG+'.MainActivity')throw Error('Unreviewed inbound URI filter.');
        schemes.add(scheme);
      }
    }
  }
  if(!launcher||!schemes.has(SCHEME))throw Error('Final QA launcher or scheme missing.');
  return {permissions:[...new Set(permissions)].sort(),exportedComponents:exported.sort((a,b)=>a.name.localeCompare(b.name)),providerAuthorities:[...authorities].sort(),schemes:[...schemes].sort(),cleartextTraffic:attr(app,'usesCleartextTraffic')??'unspecified',backupRef:attr(app,'fullBackupContent'),extractionRef:attr(app,'dataExtractionRules')};
}

export function verifyBackupRules(root,kind){
  function checkExcludes(node){
    if(Object.keys(node.attrs).length||node.children.length!==DOMAINS.length)throw Error('Unexpected backup rule structure.');
    const domains=new Set();
    for(const child of node.children){
      if(child.tag!=='exclude'||child.children.length||Object.keys(child.attrs).length!==2||child.attrs.path!=='.'||!DOMAINS.includes(child.attrs.domain)||domains.has(child.attrs.domain))throw Error('Unexpected backup exclusion.');
      domains.add(child.attrs.domain);
    }
  }
  if(kind==='legacy'){
    if(root.tag!=='full-backup-content')throw Error('Invalid legacy backup XML.');
    checkExcludes(root);
  }else if(kind==='extraction'){
    if(root.tag!=='data-extraction-rules'||Object.keys(root.attrs).length||root.children.length!==2)throw Error('Invalid extraction XML.');
    checkExcludes(one(root,'cloud-backup'));checkExcludes(one(root,'device-transfer'));
  }else throw Error('Unknown backup rule kind.');
}

export function resourcePath(table,ref,name){
  // The resource ID and every configuration must identify the reviewed file.
  const rows=table.split(/\r?\n/),matches=[];
  let packageName='';
  for(let i=0;i<rows.length;i++){
    const pkg=/^\s*Package name=([^\s]+)/.exec(rows[i]);
    if(pkg)packageName=pkg[1];
    const m=/^(\s*)resource (0x[0-9a-fA-F]{8}) (?:[\w.]+:)?xml\/([a-z0-9_]+)(?:\s|$)/.exec(rows[i]);
    if(!m||packageName!==PKG||m[3]!==name)continue;
    const values=[];
    for(let j=i+1;j<rows.length;j++){
      const line=rows[j];if(!line.trim())continue;
      if(line.match(/^\s*/)[0].length<=m[1].length)break;
      values.push(line.trim());
    }
    matches.push({id:m[2].toLowerCase(),values});
  }
  const entry=matches[0];
  const refs=['@xml/'+name,'@'+PKG+':xml/'+name,'@'+entry?.id,'@ref/'+entry?.id,'@'+entry?.id?.slice(2)];
  const file=entry?.values?.length===1?/^\((?:default)?\)\s+\(file\)\s+"?(res\/[A-Za-z0-9_/-]+\.xml)"?(?: type=XML)?$/.exec(entry.values[0]):null;
  if(matches.length!==1||typeof ref!=='string'||!refs.includes(ref.toLowerCase())||!file||
    file[1].split('/').some(part=>!part||part==='.'||part==='..'))throw Error('Unresolved or alternate backup resource: '+name);
  return file[1];
}

// Expo SDK 58.0.23 packages this exact public root CA, not a signing key.
// Pin the original reviewed upstream PEM bytes, not just a filename or a
// generic X.509 type. This must not enable OTA or admit any other PEM.
export const EXPO_ROOT_CERTIFICATE=Object.freeze({
  path:'assets/expo-root.pem',version:'58.0.23',bytes:1310,
  sha256:'901e7b0da287ca154fc09d982d37769b09ee291255b239265b5b0a8b75165baa',
  certificateSha256:'bfbb7f615d4cdfbeeb82e7077ab414c5a7dbc525a2e3c016d7bca44f14a719f0'
});

export function verifyExpoRootCertificate(bytes){
  const policy=EXPO_ROOT_CERTIFICATE;
  if(!Buffer.isBuffer(bytes)||bytes.length!==policy.bytes||createHash('sha256').update(bytes).digest('hex')!==policy.sha256)
    throw Error('Unexpected Expo root certificate bytes.');
  const cert=new X509Certificate(bytes);
  if(!cert.ca||!cert.checkIssued(cert)||!cert.verify(cert.publicKey)||
    createHash('sha256').update(cert.raw).digest('hex')!==policy.certificateSha256)
    throw Error('Unexpected Expo root certificate identity.');
  return policy.sha256;
}

// All other matched entries remain denied; diagnostics never read or print
// their contents. Only the single reviewed path may reach the byte verifier.
export function verifySensitiveEntries(names,{expoUpdatesVersion,readEntry}={}){
  const blocked=names.filter(name=>/(?:^|\/)(?:\.env(?:\.[^/]*)?|google-services\.json|[^/]+\.(?:db|sqlite[0-9]*|pem|key|jks|p12|pfx|keystore))(?:$|\/)/i.test(name));
  if(!blocked.length)return;
  if(blocked.length===1&&blocked[0]===EXPO_ROOT_CERTIFICATE.path&&
    expoUpdatesVersion===EXPO_ROOT_CERTIFICATE.version&&typeof readEntry==='function'){
    verifyExpoRootCertificate(readEntry(EXPO_ROOT_CERTIFICATE.path));
    return;
  }
  const evidence=blocked.slice(0,12).map(name=>{
    const pathSha256=createHash('sha256').update(name,'utf8').digest('hex');
    // Standard archive paths are safe to identify. Redact unusual names
    // (control characters, whitespace, URL syntax, non-ASCII, long names).
    const safe=name.length<=240&&/^[A-Za-z0-9_./+-]+$/.test(name)&&
      !name.startsWith('/')&&!name.split('/').some(part=>part==='.'||part==='..');
    return {path:safe?name:'[redacted]',pathSha256};
  });
  throw Error('Unexpected sensitive artifact entry. Blocked count='+blocked.length+
    '; filename evidence='+JSON.stringify(evidence));
}

// RN 0.88.2 (Hermes 260318099.0.5) uses libhermesvm.so.
// Keep the exact runtime requirement shared by final verification and staging.
export const REQUIRED_NATIVE_LIBRARIES=Object.freeze([
  'lib/arm64-v8a/libreactnative.so',
  'lib/arm64-v8a/libhermesvm.so'
]);

export function verifyRequiredNativeLibraries(libraries){
  if(!Array.isArray(libraries))throw Error('Invalid native library inventory.');
  const missing=REQUIRED_NATIVE_LIBRARIES.filter(name=>!libraries.includes(name));
  if(missing.length)throw Error('Required native libraries missing: '+missing.join(', '));
}

export function verifyElf(header){
  if(header.length<64||[127,69,76,70,2,1,1].some((v,i)=>header[i]!==v)||header[16]!==3||header[17]!==0||header[18]!==183||header[19]!==0||header[20]!==1||header[21]!==0||header[22]!==0||header[23]!==0)throw Error('Native library is not little-endian ELF64 AArch64 shared object.');
}

export const FINAL_CHECKS=Object.freeze(["signature","zipIntegrity","zipAlignment16KiB","embeddedBundle","elfArchitecture","elfLoadAlignment16KiB","finalManifest","backupResources","sourceProvenance"]);

export function verifyElfLoadAlignment(bytes){
  verifyElf(bytes);
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const length=BigInt(bytes.byteLength),offset=view.getBigUint64(32,true);
  const ehsize=view.getUint16(52,true),entsize=view.getUint16(54,true),count=view.getUint16(56,true);
  if(ehsize!==64||entsize!==56||count===0||count===65535||offset<64n||offset+BigInt(count)*56n>length)throw Error('Invalid ELF64 program header table.');
  let loadSegments=0,minAlignment=null;
  for(let i=0;i<count;i++){
    const at=Number(offset)+i*56;
    if(view.getUint32(at,true)!==1)continue; // PT_LOAD
    const fileOffset=view.getBigUint64(at+8,true),vaddr=view.getBigUint64(at+16,true);
    const filesz=view.getBigUint64(at+32,true),memsz=view.getBigUint64(at+40,true),alignment=view.getBigUint64(at+48,true);
    if(alignment<16384n||(alignment&(alignment-1n))!==0n||alignment>BigInt(Number.MAX_SAFE_INTEGER)||
      fileOffset%alignment!==vaddr%alignment||filesz>memsz||fileOffset+filesz>length)throw Error('Invalid or sub-16 KiB ELF PT_LOAD alignment.');
    loadSegments++;
    if(minAlignment===null||alignment<minAlignment)minAlignment=alignment;
  }
  if(loadSegments===0)throw Error('ELF shared object has no loadable segments.');
  return {loadSegments,minLoadAlignment:Number(minAlignment)};
}

export function verifyRun(run){
  if(run.repository!=='im-tnyx/TK-Money'||run.platform!=='android'||run.mode!=='build'||!SHA.test(run.sourceSha)||!SHA.test(run.baseSha)||!SHA.test(run.orchestrationSha)||
    !/^[1-9]\d*$/.test(run.runId)||! /^[1-9]\d*$/.test(run.runNumber)||run.attempt!=='1'||
    !DIGEST.test(run.manifestDigest)||!DIGEST.test(run.lockDigest)||
    !((run.source==='main'&&run.prNumber===''&&run.sourceSha===run.baseSha&&run.orchestrationSha===run.baseSha)||
      (run.source==='pr'&&/^[1-9]\d*$/.test(run.prNumber)&&run.sourceSha!==run.baseSha&&run.orchestrationSha===run.baseSha)||
      (run.source==='candidate'&&/^[1-9]\d*$/.test(run.prNumber)&&run.sourceSha!==run.baseSha&&run.orchestrationSha===run.sourceSha)))throw Error('Invalid immutable run provenance.');
  return run;
}

export function verifyCompileEvidence(build,prep,run,actual){
  if(build?.sourceSha!==run.sourceSha||prep?.sourceSha!==run.sourceSha||build.applicationId!==PKG||prep.applicationId!==PKG||build.label!==QA_IDENTITY.name||prep.label!==QA_IDENTITY.name||
    build.mode!=='embedded-development-synthetic-only'||prep.mode!==build.mode||build.abi!=='arm64-v8a'||build.variant!=='debug'||build.signingMode!=='ephemeral-debug'||build.apkName!=='app-debug.apk'||build.apkBuilt!==true||build.fullIntegrityAccepted!==false||build.deviceAccepted!==false||
    prep.apkBuilt!==false||prep.deviceAccepted!==false||!Number.isSafeInteger(build.versionCode)||build.versionCode<1||!/^\d+\.\d+\.\d+$/.test(build.versionName)||!DIGEST.test(build.certificateSha256))throw Error('Invalid compile evidence.');
  for(const [key,expected] of Object.entries({apkSha256:actual.apkSha256,bundleSha256:actual.bundleSha256,signedGradleSha256:actual.signedGradleSha256})){
    if(!DIGEST.test(expected)||build[key]!==expected)throw Error('Compile digest mismatch: '+key);
  }
  if(prep.bundleSha256!==actual.bundleSha256||build.apkBytes!==actual.apkBytes||prep.bundleBytes!==actual.bundleBytes||!Number.isSafeInteger(actual.apkBytes)||actual.apkBytes<1||!Number.isSafeInteger(actual.bundleBytes)||actual.bundleBytes<100)throw Error('APK or bundle evidence mismatch.');
}

// apkanalyzer returns decoded XML. Use the runner's Python standard library
// for actual XML parsing, not a regex over security-critical attributes.
// No selected app module is loaded by this verifier.
const XML_PARSER = "import sys,json,xml.etree.ElementTree as ET\nraw=sys.stdin.buffer.read(8*1024*1024+1)\nif len(raw)>8*1024*1024 or b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper():\n    raise ValueError('Unsupported APK XML')\ndef node(el):\n    attrs={}\n    for k,v in el.attrib.items():\n        if k.startswith('{http://schemas.android.com/apk/res/android}'):\n            k='android:'+k.split('}',1)[1]\n        if k in attrs:\n            raise ValueError('Duplicate XML attribute')\n        attrs[k]=v\n    return {'tag':el.tag,'attrs':attrs,'children':[node(x) for x in el]}\nprint(json.dumps(node(ET.fromstring(raw))))";
export function decodeApkXml(text){
  try{return JSON.parse(execFileSync('python3',['-I','-c',XML_PARSER],{input:text,encoding:'utf8',timeout:30000,maxBuffer:16*1024*1024,stdio:['pipe','pipe','pipe']}));}
  catch{throw Error('Unable to parse decoded APK XML.');}
}
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const sha=path=>hash(readFileSync(path));
const json=path=>JSON.parse(readFileSync(path,'utf8'));
function regular(root,path){
  const full=join(root,path);
  if(!full.startsWith(root+sep)||!lstatSync(full).isFile()||realpathSync(full)!==full)throw Error('Expected regular QA file: '+path);
  return full;
}
function run(cwd,command,args,binary=false){
  try{return execFileSync(command,args,{cwd,encoding:binary?undefined:'utf8',timeout:120000,maxBuffer:128*1024*1024,stdio:['ignore','pipe','pipe']});}
  catch{throw Error('APK verification subprocess failed: '+command.split('/').pop());}
}
export function verifyMobileQa({workspace,runnerTemp,orchestration,context}){
  const info=verifyRun(context);
  const root=realpathSync(workspace),temp=realpathSync(runnerTemp),trusted=realpathSync(orchestration);
  if(root!==workspace||!root.startsWith(temp+sep+'tanik-mobile-qa-')||root.slice(temp.length+1).includes(sep)||root===trusted||root.startsWith(trusted+sep)||trusted.startsWith(root+sep))throw Error('Expected disposable QA workspace.');
  for(const key of ['GH_TOKEN','GITHUB_TOKEN','EXPO_TOKEN','ACTIONS_RUNTIME_TOKEN','GITHUB_OUTPUT','TANIK_QA_KEY_PASSWORD','TANIK_QA_KEYSTORE'])if(process.env[key]!==undefined)throw Error('Unexpected verification credential.');
  if(run(trusted,'git',['rev-parse','HEAD']).trim()!==info.orchestrationSha||run(root,'git',['rev-parse','HEAD']).trim()!==info.sourceSha||sha(regular(root,'package.json'))!==info.manifestDigest||sha(regular(root,'package-lock.json'))!==info.lockDigest)throw Error('Source or orchestration provenance mismatch.');
  const changed=run(root,'git',['diff','--name-only','-z','HEAD']).split('\0').filter(Boolean).sort();
  if(JSON.stringify(changed)!==JSON.stringify(['app.config.js','app.json']))throw Error('Unexpected tracked scratch changes.');
  const config=validateMobileQaConfig(json(regular(root,'app.json')).expo);
  const prep=json(regular(root,'android/tanik-qa-native-evidence.json')),build=json(regular(root,'android/tanik-qa-apk-evidence.json'));
  const output='android/app/build/outputs/apk/debug/';
  const apk=regular(root,output+'app-debug.apk'),nativeFiles=collectPreparedNativeFiles(root),bundle=nativeFiles.bundleSha256;
  // Fresh measurements use the same canonical layout as the compiler, and
  // reconstruct the original Gradle bytes independently of preparation claims.
  const native=measurePreparedNativeFiles(nativeFiles,{signedGradle:true});
  const appGradleSha256=native.appGradleSha256;
  verifyPreparation(prep,info.sourceSha,native);
  const wrapper=readFileSync(nativeFiles.wrapperPropertiesSha256,'utf8');
  if(prep.gradleDistributionSha256!==GRADLE.distributionSha256||pinGradleWrapper(wrapper,native.gradleWrapperJarSha256)!==wrapper)throw Error('Gradle wrapper pin changed.');
  verifyDevelopmentBundle(readFileSync(bundle,'utf8'));
  const actual={apkSha256:sha(apk),apkBytes:lstatSync(apk).size,bundleSha256:sha(bundle),bundleBytes:lstatSync(bundle).size,signedGradleSha256:sha(regular(root,'android/app/build.gradle'))};
  verifyCompileEvidence(build,prep,info,actual);
  const version=verifyOutputMetadata(json(regular(root,output+'output-metadata.json')),readdirSync(join(root,output)).filter(x=>x.endsWith('.apk')),config.version);
  if(version.versionCode!==build.versionCode||version.versionName!==build.versionName)throw Error('APK output version mismatch.');
  const sdk=realpathSync(process.env.ANDROID_HOME),tools=join(sdk,'build-tools/37.0.0'),analyzer=join(sdk,'cmdline-tools/latest/bin/apkanalyzer');
  if(realpathSync(process.env.ANDROID_SDK_ROOT)!==sdk)throw Error('SDK path mismatch.');
  const sdkTool=(name,args,binary=false)=>run(root,join(tools,name),args,binary);
  const signatures=sdkTool('apksigner',['verify','--verbose','--print-certs','--print-certs-pem',apk]);
  verifyCertificate(signatures,build.certificateSha256);
  if(!/^Verified using v[23] scheme .*: true\s*$/m.test(signatures))throw Error('Modern APK signature scheme missing.');
  verifyBadging(sdkTool('aapt',['dump','badging',apk]),version);
  sdkTool('zipalign',['-c','-P','16','4',apk]);
  run(root,'unzip',['-tq',apk]);
  const entries=run(root,'unzip',['-Z1',apk]);verifyApkEntries(entries);
  const names=entries.trimEnd().split(/\r?\n/),libraries=names.filter(x=>x.startsWith('lib/')&&x.endsWith('.so')).sort();
  const lock=json(regular(root,'package-lock.json'));
  verifySensitiveEntries(names,{expoUpdatesVersion:lock.packages['node_modules/expo-updates']?.version,
    readEntry:name=>run(root,'unzip',['-p',apk,name],true)});
  verifyRequiredNativeLibraries(libraries);
  console.log('Required React Native and Hermes runtime libraries present.');
  const nativeLibraries=[];
  for(const name of libraries){
    if(!/^lib\/arm64-v8a\/[A-Za-z0-9_.+-]+\.so$/.test(name))throw Error('Unexpected native library entry.');
    const bytes=run(root,'unzip',['-p',apk,name],true);
    let alignment;
    try{alignment=verifyElfLoadAlignment(bytes);}catch{throw Error('Invalid or unaligned native library: '+name);}
    nativeLibraries.push({name,bytes:bytes.length,sha256:hash(bytes),...alignment});
  }
  const embedded=run(root,'unzip',['-p',apk,'assets/index.android.bundle'],true);
  if(embedded.length!==actual.bundleBytes||hash(embedded)!==actual.bundleSha256)throw Error('Final packaged bundle mismatch.');
  const notifications=lock.packages['node_modules/expo-notifications']?.version==='58.1.11';
  if(lock.packages['node_modules/expo-notifications']&&!notifications)throw Error('Unreviewed notifications baseline.');
  const decoded=decodeApkXml(run(root,analyzer,['manifest','print',apk]));
  const manifest=verifyManifest(decoded,notifications);
  const table=sdkTool('aapt2',['dump','resources',apk]);
  const legacyPath=resourcePath(table,manifest.backupRef,'tanik_qa_backup_rules'),extractionPath=resourcePath(table,manifest.extractionRef,'tanik_qa_data_extraction_rules');
  if(legacyPath===extractionPath)throw Error('Distinct backup resources required.');
  for(const [kind,path] of [['legacy',legacyPath],['extraction',extractionPath]]){
    if(!names.includes(path))throw Error('Compiled backup resource missing.');
    verifyBackupRules(decodeApkXml(run(root,analyzer,['resources','xml','--file','/'+path,apk])),kind);
  }
  if(sha(apk)!==actual.apkSha256)throw Error('APK changed during verification.');
  const report={schemaVersion:2,repository:info.repository,platform:info.platform,buildMode:info.mode,source:{kind:info.source,prNumber:info.prNumber||null,sha:info.sourceSha,baseSha:info.baseSha,orchestrationSha:info.orchestrationSha,manifestSha256:info.manifestDigest,lockSha256:info.lockDigest},
    run:{id:info.runId,number:info.runNumber,attempt:info.attempt},toolchain:{node:process.version,npm:run(root,'npm',['--version']).trim(),java:run(root,join(process.env.JAVA_HOME,'bin/java'),['--version']).trim().split('\n')[0],androidPlatform:'android-37.0',buildTools:'37.0.0',ndk:'27.1.12297006',cmake:'3.22.1',gradle:'9.4.1',gradleDistributionSha256:GRADLE.distributionSha256,gradleWrapperJarSha256:native.gradleWrapperJarSha256},
    apk:{name:'app-debug.apk',package:PKG,label:QA_IDENTITY.name,variant:'debug',abi:'arm64-v8a',...version,sha256:actual.apkSha256,bytes:actual.apkBytes,certificateSha256:build.certificateSha256,signingMode:'ephemeral-debug',bundleSha256:actual.bundleSha256,bundleBytes:actual.bundleBytes},
    manifest:{...manifest,legacyBackupResource:legacyPath,extractionResource:extractionPath,otaEnabled:false,allowBackup:false},nativeLibraries,
    prepared:{templateSha256:native.templateSha256,manifestSha256:native.manifestSha256,hostSha256:native.hostSha256,appGradleSha256,signedGradleSha256:actual.signedGradleSha256},checks:Object.fromEntries(FINAL_CHECKS.map(k=>[k,true])),dataMode:'synthetic-only',fullIntegrityAccepted:true,deviceAccepted:false};
  writeFileSync(join(root,'android/tanik-qa-verification.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx',mode:0o600});
  console.log('Final static APK verification passed; no artifact upload or device acceptance.');
  return report;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [workspace,runnerTemp,orchestration,repository,source,platform,mode,sourceSha,baseSha,orchestrationSha,prNumber,runId,runNumber,attempt,manifestDigest,lockDigest]=process.argv.slice(2);
  try{verifyMobileQa({workspace,runnerTemp,orchestration,context:{repository,source,platform,mode,sourceSha,baseSha,orchestrationSha,prNumber,runId,runNumber,attempt,manifestDigest,lockDigest}});}
  catch(error){console.error('Final QA verification stopped: '+error.message);process.exitCode=1;}
}
