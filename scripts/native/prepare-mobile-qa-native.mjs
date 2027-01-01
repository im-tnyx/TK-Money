import { acceptanceContext, bindAcceptance } from './qa-acceptance-scope.mjs';
import expoProject from '../../config/expo-project.cjs';
const { resolveExpoProject } = expoProject;
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { verifyInstalledNativeBaseline, verifyNativeTemplate } from './mobile-qa-native-baseline.mjs';
import { QA_IDENTITY, QA_NATIVE_HOST_PATH, createMobileQaConfig, validateMobileQaConfig, requireProductionProject, isQaProviderAuthority } from './mobile-qa-identity.mjs';

export const GRADLE = Object.freeze({
  "url": "https\\://services.gradle.org/distributions/gradle-9.4.1-bin.zip",
  "distributionSha256": "2ab2958f2a1e51120c326cad6f385153bb11ee93b3c216c5fccebfdfbb7ec6cb",
  "jarSha256": "55243ef57851f12b070ad14f7f5bb8302daceeebc5bce5ece5fa6edb23e1145c",
  "templateJarSha256": "b3a875ddc1f044746e1b1a55f645584505f4a10438c1afea9f15e92a7c42ec13",
  "jarBytes": 48966,
  "jarUrl": "https://raw.githubusercontent.com/gradle/gradle/2d6327017519d23b96af35865dc997fcb544fb40/gradle/wrapper/gradle-wrapper.jar"
});
const DOMAINS = Object.freeze(["root","file","database","sharedpref","external","device_root","device_file","device_database","device_sharedpref"]);

export function pinGradleWrapper(text,jarDigest){
  if(jarDigest!==GRADLE.jarSha256)throw Error('Unexpected Gradle wrapper JAR checksum.');
  const props=new Map();
  for(const line of text.split(/\r?\n/)){
    if(!line.trim()||line.startsWith('#'))continue;
    const m=/^([A-Za-z0-9]+)=(.+)$/.exec(line);
    if(!m||props.has(m[1]))throw Error('Invalid or duplicate Gradle wrapper property.');
    props.set(m[1],m[2]);
  }
  const expected={distributionBase:'GRADLE_USER_HOME',distributionPath:'wrapper/dists',distributionUrl:GRADLE.url,
    networkTimeout:'10000',validateDistributionUrl:'true',zipStoreBase:'GRADLE_USER_HOME',zipStorePath:'wrapper/dists'};
  for(const [k,v] of Object.entries(expected))if(props.get(k)!==v)throw Error('Unexpected Gradle wrapper property: '+k);
  for(const k of props.keys())if(!Object.hasOwn(expected,k)&&k!=='distributionSha256Sum')throw Error('Unreviewed Gradle wrapper property.');
  if(props.has('distributionSha256Sum')&&props.get('distributionSha256Sum')!==GRADLE.distributionSha256)throw Error('Unexpected Gradle distribution checksum.');
  return Object.entries({...expected,distributionSha256Sum:GRADLE.distributionSha256}).map(([k,v])=>k+'='+v).join('\n')+'\n';
}

// SDK 58's reviewed template uses a 9.3.x wrapper JAR with a 9.4.1
// distribution URL. Never execute that old JAR or an unrecognized binary.
// Retain the already approved 9.4.1 execution pin.
export function planGradleWrapperRepair(text,generatedDigest){
  if(generatedDigest!==GRADLE.jarSha256&&generatedDigest!==GRADLE.templateJarSha256)
    throw Error('Unexpected generated Gradle wrapper JAR checksum: '+generatedDigest);
  return {properties:pinGradleWrapper(text,GRADLE.jarSha256),replace:generatedDigest!==GRADLE.jarSha256};
}

export async function downloadPinnedGradleWrapper(fetcher=fetch){
  const response=await fetcher(GRADLE.jarUrl,{redirect:'error',signal:AbortSignal.timeout(30000)});
  if(!response.ok||response.redirected||!response.body)throw Error('Official Gradle wrapper download failed.');
  const reader=response.body.getReader(),chunks=[];
  let size=0;
  try{
    for(;;){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>GRADLE.jarBytes)throw Error('Official Gradle wrapper download exceeds pinned size.');
      chunks.push(Buffer.from(value));
    }
  }finally{
    await reader.cancel();
    reader.releaseLock();
  }
  const bytes=Buffer.concat(chunks,size);
  if(size!==GRADLE.jarBytes||createHash('sha256').update(bytes).digest('hex')!==GRADLE.jarSha256)
    throw Error('Official Gradle wrapper download checksum mismatch.');
  return bytes;
}

