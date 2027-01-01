import { createRequire } from 'node:module';
import { acceptanceContext, verifyMeasuredAcceptance, ACCEPTANCE_ARTIFACT_KEYS } from './qa-acceptance-scope.mjs';
import { verifyStandardMergerReport, QA_DEBUG_REPORT } from './prepare-mobile-qa-native.mjs';
import { verifyInstalledNativeBaseline } from './mobile-qa-native-baseline.mjs';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, X509Certificate } from 'node:crypto';
import { existsSync, lstatSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { QA_IDENTITY, QA_NATIVE_HOST_PATH, validateMobileQaConfig, QA_ABIS, QA_ABI, verifyRequiredNativeLibraries } from './mobile-qa-identity.mjs';
import { GRADLE, pinGradleWrapper, verifyDevelopmentBundle, QA_LOCAL_NETWORK_PATH, verifyQaLocalNetworkRequest, verifyAcceptanceProjection, verifyQaDebugManifest } from './prepare-mobile-qa-native.mjs';
import { decodeApkXml, verifyManifest } from './mobile-qa-manifest-policy.mjs';

export const ABI = QA_ABI;
export const APK_NAME = 'app-debug.apk';
const MODE = 'embedded-development-synthetic-only';
const DIGEST = /^[a-f0-9]{64}$/;
const TEMPLATE_SIGNING = "    signingConfigs {\n        debug {\n            storeFile file('debug.keystore')\n            storePassword 'android'\n            keyAlias 'androiddebugkey'\n            keyPassword 'android'\n        }\n    }";
const QA_SIGNING = "    signingConfigs {\n        debug {\n            storeFile file(System.getenv('TANIK_QA_KEYSTORE'))\n            storeType 'JKS'\n            storePassword System.getenv('TANIK_QA_KEY_PASSWORD')\n            keyAlias 'tanikqa'\n            keyPassword System.getenv('TANIK_QA_KEY_PASSWORD')\n        }\n    }";

/** Scratch only. Never let an unsigned development build fall back to the
 * Expo template key or to a user's default debug keystore. */
export function removeTemplateSigning(text) {
  const reference = /^([ \t]*)signingConfig signingConfigs\.debug[ \t]*$/gm;
  if (text.split(TEMPLATE_SIGNING).length !== 2 || text.match(reference)?.length !== 2 ||
      !/buildTypes\s*\{\s*debug\s*\{\s*signingConfig signingConfigs\.debug\s*\}/.test(text)) {
    throw Error('Unexpected native signing template.');
  }
  const unsigned = text.replace(TEMPLATE_SIGNING, '').replace(reference, '$1signingConfig null');
  if (/signingConfigs|storeFile|keyAlias|\.keystore|\.jks|\.p12/.test(unsigned) ||
      unsigned.match(/\bsigningConfig\b/g)?.length !== 2) throw Error('Unexpected signing settings.');
  return unsigned;
}

export function patchQaSigning(text){
  if(typeof text!=='string'||text.split(TEMPLATE_SIGNING).length!==2||
    text.includes('TANIK_QA_KEYSTORE')||!text.includes('debuggableVariants = ["debug"]')||
    !/buildTypes\s*\{\s*debug\s*\{\s*signingConfig signingConfigs\.debug\s*\}/.test(text)||
    /^\s*(?:applicationIdSuffix|productFlavors|splits)\b/m.test(text))throw Error('Unexpected generated signing or variant configuration.');
  return text.replace(TEMPLATE_SIGNING,QA_SIGNING);
}

export function restoreQaSigning(text){
  if(typeof text!=='string'||text.split(QA_SIGNING).length!==2||text.includes(TEMPLATE_SIGNING))throw Error('Unexpected compiled QA signing configuration.');
  const original=text.replace(QA_SIGNING,TEMPLATE_SIGNING);
  if(patchQaSigning(original)!==text)throw Error('QA signing patch does not round trip.');
  return original;
}

export function verifyOutputMetadata(m,files,versionName){
  const e=m?.elements?.[0];
  if(m?.artifactType?.type!=='APK'||m.applicationId!==QA_IDENTITY.androidPackage||m.variantName!=='debug'||
    m.elements?.length!==1||e?.outputFile!==APK_NAME||e.type!=='SINGLE'||!Array.isArray(e.filters)||e.filters.length!==0||
    e.versionName!==versionName||!Number.isSafeInteger(e.versionCode)||e.versionCode<1||
    !Array.isArray(files)||files.length!==1||files[0]!==APK_NAME)throw Error('Expected exactly one QA debug APK for the selected version.');
  return {versionName:e.versionName,versionCode:e.versionCode};
}

export function verifyBadging(text,version){
  const rows=text.split(/\r?\n/);
  const packages=rows.filter(l=>l.startsWith('package: '));
  const nativeCode=rows.filter(l=>l.startsWith('native-code:'));
  const abis=nativeCode.length===1?/^native-code: '([^']+)' '([^']+)'$/.exec(nativeCode[0].trimEnd())?.slice(1):null;
  const expected="package: name='"+QA_IDENTITY.androidPackage+"' versionCode='"+version.versionCode+"' versionName='"+version.versionName+"'";
  if(packages.length!==1||!(packages[0]===expected||packages[0].startsWith(expected+' '))||
    rows.filter(l=>l==="application-label:'"+QA_IDENTITY.name+"'").length!==1||
    !rows.includes('application-debuggable')||
    !abis||abis.length!==QA_ABIS.length||!QA_ABIS.every(abi=>abis.includes(abi)))throw Error('APK package, version, label, debug flag or ABI mismatch.');
}

export function verifyCertificate(text,expected){
  if(typeof expected!=='string'||!DIGEST.test(expected)||typeof text!=='string'||text.length>1024*1024)
    throw Error('Valid expected certificate SHA-256 and bounded apksigner report required.');
  const rows=text.split(/\r?\n/);
  const counts=rows.filter(row=>/^Number of signers[ \t]*:/.test(row));
  const count=counts.length===1?/^Number of signers: ([0-9]{1,9})[ \t]*$/.exec(counts[0]):null;
  if(count?.[1]!=='1')throw Error('APK signer report must contain exactly one signer: count='+(count?.[1]??'missing/ambiguous'));
  // No rotation, multiple signer schemes or source-stamp certificate in this
  // single-identity QA lane. Do not mistake a stamp for the signing certificate.
  if(rows.some(row=>/^Verified using v3\.[12] scheme .*: true[ \t]*$/.test(row)||
      /^Verified for SourceStamp: true[ \t]*$/.test(row)||/^Source Stamp Signer\b/.test(row)||
      /^Signer #(?!1\b)[0-9]+\b/.test(row)||/^Signer \(minSdkVersion=/.test(row)))
    throw Error('Unexpected APK signer identity, rotation or source stamp.');
  // The pinned SDK has already cryptographically verified the APK (exit 0).
  // Request PEM explicitly; printed fingerprint labels vary between releases.
  // Hash exactly one canonical X.509 certificate, never a public-key digest
  // or an unverified assertion copied from a text report.
  const begins=rows.flatMap((row,i)=>row.includes('-----BEGIN CERTIFICATE-----')?[i]:[]);
  const ends=rows.flatMap((row,i)=>row.includes('-----END CERTIFICATE-----')?[i]:[]);
  if(begins.length!==1||ends.length!==1||begins[0]>=ends[0]||
      rows[begins[0]]!=='-----BEGIN CERTIFICATE-----'||rows[ends[0]]!=='-----END CERTIFICATE-----')
    throw Error('APK signer report requires exactly one PEM certificate: begin='+begins.length+', end='+ends.length);
  const body=rows.slice(begins[0]+1,ends[0]);
  if(!body.length||body.length>1366||body.some((row,i)=>i===body.length-1?
      !/^[A-Za-z0-9+/]{1,64}={0,2}$/.test(row):!/^[A-Za-z0-9+/]{64}$/.test(row)))
    throw Error('Malformed APK signer PEM body.');
  const encoded=body.join(''),der=Buffer.from(encoded,'base64');
  if(der.toString('base64')!==encoded)throw Error('Noncanonical APK signer PEM encoding.');
  const actual=certificateDigestFromDer(der);
  if(actual!==expected)throw Error('APK must use exactly the fresh QA signing certificate. Expected SHA-256 '+expected+'; observed '+actual+'.');
  // If the tool also emits the old numbered fingerprint, reject any
  // inconsistency rather than silently choosing between conflicting evidence.
  const printed=rows.filter(row=>/^Signer #1 certificate SHA-256 digest:/.test(row));
  if(printed.length>1||printed.some(row=>/^Signer #1 certificate SHA-256 digest: ([a-fA-F0-9]{64})[ \t]*$/.exec(row)?.[1].toLowerCase()!==actual))
    throw Error('Printed APK certificate fingerprint conflicts with measured PEM certificate.');
  return actual;
}

// Keytool -exportcert emits DER. Require one exact canonical X.509 object,
// not PEM, concatenated output, or a hash of a textual fingerprint.
export function certificateDigestFromDer(bytes){
  if(!Buffer.isBuffer(bytes)||bytes.length<100||bytes.length>65536)
    throw Error('Invalid exported QA certificate bytes.');
  let certificate;
  try{certificate=new X509Certificate(bytes);}catch{throw Error('Exported QA certificate is not valid X.509 DER.');}
  if(!certificate.raw.equals(bytes))throw Error('Exported QA certificate is not exactly one DER certificate.');
  return createHash('sha256').update(certificate.raw).digest('hex');
}

// AGP signingReport describes the effective variant, rather than merely the
// text of build.gradle. Validate it before spending time compiling.
export function verifyGradleSigningReport(text,expected,keystore){
  if(typeof text!=='string'||typeof expected!=='string'||!DIGEST.test(expected)||
    typeof keystore!=='string'||!keystore.startsWith('/'))throw Error('Invalid QA signing report context.');
  const rows=text.split(/\r?\n/),starts=rows.flatMap((row,i)=>row==='Variant: debug'?[i]:[]);
  if(starts.length!==1)throw Error('Gradle signing report must contain exactly one debug variant.');
  const start=starts[0]+1,end=rows.findIndex((row,i)=>i>=start&&/^-{5,}[ \t]*$/.test(row));
  if(end<start||rows.slice(start,end).some(row=>row.startsWith('Variant: ')||row.startsWith('Error: ')))
    throw Error('Incomplete or failed Gradle debug signing report.');
  const block=rows.slice(start,end);
  function field(name){
    const found=block.filter(row=>row.startsWith(name+': '));
    if(found.length!==1)throw Error('Missing or ambiguous Gradle debug signing field: '+name);
    return found[0].slice(name.length+2);
  }
  if(field('Config')!=='debug'||field('Store')!==keystore||field('Alias')!=='tanikqa')
    throw Error('Gradle debug variant does not use the fresh QA signing configuration.');
  const fingerprint=field('SHA-256');
  if(!/^(?:[a-fA-F0-9]{64}|[a-fA-F0-9]{2}(?::[a-fA-F0-9]{2}){31})$/.test(fingerprint))
    throw Error('Malformed Gradle debug signing fingerprint.');
  const actual=fingerprint.replaceAll(':','').toLowerCase();
  if(actual!==expected)throw Error('Gradle debug signing certificate mismatch. Expected SHA-256 '+expected+'; observed '+actual+'.');
  return actual;
}

export function verifyApkEntries(entries){
  const list=entries.trimEnd().split(/\r?\n/),seen=new Set(),libraries=[];
  for(const name of list){
    if(!name||name.startsWith('/')||name.includes('\\')||/[\x00-\x1f\x7f]/.test(name)||
      name.split('/').some(x=>x==='.'||x==='..')||seen.has(name)||
      /(?:^|\/)[^/]*\.(?:keystore|jks|p12|pfx|pkcs12)$/i.test(name))throw Error('Unexpected or duplicate APK entry.');
    seen.add(name);
    if(name.startsWith('lib/')&&name.endsWith('.so'))libraries.push(name);
  }
  if(!seen.has('AndroidManifest.xml')||!seen.has('classes.dex')||!seen.has('assets/index.android.bundle'))
    throw Error('APK is missing its manifest, dex or embedded JS.');
  verifyRequiredNativeLibraries(libraries);
}

export function verifyPreparation(e,sourceSha,actual,expectedAcceptance){
  const keys=ACCEPTANCE_ARTIFACT_KEYS;
  if(!/^[a-f0-9]{40}$/.test(sourceSha)||e?.sourceSha!==sourceSha||
    e.applicationId!==QA_IDENTITY.androidPackage||e.label!==QA_IDENTITY.name||e.mode!==MODE||
    e.apkBuilt!==false||e.deviceAccepted!==false||!Number.isSafeInteger(e.bundleBytes)||e.bundleBytes<100||
    actual.bundleBytes!==e.bundleBytes)throw Error('Invalid prepared QA source evidence.');
  for(const key of keys)if(!DIGEST.test(e[key])||e[key]!==actual[key])throw Error('Prepared native digest mismatch: '+key);
  verifyMeasuredAcceptance(e.acceptance,acceptanceContext(expectedAcceptance),sourceSha,actual);
}

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const sha = path => digest(readFileSync(path));
const json = path => JSON.parse(readFileSync(path,'utf8'));

function regular(root,path){
  const full=join(root,path);
  if(!lstatSync(full).isFile()||realpathSync(full)!==full||!full.startsWith(root+sep))throw Error('Expected a regular scratch file: '+path);
  return full;
}
// Share the prepared-file contract across both independent measurement stages.
// The host path follows the canonical package; no legacy-path fallback.
export function collectPreparedNativeFiles(root){
  const paths={
    appConfigSha256:'app.json',appGradleSha256:'android/app/build.gradle',
    wrapperPropertiesSha256:'android/gradle/wrapper/gradle-wrapper.properties',
    gradleWrapperJarSha256:'android/gradle/wrapper/gradle-wrapper.jar',
    bundleSha256:'android/app/src/main/assets/index.android.bundle',
    manifestSha256:'android/app/src/main/AndroidManifest.xml',
      debugManifestSha256:'android/app/src/debug/AndroidManifest.xml',
    hostSha256:QA_NATIVE_HOST_PATH,
    legacyBackupSha256:'android/app/src/main/res/xml/tanik_qa_backup_rules.xml',
    extractionBackupSha256:'android/app/src/main/res/xml/tanik_qa_data_extraction_rules.xml',
    templateSha256:'node_modules/expo/template.tgz',localNetworkPolicySha256:QA_LOCAL_NETWORK_PATH
  };
  return Object.fromEntries(Object.entries(paths).map(([key,path])=>[key,regular(root,path)]));
}

// Re-measure bytes on every invocation. The final verifier reconstructs the
// exact unsigned Gradle input from the signed script, never from report claims.
export function measurePreparedNativeFiles(files,{signedGradle=false}={}){
  verifyQaLocalNetworkRequest(readFileSync(files.localNetworkPolicySha256,'utf8'));
  const actual=Object.fromEntries(Object.entries(files).map(([key,path])=>[key,sha(path)]));
  if(signedGradle){
    const signedScript=readFileSync(files.appGradleSha256,'utf8');
    actual.appGradleSha256=digest(restoreQaSigning(signedScript));
  }
  return {...actual,bundleBytes:lstatSync(files.bundleSha256).size};
}
function run(cwd,command,args,{env=process.env,capture=false,binary=false,timeout=120000}={}){
  try{
    return execFileSync(command,args,{cwd,env,encoding:binary?undefined:'utf8',timeout,maxBuffer:128*1024*1024,
      stdio:['ignore',capture?'pipe':'inherit',capture?'pipe':'inherit']});
  }catch{
    // Do not reprint subprocess arguments, environment or raw captured output.
    throw Error('QA subprocess failed: '+command.split('/').pop());
  }
}
export function formatGradleFailure(error,stage,env){
  const stages={
    'manifest-preflight':':app:signingReport, :app:processDebugManifestForPackage',
    'apk-assembly':':app:assembleDebug'
  };
  if(!Object.hasOwn(stages,stage))throw Error('Unknown QA Gradle diagnostic stage.');
  const publicEnv=new Set(['PATH','HOME','TMPDIR','LANG','JAVA_HOME','ANDROID_HOME','ANDROID_SDK_ROOT',
    'GRADLE_USER_HOME','CI','EXPO_NO_TELEMETRY','EXPO_NO_DOTENV','TANIK_EXPO_GO_PREVIEW']);
  // Only the credential-free workflow allowlist is public. Redact every
  // other supplied environment value, including the ephemeral signing key
  // password and keystore path. Never print argv, env, error.message or stack.
  const privateValues=[...new Set(Object.entries(env??{}).filter(([key,value])=>
    !publicEnv.has(key)&&typeof value==='string'&&value.length>0).map(([,value])=>value))]
    .sort((a,b)=>b.length-a.length);
  function safe(line){
    if(line.length>1600||/[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/.test(line))
      return '[diagnostic line omitted]';
    if(/password|passwd|passphrase|(?:^|[^a-z])(?:token|secret|credential|authorization|cookie|private[_ -]?key|api[_ -]?key|storepass|keypass|keystore[_ -]?pass)(?:s|[^a-z]|$)|-----BEGIN/i.test(line))
      return '[sensitive diagnostic line redacted]';
    // Redact whole lines containing private values, before publishing text.
    for(const value of privateValues){
      if(line.includes(value))return '[sensitive diagnostic line redacted]';
      for(const part of value.split(/\r?\n/))if(part&&line.includes(part))return '[sensitive diagnostic line redacted]';
    }
    return line.replace(/(?:https?|ftp):\/\/\S+/gi,'[URL redacted]')
      .replaceAll('::',': :').replaceAll('##[','# #[').trim();
  }
  const details=[],tasks=new Set();
  let omitted=false;
  function add(line){
    const value=safe(line);
    if(!value||details.includes(value))return;
    if(details.length<24)details.push(value);else omitted=true;
  }
  // Gradle emits its failure report near the end. Treat stdout/stderr
  // independently; discard a partial first line when bounding a stream.
  for(const stream of [error?.stdout,error?.stderr]){
    const raw=typeof stream==='string'?stream:typeof Buffer!=='undefined'&&Buffer.isBuffer(stream)?stream.toString('utf8'):'';
    let tail=raw;
    if(raw.length>65536){
      tail=raw.slice(-65536);
      const first=tail.indexOf('\n');
      tail=first===-1?'':tail.slice(first+1);
      omitted=true;
    }
    let section=false;
    for(const row of tail.split(/\r?\n/)){
      const line=row.trim();
      const task=/^> Task (:[A-Za-z0-9_.:+-]{1,240}) FAILED$/.exec(line)?.[1];
      if(task&&safe(task)===task&&tasks.size<8)tasks.add(task);
      const failed=/^Execution failed for task '(:[A-Za-z0-9_.:+-]{1,240})'\.?$/.exec(line)?.[1];
      if(failed&&safe(failed)===failed&&tasks.size<8)tasks.add(failed);
      if(/^\* (?:What went wrong|Where):$/.test(line)){section=true;add(line);continue;}
      if(/^\* /.test(line)||/^BUILD (?:FAILED|SUCCESSFUL)\b/.test(line)||/^FAILURE:/.test(line))section=false;
      if(section||/^(?:Caused by:|Exception in thread |Error: |Error occurred during initialization|Could not find or load main class|e: |FAILURE:)/.test(line))add(line);
    }
  }
  const status=Number.isSafeInteger(error?.status)&&error.status>=0&&error.status<=255?String(error.status):'unavailable';
  const signal=['SIGTERM','SIGKILL','SIGINT','SIGABRT','SIGHUP','SIGSEGV','SIGPIPE'].includes(error?.signal)?error.signal:'none/unknown';
  const code=['ETIMEDOUT','ENOBUFS','ENOENT','EACCES','EPERM','EAGAIN','EIO','EINVAL','ENOMEM'].includes(error?.code)?error.code:'none/unknown';
  return [
    'QA Gradle failed: '+stage,
    'Requested tasks: '+stages[stage],
    'Exit code: '+status+'; signal: '+signal+'; subprocess error: '+code,
    'Failed task(s): '+([...tasks].join(', ')||'not reported (configuration or launcher failure possible)'),
    ...(details.length?details:['No publishable Gradle failure detail was reported.']),
    ...(omitted?['Diagnostic output bounded; some content omitted.']:[])
  ].map((line,i)=>i?'  [gradle] '+line:line).join('\n');
}

export function runGradle(cwd,java,args,{env,stage,timeout}){
  // Keep both streams private, including assembly. Only the bounded,
  // redacted failure report may reach the CI log; successful output is
  // returned to the signing-report verifier without being printed.
  try{
    return execFileSync(java,args,{cwd,env,encoding:'utf8',timeout,maxBuffer:128*1024*1024,
      stdio:['ignore','pipe','pipe']});
  }catch(error){
    throw Error(formatGradleFailure(error,stage,env));
  }
}

// A real, tiny manifest-only APK exercises the installed SDK signer and
// verifier with the same ephemeral key BEFORE the expensive Gradle build.
// This fixture is private to the run, never staged, installed or uploaded.
function probeQaSigning({signingDir,keystore,signingEnv,tools,sdk,certSha256}){
  const manifest=join(signingDir,'probe-manifest.xml'),unsigned=join(signingDir,'probe-unsigned.apk'),
    signed=join(signingDir,'probe-signed.apk');
  writeFileSync(manifest,'<?xml version="1.0" encoding="utf-8"?>\n'+
    '<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.tanik">'+
    '<uses-sdk android:minSdkVersion="24" android:targetSdkVersion="36"/>'+
    '<application android:hasCode="false" android:allowBackup="false" android:label="Tanik signing probe"/>'+
    '</manifest>\n',{flag:'wx'});
  run(signingDir,join(tools,'aapt2'),['link','-I',join(sdk,'platforms/android-37.0/android.jar'),
    '--manifest',manifest,'-o',unsigned],{capture:true});
  run(signingDir,join(tools,'apksigner'),['sign','--ks',keystore,'--ks-type','JKS',
    '--ks-key-alias','tanikqa','--ks-pass','env:TANIK_QA_KEY_PASSWORD','--key-pass','env:TANIK_QA_KEY_PASSWORD',
    '--v1-signing-enabled','false','--v2-signing-enabled','true','--v3-signing-enabled','true',
    '--v4-signing-enabled','false','--out',signed,unsigned],{env:signingEnv,capture:true});
  const report=run(signingDir,join(tools,'apksigner'),['verify','--verbose','--print-certs','--print-certs-pem',signed],{capture:true});
  try{verifyCertificate(report,certSha256);}
  catch(error){throw Error('SDK signing probe rejected the fresh certificate: '+error.message);}
  if(!/^Verified using v[23] scheme .*: true\s*$/m.test(report))
    throw Error('SDK signing probe requires a modern APK signature.');
  // Both temporary APKs and the manifest are removed with signingDir.
  console.log('SDK signing probe PASS; fresh certificate SHA-256: '+certSha256);
}

function checkSource(root,sourceSha,manifestDigest,lockDigest){
  if(!DIGEST.test(manifestDigest)||!DIGEST.test(lockDigest)||
    run(root,'git',['rev-parse','HEAD'],{capture:true}).trim()!==sourceSha||
    sha(regular(root,'package.json'))!==manifestDigest||sha(regular(root,'package-lock.json'))!==lockDigest)throw Error('Source or dependency inputs changed.');
  const changed=run(root,'git',['diff','--name-only','-z','HEAD'],{capture:true}).split('\0').filter(Boolean).sort();
  if(JSON.stringify(changed)!==JSON.stringify(['app.config.js','app.json']))throw Error('Unexpected tracked scratch changes.');
}

export function compileMobileQa({workspace,sourceSha,manifestDigest,lockDigest,runnerTemp,orchestration,acceptance}){
  const selectedAcceptance=acceptanceContext(acceptance,process.env.TANIK_QA_ACCEPTANCE_SCOPE);
  const root=realpathSync(workspace),temp=realpathSync(runnerTemp),trusted=realpathSync(orchestration);
  if(root!==workspace||!root.startsWith(temp+sep+'tanik-mobile-qa-')||root.slice(temp.length+1).includes(sep)||
    root===trusted||root.startsWith(trusted+sep)||trusted.startsWith(root+sep)||existsSync(join(root,'ios')))throw Error('Expected prepared disposable Android workspace.');
  for(const key of ['GH_TOKEN','GITHUB_TOKEN','EXPO_TOKEN','ACTIONS_RUNTIME_TOKEN','GITHUB_OUTPUT','TANIK_QA_KEYSTORE','TANIK_QA_KEY_PASSWORD']){
    if(process.env[key]!==undefined)throw Error('Unexpected inherited build credential or output path.');
  }
  const home=realpathSync(process.env.HOME);
  if(!home.startsWith(temp+sep+'tanik-mobile-qa-build-home.')||home===root||home.startsWith(root+sep))throw Error('Fresh private build home required.');
  if(!/^[a-f0-9]{40}$/.test(sourceSha))throw Error('Exact source SHA required.');
  checkSource(root,sourceSha,manifestDigest,lockDigest);
  verifyInstalledNativeBaseline(json(regular(root,'package-lock.json')),path=>readFileSync(regular(root,path)));
  const nativeFiles=collectPreparedNativeFiles(root);
  const appConfig=nativeFiles.appConfigSha256,config=json(appConfig).expo;
  validateMobileQaConfig(config);
  if(typeof config.version!=='string'||!/^\d+\.\d+\.\d+$/.test(config.version))throw Error('Unexpected QA application version.');
  const android=join(root,'android'),bundle=nativeFiles.bundleSha256;
  const appGradle=nativeFiles.appGradleSha256,wrapper=nativeFiles.wrapperPropertiesSha256;
  const jar=nativeFiles.gradleWrapperJarSha256;
  const evidence=json(regular(root,'android/tanik-qa-native-evidence.json'));
  const actual=measurePreparedNativeFiles(nativeFiles);
  verifyPreparation(evidence,sourceSha,actual,selectedAcceptance);
  const {parseString}=createRequire(join(root,'package.json'))('xml2js');
  let projection,parseError; parseString(readFileSync(nativeFiles.manifestSha256,'utf8'),{async:false},(error,value)=>{parseError=error;projection=value;});
  if(parseError)throw Error('Invalid prepared manifest XML.');
  verifyAcceptanceProjection(projection,selectedAcceptance);
  verifyQaDebugManifest(readFileSync(nativeFiles.debugManifestSha256,'utf8'),selectedAcceptance);
  if(evidence.gradleDistributionSha256!==GRADLE.distributionSha256||
    pinGradleWrapper(readFileSync(wrapper,'utf8'),actual.gradleWrapperJarSha256)!==readFileSync(wrapper,'utf8'))throw Error('Gradle wrapper pin changed.');
  verifyDevelopmentBundle(readFileSync(bundle,'utf8'));
  if(existsSync(join(android,'app/debug.keystore'))||existsSync(join(android,'app/build'))||
    existsSync(join(android,'tanik-qa-apk-evidence.json')))throw Error('Stale key or APK output present.');
  const javaHome=realpathSync(process.env.JAVA_HOME),sdk=realpathSync(process.env.ANDROID_HOME);
  if(realpathSync(process.env.ANDROID_SDK_ROOT)!==sdk)throw Error('Android SDK path mismatch.');
  const java=join(javaHome,'bin/java'),keytool=join(javaHome,'bin/keytool');
  const tools=join(sdk,'build-tools/37.0.0');
  const gradleHome=mkdtempSync(join(home,'gradle.'));
  const signingDir=mkdtempSync(join(home,'signing.'));
  const keystore=join(signingDir,'qa.jks');
  const signingEnv={...process.env,GRADLE_USER_HOME:gradleHome,
    TANIK_QA_KEYSTORE:keystore,TANIK_QA_KEY_PASSWORD:randomBytes(32).toString('hex')};
  let result;
  try{
    run(android,keytool,['-genkeypair','-alias','tanikqa','-keystore',keystore,'-storetype','JKS',
      '-storepass:env','TANIK_QA_KEY_PASSWORD','-keypass:env','TANIK_QA_KEY_PASSWORD','-keyalg','RSA',
      '-keysize','2048','-validity','365','-dname','CN=Tanik QA,O=Tanik QA,C=IN','-noprompt'],{env:signingEnv,capture:true});
    if(!lstatSync(keystore).isFile()||realpathSync(keystore)!==keystore)throw Error('Fresh QA signing key missing.');
    const cert=run(android,keytool,['-exportcert','-alias','tanikqa','-keystore',keystore,'-storetype','JKS',
      '-storepass:env','TANIK_QA_KEY_PASSWORD'],{env:signingEnv,capture:true,binary:true});
    const certSha256=certificateDigestFromDer(cert);
    console.log('Generated fresh QA certificate SHA-256: '+certSha256);
    probeQaSigning({signingDir,keystore,signingEnv,tools,sdk,certSha256});
    const signedGradle=patchQaSigning(readFileSync(appGradle,'utf8'));
    writeFileSync(appGradle,signedGradle);
    // Confirm the effective debug variant before invoking compilation.
    // The report is captured, not dumped: only public certificate hashes
    // and fixed diagnostic messages are emitted. No password on argv.
    const gradleLauncher=['-Dorg.gradle.appname=gradlew','-classpath',jar,'org.gradle.wrapper.GradleWrapperMain'];
    const gradleFlags=['--no-daemon','--max-workers=2','--console=plain','--no-build-cache','-PreactNativeArchitectures='+ABI];
    console.log('Gradle manifest/signing preflight started.');
    const signingReport=runGradle(android,java,[...gradleLauncher,':app:signingReport',':app:processDebugManifestForPackage',...gradleFlags],
      {env:signingEnv,stage:'manifest-preflight',timeout:8*60*1000});
    console.log('Gradle debug signing report PASS; certificate SHA-256: '+verifyGradleSigningReport(signingReport,certSha256,keystore));
    // Run the same policy on AGP's actual packaged debug manifest before the
    // expensive assembly. This cannot substitute for decoding the final APK.
    const lock=json(regular(root,'package-lock.json'));
    const notifications=lock.packages['node_modules/expo-notifications']?.version==='58.1.12';
    if(lock.packages['node_modules/expo-notifications']&&!notifications)throw Error('Unreviewed notifications baseline.');
    const packagedManifest=regular(root,'android/app/build/intermediates/packaged_manifests/debug/processDebugManifestForPackage/AndroidManifest.xml');
    verifyManifest(decodeApkXml(readFileSync(packagedManifest,'utf8')),notifications);
    if (selectedAcceptance.scope === 'standard') {
      verifyStandardMergerReport(readFileSync(regular(root,QA_DEBUG_REPORT),'utf8'),root);
    }
    console.log('Packaged debug manifest policy PASS before APK assembly.');
    // Invoke the same verified wrapper and run-private Gradle state.
    // No release compilation, cached key or production credential.
    console.log('Gradle dual-ABI debug assembly started (arm64-v8a, x86_64).');
    runGradle(android,java,[...gradleLauncher,':app:assembleDebug',...gradleFlags],{env:signingEnv,stage:'apk-assembly',timeout:45*60*1000});
    checkSource(root,sourceSha,manifestDigest,lockDigest);
    for(const [key,path] of Object.entries(nativeFiles)){
      const expected=key==='appGradleSha256'?digest(signedGradle):actual[key];
      if(sha(path)!==expected)throw Error('Native input changed during compile: '+key);
    }
    const outDir=join(android,'app/build/outputs/apk/debug');
    if(realpathSync(outDir)!==outDir)throw Error('Unexpected APK output path.');
    const metadata=json(regular(root,'android/app/build/outputs/apk/debug/output-metadata.json'));
    const version=verifyOutputMetadata(metadata,readdirSync(outDir).filter(x=>x.endsWith('.apk')),config.version);
    const apk=regular(root,'android/app/build/outputs/apk/debug/'+APK_NAME);
    const signatures=run(android,join(tools,'apksigner'),['verify','--verbose','--print-certs','--print-certs-pem',apk],{capture:true});
    console.log('Compiled APK signing certificate PASS; SHA-256: '+verifyCertificate(signatures,certSha256));
    const badging=run(android,join(tools,'aapt'),['dump','badging',apk],{capture:true});
    verifyBadging(badging,version);
    run(android,'unzip',['-tq',apk],{capture:true});
    verifyApkEntries(run(android,'unzip',['-Z1',apk],{capture:true}));
    const embedded=run(android,'unzip',['-p',apk,'assets/index.android.bundle'],{capture:true,binary:true});
    if(embedded.length!==evidence.bundleBytes||digest(embedded)!==evidence.bundleSha256)throw Error('Packaged JS differs from the prepared bundle.');
    result={acceptance:evidence.acceptance,sourceSha,applicationId:QA_IDENTITY.androidPackage,label:QA_IDENTITY.name,mode:MODE,
      abi:ABI,variant:'debug',...version,certificateSha256:certSha256,signingMode:'ephemeral-debug',
      apkName:APK_NAME,apkSha256:sha(apk),apkBytes:lstatSync(apk).size,bundleSha256:evidence.bundleSha256,
      signedGradleSha256:sha(appGradle),apkBuilt:true,fullIntegrityAccepted:false,deviceAccepted:false};
  }finally{
    // Only the directory created by this invocation is removed. No device
    // uninstall or data reset; no private key leaves the runner.
    rmSync(signingDir,{recursive:true,force:true});
    delete signingEnv.TANIK_QA_KEY_PASSWORD;
    delete signingEnv.TANIK_QA_KEYSTORE;
  }
  writeFileSync(join(android,'tanik-qa-apk-evidence.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
  console.log('QA dual-ABI debug APK compiled and basic identity/signature/bundle checks passed. No artifact upload or device acceptance.');
  return result;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  process.umask(0o077);
  const [workspace,sourceSha,manifestDigest,lockDigest,runnerTemp,orchestration]=process.argv.slice(2);
  try{compileMobileQa({workspace,sourceSha,manifestDigest,lockDigest,runnerTemp,orchestration});}
  catch(error){console.error('QA APK compilation stopped: '+error.message);process.exitCode=1;}
}
