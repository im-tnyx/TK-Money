import { execFileSync } from 'node:child_process';
import { QA_IDENTITY, isQaProviderAuthority } from './mobile-qa-identity.mjs';

// Shared by pre-assembly packaged XML inspection and independent final APK verification.
const PKG=QA_IDENTITY.androidPackage,SCHEME=QA_IDENTITY.scheme,A='android:';
const BASE_PERMISSIONS=Object.freeze(["android.permission.INTERNET","android.permission.ACCESS_NETWORK_STATE","android.permission.VIBRATE","android.permission.SYSTEM_ALERT_WINDOW","android.permission.READ_EXTERNAL_STORAGE","android.permission.WRITE_EXTERNAL_STORAGE","android.permission.WAKE_LOCK","android.permission.FOREGROUND_SERVICE",PKG+".DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"]);
const NOTIFICATION_PERMISSIONS=Object.freeze(["android.permission.RECEIVE_BOOT_COMPLETED","android.permission.POST_NOTIFICATIONS","com.google.android.c2dm.permission.RECEIVE"]);
const EXPORTS=Object.freeze({"androidx.profileinstaller.ProfileInstallReceiver":"android.permission.DUMP","androidx.work.impl.diagnostics.DiagnosticsReceiver":"android.permission.DUMP","androidx.work.impl.background.systemjob.SystemJobService":"android.permission.BIND_JOB_SERVICE","com.google.firebase.iid.FirebaseInstanceIdReceiver":"com.google.android.c2dm.permission.SEND"});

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
  const declarations=root.children.filter(x=>/^uses-permission(?:-sdk-\d+)?$/.test(x.tag));
  const unexpected=[...new Set(declarations.map(node=>attr(node,'name')).filter(name=>!permitted.has(name)))];
  if(unexpected.length){
    const safe=unexpected.slice(0,16).map(name=>typeof name==='string'&&/^[A-Za-z0-9_.]{1,180}$/.test(name)?name:'[invalid name]');
    throw Error('Unreviewed APK permission: '+safe.join(', ')+(unexpected.length>16?' (additional entries omitted)':''));
  }
  for(const node of declarations){
    const name=attr(node,'name');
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

// apkanalyzer returns decoded XML. Use the runner's Python standard library
// for actual XML parsing, not a regex over security-critical attributes.
// No selected app module is loaded by this verifier.
const XML_PARSER = "import sys,json,xml.etree.ElementTree as ET\nraw=sys.stdin.buffer.read(8*1024*1024+1)\nif len(raw)>8*1024*1024 or b'<!DOCTYPE' in raw.upper() or b'<!ENTITY' in raw.upper():\n    raise ValueError('Unsupported APK XML')\ndef node(el):\n    attrs={}\n    for k,v in el.attrib.items():\n        if k.startswith('{http://schemas.android.com/apk/res/android}'):\n            k='android:'+k.split('}',1)[1]\n        if k in attrs:\n            raise ValueError('Duplicate XML attribute')\n        attrs[k]=v\n    return {'tag':el.tag,'attrs':attrs,'children':[node(x) for x in el]}\nprint(json.dumps(node(ET.fromstring(raw))))";
export function decodeApkXml(text){
  try{return JSON.parse(execFileSync('python3',['-I','-c',XML_PARSER],{input:text,encoding:'utf8',timeout:30000,maxBuffer:16*1024*1024,stdio:['pipe','pipe','pipe']}));}
  catch{throw Error('Unable to parse decoded APK XML.');}
}