export function patchMainApplication(text,factory){
  const anchor='ExpoReactHostFactory.getDefaultReactHost(';
  if(!factory.includes('useDevSupport: Boolean')||!factory.includes('jsBundleAssetPath: String = "index.android.bundle"')||
    text.split(anchor).length!==2||!text.includes('package '+QA_IDENTITY.androidPackage+'\n')||/\buseDevSupport\s*=/.test(text))throw Error('Unexpected Expo native host; do not patch.');
  return text.replace(anchor,anchor+'\n      useDevSupport = false,');
}

export function patchAppGradle(text){
  const pkg=QA_IDENTITY.androidPackage;
  for(const property of ['namespace','applicationId']){
    const matches=[...text.matchAll(new RegExp('^\\s*'+property+'\\s+["\\\']([^"\\\']+)["\\\']\\s*;?\\s*$','gm'))];
    if(matches.length!==1||matches[0][1]!==pkg)throw Error('Unexpected generated Android '+property+'.');
  }
  if(/^\s*(?:applicationIdSuffix|debuggableVariants|productFlavors)\b/m.test(text)||text.split('react {').length!==2)throw Error('Unexpected Android variant configuration.');
  return text.replace('react {','react {\n    // QA-only: debug consumes the manually embedded development bundle.\n    debuggableVariants = ["debug"]');
}

// Scope this normalization to the two exact reviewed Expo baselines in the
// disposable Android QA workspace. React Native's debug library declares
// ACCESS_LOCAL_NETWORK for Metro; Expo otherwise requests it at app startup.
export const QA_LOCAL_NETWORK_PATH="node_modules/expo/android/src/main/java/expo/modules/LocalNetworkPermission.kt";
const QA_LOCAL_NETWORK_PERMISSION='android.permission.ACCESS_LOCAL_NETWORK';
const TOOLS_NAMESPACE='http://schemas.android.com/tools';
const REVIEWED_LOCAL_NETWORK_SOURCE="package expo.modules\n\nimport android.app.Activity\nimport android.content.pm.PackageManager\nimport android.os.Build\nimport com.facebook.react.common.build.ReactBuildConfig\n\n// Android 17 blocks dev server traffic until the app holds the permission React Native's debug manifest declares.\ninternal object LocalNetworkPermission {\n  const val PERMISSION = \"android.permission.ACCESS_LOCAL_NETWORK\"\n  const val REQUEST_CODE = 0x4c4e\n\n  private const val FIRST_ENFORCED_SDK = 37\n\n  fun shouldRequest(activity: Activity): Boolean =\n    ReactBuildConfig.DEBUG &&\n      Build.VERSION.SDK_INT >= FIRST_ENFORCED_SDK &&\n      activity.checkSelfPermission(PERMISSION) != PackageManager.PERMISSION_GRANTED\n}\n";
export const QA_LOCAL_NETWORK_SOURCE="package expo.modules\n\nimport android.app.Activity\n\n// Standalone synthetic QA uses the embedded bundle, never the Metro dev server.\ninternal object LocalNetworkPermission {\n  const val PERMISSION = \"android.permission.ACCESS_LOCAL_NETWORK\"\n  const val REQUEST_CODE = 0x4c4e\n\n  @Suppress(\"UNUSED_PARAMETER\")\n  fun shouldRequest(activity: Activity): Boolean = false\n}\n";

export function patchQaLocalNetworkRequest(text){
  if(text!==REVIEWED_LOCAL_NETWORK_SOURCE)throw Error('Unreviewed Expo local-network request implementation.');
  return QA_LOCAL_NETWORK_SOURCE;
}

export function verifyQaLocalNetworkRequest(text){
  if(text!==QA_LOCAL_NETWORK_SOURCE)throw Error('QA local-network request suppression changed.');
}

function localNetworkMarkers(xml){
  const m=xml?.manifest;
  if(!m?.$||typeof m.$!=='object'||(m.$['xmlns:tools']!==undefined&&m.$['xmlns:tools']!==TOOLS_NAMESPACE))
    throw Error('Unexpected QA manifest tools namespace.');
  for(const tag of Object.keys(m).filter(k=>/^uses-permission-sdk-\d+$/.test(k))){
    if(!Array.isArray(m[tag])||m[tag].some(e=>e.$?.['android:name']===QA_LOCAL_NETWORK_PERMISSION))
      throw Error('Unexpected SDK-scoped local-network declaration.');
  }
  const permissions=m['uses-permission']??[];
  if(!Array.isArray(permissions))throw Error('Invalid QA permission declarations.');
  return {m,permissions,matches:permissions.filter(e=>e.$?.['android:name']===QA_LOCAL_NETWORK_PERMISSION)};
}

