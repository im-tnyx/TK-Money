import { createHash } from 'node:crypto';
import { lstatSync, mkdtempSync, openSync, writeSync, closeSync, realpathSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { signingInputArtifactName } from './stage-mobile-qa-artifact.mjs';
import { validateSigningArtifactMetadata } from './mobile-qa-signing-policy.mjs';

const API='https://api.github.com/repos/im-tnyx/TK-Money/actions/artifacts/';
const JSON_LIMIT=1024*1024;

// Only a short-lived HTTPS location from the authenticated GitHub API
// on its documented Actions storage domains may receive the blob request.
export function requireArtifactRedirect(location){
  let url;
  try{url=new URL(location);}catch{throw Error('Invalid artifact redirect.');}
  if(url.protocol!=='https:'||url.username||url.password||url.port||url.hash||
    !(/^[a-z0-9]+\.blob\.core\.windows\.net$/.test(url.hostname)||
      /^(?:[a-z0-9-]+\.)+actions\.githubusercontent\.com$/.test(url.hostname))){
    throw Error('Unapproved artifact download host.');
  }
  return url.href;
}
function requireCredentialFree(){
  for(const key of ['ANDROID_KEYSTORE_BASE64','ANDROID_KEYSTORE_PASSWORD','ANDROID_KEY_ALIAS','ANDROID_KEY_PASSWORD',
    'IOS_CERTIFICATE_BASE64','IOS_CERTIFICATE_PASSWORD','IOS_PROVISIONING_PROFILE_BASE64',
    'TANIK_QA_KEYSTORE','TANIK_QA_KEY_PASSWORD','TANIK_TEST_STORE_PASSWORD','TANIK_TEST_KEY_PASSWORD']){
    if(process.env[key]!==undefined)throw Error('Signing secrets are not permitted during artifact download.');
  }
}
async function readLimited(response,limit,consume){
  if(!response.body)throw Error('Artifact response has no body.');
  let count=0;
  for await(const chunk of response.body){
    count+=chunk.byteLength;
    if(count>limit)throw Error('Artifact response exceeds size limit.');
    consume(chunk);
  }
  return count;
}
async function cancel(response){
  try{if(response?.body&&!response.body.locked)await response.body.cancel();}catch{}
}
function options(headers,ms){
  return {method:'GET',headers,redirect:'manual',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(ms)};
}
function writeAll(fd,chunk){
  let offset=0;
  while(offset<chunk.byteLength){
    const n=writeSync(fd,chunk,offset,chunk.byteLength-offset);
    if(n<=0)throw Error('Archive write failed.');
    offset+=n;
  }
}

// Caller supplies trusted exact-main admission and upstream upload outputs.
// Never derive ID from a workflow input or latest run. Actions:read only.
export async function downloadSigningInput({context,upload,token,runnerTemp,request=fetch}){
  requireCredentialFree();
  signingInputArtifactName(context);
  if(typeof token!=='string'||token.length<1||token.length>4096||/\s|[\x00-\x1f\x7f]/.test(token)||
    typeof upload?.id!=='string'||!upload.id||/[^0-9]/.test(upload.id)||upload.id[0]==='0'||
    !Number.isSafeInteger(Number(upload.id))||
    realpathSync(runnerTemp)!==runnerTemp||!lstatSync(runnerTemp).isDirectory()){
    throw Error('Invalid signing download context.');
  }
  const endpoint=API+upload.id;
  const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json',
    'X-GitHub-Api-Version':'2026-03-10','Accept-Encoding':'identity'};
  let directory,response,fd,accepted=false;
  try{
    response=await request(endpoint,options(headers,30000));
    if(response.status!==200)throw Error('Artifact metadata request failed.');
    const parts=[];
    await readLimited(response,JSON_LIMIT,chunk=>parts.push(Buffer.from(chunk)));
    const artifact=JSON.parse(Buffer.concat(parts).toString('utf8'));
    const expected=validateSigningArtifactMetadata(context,upload,artifact);
    response=await request(endpoint+'/zip',options(headers,30000));
    if(response.status!==302)throw Error('Artifact redirect required.');
    const location=requireArtifactRedirect(response.headers.get('location'));
    await cancel(response);
    // No GitHub Authorization, cookies, second redirects or presigned URL logs.
    response=await request(location,options({'Accept-Encoding':'identity'},600000));
    const encoding=response.headers.get('content-encoding'),length=response.headers.get('content-length');
    if(response.status!==200||(encoding!==null&&encoding.toLowerCase()!=='identity')||
      (length!==null&&length!==String(expected.archiveBytes)))throw Error('Unexpected archive response.');
    directory=mkdtempSync(join(runnerTemp,'tanik-signing-download.'));
    if((lstatSync(directory).mode&0o077)!==0)throw Error('Private download directory required.');
    const archive=join(directory,'input.zip');
    fd=openSync(archive,'wx',0o600);
    const hash=createHash('sha256');
    const count=await readLimited(response,expected.archiveBytes,chunk=>{hash.update(chunk);writeAll(fd,chunk);});
    closeSync(fd);fd=undefined;
    if(count!==expected.archiveBytes||hash.digest('hex')!==expected.archiveSha256)throw Error('Archive digest mismatch.');
    accepted=true;
    return {directory,archive,artifact:{id:artifact.id,name:artifact.name,
      size_in_bytes:artifact.size_in_bytes,digest:artifact.digest,expired:artifact.expired,
      workflow_run:{id:artifact.workflow_run.id,repository_id:artifact.workflow_run.repository_id,
        head_repository_id:artifact.workflow_run.head_repository_id,head_branch:artifact.workflow_run.head_branch,
        head_sha:artifact.workflow_run.head_sha}}};
  }catch{
    throw Error('Authenticated signing artifact download rejected.');
  }finally{
    if(fd!==undefined)closeSync(fd);
    await cancel(response);
    if(directory&&!accepted)rmSync(directory,{recursive:true,force:true});
  }
}