export function blockQaLocalNetwork(xml){
  const {m,permissions,matches}=localNetworkMarkers(xml);
  if(matches.length>1||matches.some(e=>Object.keys(e).length!==1||
    Object.keys(e.$).some(k=>!['android:name','tools:node'].includes(k))||
    (e.$['tools:node']!==undefined&&e.$['tools:node']!=='remove')))
    throw Error('Conflicting QA local-network declarations.');
  m.$['xmlns:tools']=TOOLS_NAMESPACE;
  m['uses-permission']=[...permissions.filter(e=>e.$?.['android:name']!==QA_LOCAL_NETWORK_PERMISSION),
    {$:{'android:name':QA_LOCAL_NETWORK_PERMISSION,'tools:node':'remove'}}];
  verifyQaLocalNetworkManifest(xml);
}

export function verifyQaLocalNetworkManifest(xml){
  const {m,matches}=localNetworkMarkers(xml);
  if(m.$['xmlns:tools']!==TOOLS_NAMESPACE||matches.length!==1||
    !isDeepStrictEqual(matches[0],{$:{'android:name':QA_LOCAL_NETWORK_PERMISSION,'tools:node':'remove'}}))
    throw Error('QA manifest must remove Metro local-network permission.');
}

export function verifyNativeManifest(xml,patched=false){
  const m=xml?.manifest,app=m?.application?.[0],a=app?.$;
  if(m?.application?.length!==1||!a||m.$?.['android:sharedUserId']!==undefined||
    (m.$?.package!==undefined&&m.$.package!==QA_IDENTITY.androidPackage)||
    a['android:allowBackup']!=='false'||a['android:backupAgent']!==undefined||a['android:label']!=='@string/app_name'||
    !['.MainApplication',QA_IDENTITY.androidPackage+'.MainApplication'].includes(a['android:name']))throw Error('Unexpected QA manifest identity or backup policy.');
  const allowedBackup={'android:fullBackupContent':'@xml/tanik_qa_backup_rules','android:dataExtractionRules':'@xml/tanik_qa_data_extraction_rules'};
  // Locked SecureStore can contribute both library references during prebuild.
  // Accept only that exact pair for replacement by QA's all-domain exclusions.
  const secureStore=a['android:fullBackupContent']==='@xml/secure_store_backup_rules'&&
    a['android:dataExtractionRules']==='@xml/secure_store_data_extraction_rules';
  for(const [key,value] of Object.entries(allowedBackup)){
    if(patched?a[key]!==value:!secureStore&&a[key]!==undefined)throw Error('Conflicting or missing QA backup rules.');
  }
  if(patched)verifyQaLocalNetworkManifest(xml);
  const values=new Map();
  for(const entry of app['meta-data']??[]){const attr=entry.$??{},name=attr['android:name'];if(name?.startsWith('expo.modules.updates.')){if(values.has(name))throw Error('Duplicate update metadata.');values.set(name,attr['android:value']);}}
  if(values.get('expo.modules.updates.ENABLED')!=='false'||values.get('expo.modules.updates.EXPO_UPDATES_CHECK_ON_LAUNCH')!=='NEVER')throw Error('Native OTA is not disabled.');
  for(const name of values.keys())if(/UPDATE_URL|RUNTIME_VERSION|REQUEST_HEADERS|CODE_SIGNING|DISABLE_ANTI_BRICKING_MEASURES/.test(name))throw Error('Unexpected production update metadata.');
  const schemes=new Set();
  for(const kind of ['activity','activity-alias','service','receiver','provider']){
    for(const component of app[kind]??[]){
      const authority=component.$?.['android:authorities'];
      if(authority&&authority.split(';').some(v=>!isQaProviderAuthority(v,true)))throw Error('Non-QA provider authority.');
      for(const filter of component['intent-filter']??[]){
        if(filter.$?.['android:autoVerify']==='true')throw Error('QA must not register verified app links.');
        for(const item of filter.data??[]){
          const scheme=item.$?.['android:scheme'];
          if(scheme!==QA_IDENTITY.scheme&&scheme!==QA_IDENTITY.androidPackage)throw Error('Unexpected QA intent scheme.');
          schemes.add(scheme);
        }
      }
    }
  }
  if(!schemes.has(QA_IDENTITY.scheme))throw Error('QA scheme missing.');
  return app;
}


export const RESET_ONLY_PERMISSIONS = Object.freeze([
  "android.permission.USE_BIOMETRIC",
  "android.permission.USE_FINGERPRINT",
  "com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE",
  "com.sec.android.provider.badge.permission.READ",
  "com.sec.android.provider.badge.permission.WRITE",
  "com.htc.launcher.permission.READ_SETTINGS",
  "com.htc.launcher.permission.UPDATE_SHORTCUT",
  "com.sonyericsson.home.permission.BROADCAST_BADGE",
  "com.sonymobile.home.permission.PROVIDER_INSERT_BADGE",
  "com.anddoes.launcher.permission.UPDATE_COUNT",
  "com.majeur.launcher.permission.UPDATE_BADGE",
  "com.huawei.android.launcher.permission.CHANGE_BADGE",
  "com.huawei.android.launcher.permission.READ_SETTINGS",
  "com.huawei.android.launcher.permission.WRITE_SETTINGS",
  "android.permission.READ_APP_BADGE",
  "com.oppo.launcher.permission.READ_SETTINGS",
  "com.oppo.launcher.permission.WRITE_SETTINGS",
  "me.everything.badger.permission.BADGE_COUNT_READ",
  "me.everything.badger.permission.BADGE_COUNT_WRITE"
]);
export const RESET_ONLY_SERVICE = 'com.google.android.gms.auth.api.signin.RevocationBoundService';
function resetProjectionParts(xml) {
  const m=xml?.manifest, app=m?.application?.[0];
  if (!m || !app || !Array.isArray(m.application) || m.application.length!==1) throw Error('Malformed QA manifest.');
  if(Object.keys(m).some(k=>k.startsWith('uses-permission')&&k!=='uses-permission'&&!/^uses-permission-sdk-\d+$/.test(k)))throw Error('Unsupported QA permission declaration form.');
  for (const tag of Object.keys(m).filter(k=>k==='uses-permission'||/^uses-permission-sdk-\d+$/.test(k))) {
    if (!Array.isArray(m[tag]) || m[tag].some(x=>!x || typeof x!=='object' || !x.$ || typeof x.$!=='object' || Array.isArray(x.$)||typeof x.$['android:name']!=='string'||!x.$['android:name'].trim()||x.$['android:name']!==x.$['android:name'].trim())) throw Error('Malformed QA permission declarations.');
    if (tag!=='uses-permission' && m[tag].some(x=>RESET_ONLY_PERMISSIONS.includes(x.$['android:name']))) throw Error('SDK-specific deferred permission requires review.');
  }
  if (app.service!==undefined && (!Array.isArray(app.service) || app.service.some(x=>!x||typeof x!=='object'||!x.$||typeof x.$!=='object'||Array.isArray(x.$)||typeof x.$['android:name']!=='string'||!x.$['android:name'].trim()||x.$['android:name']!==x.$['android:name'].trim()))) throw Error('Malformed QA service declarations.');
  return {m,app,permissions:m['uses-permission']??[],services:app.service??[]};
}
const removal = name => ({$:{'android:name':name,'tools:node':'remove'}});
function isRemoval(node,name) { return isDeepStrictEqual(node,removal(name)); }
export function verifyResetOnlyQaDeferredSurfaces(xml) {
  const {permissions,services}=resetProjectionParts(xml);
  for (const name of RESET_ONLY_PERMISSIONS) {
    const found=permissions.filter(x=>x.$['android:name']===name);
    if (found.length!==1||!isRemoval(found[0],name)) throw Error('Missing or conflicting deferred permission removal.');
  }
  const found=services.filter(x=>x.$['android:name']===RESET_ONLY_SERVICE);
  if (found.length!==1||!isRemoval(found[0],RESET_ONLY_SERVICE)) throw Error('Missing or conflicting deferred service removal.');
}
// The Expo SDK 58 Debug overlay is fixed by the reviewed template. Keep the
// standard policy here, separate from the local-only Reset projection in main.
const DEBUG_TEMPLATE = 'fb1795032c764d975376e1612ab7022058eca2268a45efbe731a47a5d3ac0f60';
const debugPermissions = RESET_ONLY_PERMISSIONS.map(name =>
  '    <uses-permission android:name="'+name+'" tools:node="remove"/>\n').join('');
const debugService = '>\n        <service android:name="'+RESET_ONLY_SERVICE+'" tools:node="remove"/>\n    </application>';
function requireDebugTemplate(text) {
  if (createHash('sha256').update(text).digest('hex') !== DEBUG_TEMPLATE) {
    throw Error('Unreviewed Expo Debug overlay.');
  }
}
export function qaDebugManifest(template, context) {
  requireDebugTemplate(template);
  if (acceptanceContext(context).scope !== 'standard') return template;
  return template.replace('    <application ',debugPermissions+'    <application ')
    .replace(' />\n</manifest>',debugService+'\n</manifest>');
}
export function verifyQaDebugManifest(text, context) {
  const template = text.replace(debugPermissions,'').replace(debugService,' />');
  if (text !== qaDebugManifest(template,context)) throw Error('Debug overlay does not match acceptance scope.');
}
// AGP leaves empty declarations when using a selector with tools:node="remove".
// Require its actual merge provenance as well as checking the final manifest.
export const QA_DEBUG_REPORT = 'android/app/build/outputs/logs/manifest-merger-debug-report.txt';
export function verifyStandardMergerReport(report, root) {
  const lines = report.split(/\r?\n/);
  const overlay = 'ADDED from '+join(root,'android/app/src/debug/AndroidManifest.xml')+':';
  for (const name of [...RESET_ONLY_PERMISSIONS,RESET_ONLY_SERVICE]) {
    const service = name === RESET_ONLY_SERVICE;
    const label = (service ? 'service#' : 'uses-permission#')+name;
    let contributor;
    if (service) contributor = 'com.google.android.gms:play-services-auth:22.0.0';
    else if (['android.permission.USE_BIOMETRIC','android.permission.USE_FINGERPRINT'].includes(name)) {
      contributor = 'androidx.biometric:biometric:1.1.0';
    } else if (name === 'com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE') {
      contributor = 'com.android.installreferrer:installreferrer:2.2';
    } else contributor = 'me.leolin:ShortcutBadger:1.1.22';
    const i = lines.indexOf(label);
    if (i < 0 || i !== lines.lastIndexOf(label) || !lines[i+1]?.startsWith(overlay) ||
        !lines[i+2]?.startsWith('REJECTED from ['+contributor+'] ') || lines[i+3] !== '\ttools:node') {
      throw Error('Missing or unexpected manifest contributor for '+name);
    }
  }
}
export function verifyAcceptanceProjection(xml, context) {
  const c=acceptanceContext(context);
  if (c.scope==='pr47-reset-only') return verifyResetOnlyQaDeferredSurfaces(xml);
  const {permissions,services}=resetProjectionParts(xml);
  if (permissions.some(x=>RESET_ONLY_PERMISSIONS.includes(x.$['android:name'])) ||
      services.some(x=>x.$['android:name']===RESET_ONLY_SERVICE)) {
    throw Error('Unexpected app-owned deferred surface in standard QA.');
  }
}
export function blockResetOnlyQaDeferredSurfaces(xml, scope) {
  if (scope!=='pr47-reset-only') throw Error('Explicit Reset-only QA scope required.');
  const {m,app,permissions,services}=resetProjectionParts(xml);
  verifyNativeManifest(xml,true);
  for (const name of RESET_ONLY_PERMISSIONS) {
    const found=permissions.filter(x=>x.$['android:name']===name);
    if (found.length>1||found.some(x=>!isRemoval(x,name)&&!isDeepStrictEqual(x,{$:{'android:name':name}}))) throw Error('Unreviewed deferred permission declaration.');
  }
  const found=services.filter(x=>x.$['android:name']===RESET_ONLY_SERVICE);
  if (found.length>1||found.some(x=>!isRemoval(x,RESET_ONLY_SERVICE))) throw Error('Unexpected app-owned deferred service declaration.');
  m['uses-permission']=[...permissions.filter(x=>!RESET_ONLY_PERMISSIONS.includes(x.$['android:name'])),...RESET_ONLY_PERMISSIONS.map(removal)];
  app.service=[...services.filter(x=>x.$['android:name']!==RESET_ONLY_SERVICE),removal(RESET_ONLY_SERVICE)];
  verifyResetOnlyQaDeferredSurfaces(xml);
}

export function backupRules(){
  const excludes=DOMAINS.map(domain=>'    <exclude domain="'+domain+'" path="." />').join('\n');
  return {
    legacy:'<?xml version="1.0" encoding="utf-8"?>\n<full-backup-content>\n'+excludes+'\n</full-backup-content>\n',
    extraction:'<?xml version="1.0" encoding="utf-8"?>\n<data-extraction-rules>\n  <cloud-backup>\n'+excludes+'\n  </cloud-backup>\n  <device-transfer>\n'+excludes+'\n  </device-transfer>\n</data-extraction-rules>\n'
  };
}

export function verifyDevelopmentBundle(text){
  const header=typeof text==='string'?text.slice(0,4096):'';
  if(typeof text!=='string'||text.length<100||!/\b__DEV__\s*=\s*true\b/.test(header)||/\b__DEV__\s*=\s*false\b/.test(header))throw Error('Missing or unexpected embedded development bundle prelude.');
}

const sha256 = path => createHash('sha256').update(readFileSync(path)).digest('hex');
const json = path => JSON.parse(readFileSync(path,'utf8'));
const digestPattern = /^[a-f0-9]{64}$/;

function regular(path, root) {
  if(!lstatSync(path).isFile()||!realpathSync(path).startsWith(root+sep))throw Error('Expected regular file in scratch workspace.');
  return path;
}
function run(cwd, command, args, capture=false) {
  return execFileSync(command,args,{cwd,encoding:'utf8',timeout:15*60*1000,maxBuffer:32*1024*1024,
    stdio:['ignore',capture?'pipe':'inherit','inherit']});
}
function verifySource(root, head, manifestDigest, lockDigest) {
  if(run(root,'git',['rev-parse','HEAD'],true).trim()!==head||
    sha256(join(root,'package.json'))!==manifestDigest||sha256(join(root,'package-lock.json'))!==lockDigest)throw Error('Source or dependency input changed.');
}
function verifyChangedPaths(root) {
  const actual=run(root,'git',['diff','--name-only','-z','HEAD'],true).split('\0').filter(Boolean).sort();
  if(JSON.stringify(actual)!==JSON.stringify(['app.config.js','app.json']))throw Error('Unexpected tracked scratch modification: '+actual.join(', '));
}

// Native modules already present in the lock remain autolinked. Added
// config plugins or dev-client native host overrides require review.
function requireReviewedConfig(app, project, original, trusted) {
  requireProductionProject(project);
  if(original!==trusted||!app||typeof app!=='object'||Array.isArray(app)||app.name!=='Tanik'||
    Object.hasOwn(app,'slug')||!Array.isArray(app.plugins)||app.plugins.length!==2||
    app.plugins[0]!=='expo-router'||!Array.isArray(app.plugins[1])||app.plugins[1][0]!=='expo-splash-screen'||
    Object.keys(app).some(key=>!['name','slug','version','platforms','userInterfaceStyle','plugins','icon','splash','description','orientation'].includes(key)))throw Error('Source Expo config drift requires QA review.');
}

export function verifyResolvedConfig(root, req, expected) {
  // Expo SDK 58 @expo/config deliberately deletes plugins when skipPlugins
  // is true. Validate the actual on-disk projection before plugin execution,
  // and compare the resolved list only when plugins have been evaluated.
  const projected=json(regular(join(root,'app.json'),root)).expo;
  validateMobileQaConfig(projected);
  if(!Array.isArray(expected?.plugins)||!isDeepStrictEqual(projected.plugins,expected.plugins))throw Error('Projected QA plugin list changed.');
  const {getConfig}=req('@expo/config');
  const {exp}=getConfig(root,{skipPlugins:true,isPublicConfig:true});
  if(exp.sdkVersion!=='58.0.0')throw Error('Unexpected resolved Expo SDK.');
  if(Object.hasOwn(exp,'plugins'))throw Error('Unexpected plugin list in skipped-plugin resolution.');
  delete exp.sdkVersion;
  validateMobileQaConfig(exp);
  const {exp:withPlugins}=getConfig(root,{isPublicConfig:true});
  const copy=JSON.parse(JSON.stringify(withPlugins));
  if(copy.sdkVersion!=='58.0.0')throw Error('Unexpected post-plugin SDK.');
  if(!isDeepStrictEqual(copy.plugins,expected.plugins))throw Error('Resolved QA plugin list changed.');
  delete copy.sdkVersion;
  if(!isDeepStrictEqual(copy.extra?.router,{asyncRoutes:{web:true}}))throw Error('Unreviewed Expo Router metadata.');
  delete copy.extra.router;
  validateMobileQaConfig(copy);
  console.log('QA Expo config and reviewed plugin projection verified.');
}

export async function prepareNative({workspace,sourceSha,manifestDigest,lockDigest,runnerTemp,orchestration,acceptance}) {
  const selectedAcceptance=acceptanceContext(acceptance,process.env.TANIK_QA_ACCEPTANCE_SCOPE);
  if(!/^[a-f0-9]{40}$/.test(sourceSha)||!digestPattern.test(manifestDigest)||!digestPattern.test(lockDigest))throw Error('Exact source and dependency digests required.');
  const root=realpathSync(workspace),temp=realpathSync(runnerTemp),trusted=realpathSync(orchestration);
  if(root!==workspace||!root.startsWith(temp+sep+'tanik-mobile-qa-')||root.slice(temp.length+1).includes(sep)||
    root===trusted||root.startsWith(trusted+sep)||trusted.startsWith(root+sep)||existsSync(join(root,'android'))||existsSync(join(root,'ios')))throw Error('Fresh isolated QA workspace required.');
  if(process.env.GH_TOKEN||process.env.GITHUB_TOKEN||process.env.EXPO_TOKEN||process.env.ACTIONS_RUNTIME_TOKEN||process.env.GITHUB_OUTPUT)throw Error('Credentials or Actions output paths are not permitted in native preparation.');
  verifySource(root,sourceSha,manifestDigest,lockDigest);
  if(run(root,'git',['status','--porcelain=v1','--untracked-files=all'],true)!=='')throw Error('Scratch source must be clean before projection.');
  for(const name of ['app.config.ts','app.config.mts','app.config.cts','app.config.mjs','app.config.cjs','app.config.json'])if(existsSync(join(root,name)))throw Error('Unsupported alternate Expo config.');
  const appPath=regular(join(root,'app.json'),root),configPath=regular(join(root,'app.config.js'),root);
  const project={...json(regular(join(root,'config/expo-project.json'),root)),...resolveExpoProject()},app=json(appPath).expo;
  requireReviewedConfig(app,project,readFileSync(configPath,'utf8'),readFileSync(join(trusted,'app.config.js'),'utf8'));
  const lock=json(join(root,'package-lock.json'));
  if(Object.keys(lock.packages).some(path=>/(?:^|\/)node_modules\/expo-(?:dev-client|dev-launcher)$/.test(path)))throw Error('Dev-client host override is outside QA scope.');
  const baseline=verifyInstalledNativeBaseline(lock,path=>readFileSync(regular(join(root,path),root)));
  const req=createRequire(join(root,'package.json'));
  // Evaluate reviewed config only in this credential-free process.
  if(readFileSync(regular(join(root,'config/expo-project.cjs'),root),'utf8')!==readFileSync(join(trusted,'config/expo-project.cjs'),'utf8'))throw Error('Source identity resolver drift requires QA review.');
  const original=req(configPath)({config:app});
  const qa=createMobileQaConfig(original,project);
  writeFileSync(appPath,JSON.stringify({expo:qa},null,2)+'\n');
  unlinkSync(configPath);
  verifyResolvedConfig(root,req,qa);
  const template=regular(join(root,'node_modules/expo/template.tgz'),root);
  const cli=regular(realpathSync(join(root,'node_modules/.bin/expo')),root);
  verifyNativeTemplate(baseline,readFileSync(template));
  const templateSha=sha256(template);
  run(root,process.execPath,[cli,'install','--check']);
  // Explicit bundled template from the integrity-checked locked Expo package;
  // never fall back to a floating SDK tag. No package installation here.
  run(root,process.execPath,[cli,'prebuild','--platform','android','--no-install','--template',template]);
  verifySource(root,sourceSha,manifestDigest,lockDigest);
  verifyChangedPaths(root);
  verifyResolvedConfig(root,req,qa);
  if(existsSync(join(root,'ios')))throw Error('Unexpected iOS project.');
  const android=join(root,'android'),main=join(android,'app/src/main');
  const wrapper=regular(join(android,'gradle/wrapper/gradle-wrapper.properties'),root);
  const jar=regular(join(android,'gradle/wrapper/gradle-wrapper.jar'),root);
  const templateJarSha=sha256(jar);
  const wrapperPlan=planGradleWrapperRepair(readFileSync(wrapper,'utf8'),templateJarSha);
  console.log('Generated Gradle wrapper JAR SHA-256: '+templateJarSha);
  if(wrapperPlan.replace){
    const verified=await downloadPinnedGradleWrapper();
    writeFileSync(jar,verified);
  }
  const jarSha=sha256(jar);
  writeFileSync(wrapper,pinGradleWrapper(wrapperPlan.properties,jarSha));
  console.log('Pinned Gradle 9.4.1 wrapper and distribution checksum verified: '+jarSha);
  const gradle=regular(join(android,'app/build.gradle'),root);
  writeFileSync(gradle,patchAppGradle(readFileSync(gradle,'utf8')));
  // QA2c supplies a fresh run-local key; never use the bundled template key.
  const templateKey=join(android,'app/debug.keystore');
  if(existsSync(templateKey))unlinkSync(regular(templateKey,root));
  const host=regular(join(root,QA_NATIVE_HOST_PATH),root);
  const factory=regular(join(root,'node_modules/expo/android/src/main/java/expo/modules/ExpoReactHostFactory.kt'),root);
  writeFileSync(host,patchMainApplication(readFileSync(host,'utf8'),readFileSync(factory,'utf8')));
  // Exact reviewed dependency source only; never modify the checked-out app,
  // lockfile, Expo Go or EAS input. The compiler and final verifier remeasure it.
  const localNetworkPolicy=regular(join(root,QA_LOCAL_NETWORK_PATH),root);
  if(realpathSync(localNetworkPolicy)!==localNetworkPolicy)throw Error('Expected exact Expo policy file.');
  writeFileSync(localNetworkPolicy,patchQaLocalNetworkRequest(readFileSync(localNetworkPolicy,'utf8')));
  verifyQaLocalNetworkRequest(readFileSync(localNetworkPolicy,'utf8'));
  const {AndroidConfig}=req('@expo/config-plugins');
  const manifestPath=regular(join(main,'AndroidManifest.xml'),root);
  const xml=await AndroidConfig.Manifest.readAndroidManifestAsync(manifestPath);
  const application=verifyNativeManifest(xml);
  blockQaLocalNetwork(xml);
  application.$['android:fullBackupContent']='@xml/tanik_qa_backup_rules';
  application.$['android:dataExtractionRules']='@xml/tanik_qa_data_extraction_rules';
  const resXml=join(main,'res/xml');
  mkdirSync(resXml,{recursive:true});
  const rules=backupRules();
  writeFileSync(join(resXml,'tanik_qa_backup_rules.xml'),rules.legacy,{flag:'wx'});
  writeFileSync(join(resXml,'tanik_qa_data_extraction_rules.xml'),rules.extraction,{flag:'wx'});
  if (selectedAcceptance.scope === 'pr47-reset-only') {
    blockResetOnlyQaDeferredSurfaces(xml, process.env.TANIK_QA_ACCEPTANCE_SCOPE);
  }
  const debugPath=regular(join(android,'app/src/debug/AndroidManifest.xml'),root);
  const overlay=qaDebugManifest(readFileSync(debugPath,'utf8'),selectedAcceptance);
  writeFileSync(debugPath,overlay);
  verifyQaDebugManifest(readFileSync(debugPath,'utf8'),selectedAcceptance);
  await AndroidConfig.Manifest.writeAndroidManifestAsync(manifestPath,xml);
  const readback=await AndroidConfig.Manifest.readAndroidManifestAsync(manifestPath);
  verifyNativeManifest(readback,true);
  verifyAcceptanceProjection(readback,selectedAcceptance);
  const strings=readFileSync(regular(join(main,'res/values/strings.xml'),root),'utf8');
  if(!/<string\s+name="app_name"[^>]*>Tanik<\/string>/.test(strings))throw Error('Generated QA application label mismatch.');
  // Preserve the real Expo Router entry and existing __DEV__ gates.
  const entry=run(root,process.execPath,['-e',"require('expo/scripts/resolveAppEntry')",root,'android','absolute'],true).trim();
  regular(entry,root);
  const bundle=join(main,'assets/index.android.bundle');
  mkdirSync(join(main,'assets'),{recursive:true});
  run(root,process.execPath,[cli,'export:embed','--platform','android','--entry-file',entry,'--dev','true','--minify','false','--max-workers','2','--skip-server','--bundle-output',bundle,'--assets-dest',join(main,'res')]);
  verifyDevelopmentBundle(readFileSync(regular(bundle,root),'utf8'));
  verifySource(root,sourceSha,manifestDigest,lockDigest);
  verifyChangedPaths(root);
  const evidence={sourceSha,applicationId:QA_IDENTITY.androidPackage,label:QA_IDENTITY.name,mode:'embedded-development-synthetic-only',
    templateSha256:templateSha,gradleWrapperJarSha256:jarSha,gradleDistributionSha256:GRADLE.distributionSha256,
    bundleSha256:sha256(bundle),bundleBytes:lstatSync(bundle).size,manifestSha256:sha256(manifestPath),hostSha256:sha256(host),
    appConfigSha256:sha256(appPath),appGradleSha256:sha256(gradle),wrapperPropertiesSha256:sha256(wrapper),
    debugManifestSha256:sha256(debugPath),localNetworkPolicySha256:sha256(localNetworkPolicy),
    legacyBackupSha256:sha256(join(resXml,'tanik_qa_backup_rules.xml')),extractionBackupSha256:sha256(join(resXml,'tanik_qa_data_extraction_rules.xml')),
    apkBuilt:false,deviceAccepted:false};
  evidence.acceptance=bindAcceptance(selectedAcceptance,sourceSha,evidence);
  writeFileSync(join(android,'tanik-qa-native-evidence.json'),JSON.stringify(evidence,null,2)+'\n',{flag:'wx'});
  console.log('QA Metro local-network permission removal and startup request suppression prepared.');
  console.log('QA scratch Android project and development JS prepared; no APK compiled or signed.');
  return evidence;
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [workspace,sourceSha,manifestDigest,lockDigest,runnerTemp,orchestration]=process.argv.slice(2);
  prepareNative({workspace,sourceSha,manifestDigest,lockDigest,runnerTemp,orchestration}).catch(error=>{
    console.error('QA native preparation stopped: '+error.message);
    process.exitCode=1;
  });
}
