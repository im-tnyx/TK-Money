import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { selectMobileQaSource } from '../../scripts/native/select-mobile-qa-source.mjs';

const BASE = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const HEAD = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb';

function context(overrides={}) {
  return {GITHUB_REPOSITORY:'im-tnyx/TK-Money',GITHUB_REPOSITORY_ID:'1475367706',
    GITHUB_REPOSITORY_OWNER_ID:'271889561',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:'workflow_dispatch',
    GITHUB_ACTOR:'im-tnyx',GITHUB_ACTOR_ID:'271889561',GITHUB_TRIGGERING_ACTOR:'im-tnyx',
    GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:BASE,QA_PLATFORM:'android',QA_MODE:'build',QA_SIGNING:'ephemeral',QA_SOURCE:'main',
    QA_PR_NUMBER:'',QA_EXPECTED_SHA:'',...overrides};
}

function prFixture(head=HEAD) {
  const repo={id:1475367706,full_name:'im-tnyx/TK-Money',owner:{id:271889561}};
  return {number:31,state:'open',draft:true,user:{id:271889561,login:'im-tnyx'},
    head:{sha:head,ref:'feat/finance-domain-foundation',repo:JSON.parse(JSON.stringify(repo))},
    base:{sha:BASE,ref:'main',repo:JSON.parse(JSON.stringify(repo))}};
}

function mockApi(options={}) {
  let mainReads=0,prReads=0;
  const head=options.head ?? HEAD;
  const calls=[];
  const api=(path)=>{
    calls.push(path);
    if(path==='git/ref/heads/main'){
      mainReads++;
      return {ref:'refs/heads/main',object:{type:'commit',sha:options.mainMovedAt===mainReads?HEAD:BASE}};
    }
    if(path==='pulls/31'){
      prReads++;
      const pr=prFixture(head);
      options.editPr?.(pr,prReads);
      return pr;
    }
    if(path===`compare/${BASE}...${head}?per_page=1`){
      const comparison={base_commit:{sha:BASE},merge_base_commit:{sha:BASE},status:'ahead',behind_by:0,ahead_by:4};
      options.editComparison?.(comparison);
      return comparison;
    }
    throw Error('Unexpected request: '+path);
  };
  return {api,calls};
}

test("main uses exact dispatch SHA and does not resolve arbitrary refs", function(){
  const {api,calls}=mockApi();
  assert.deepEqual(selectMobileQaSource(context(),api),{source:'main',platform:'android',mode:'build',signing:'ephemeral',head:BASE,base:BASE,prNumber:''});
  assert.deepEqual(calls,['git/ref/heads/main']);
});

test("main rejects stale dispatch and conflicting input", function(){
  assert.throws(()=>selectMobileQaSource(context(),mockApi({mainMovedAt:1}).api),/Main moved/);
  for(const input of [{QA_PR_NUMBER:'31'},{QA_EXPECTED_SHA:HEAD},{QA_EXPECTED_SHA:'main'}])
    assert.throws(()=>selectMobileQaSource(context(input),mockApi().api));
});

test("reject non-owner, non-main, wrong repository, rerun and non-manual execution before API calls", function(){
  for(const edit of [{GITHUB_REPOSITORY:'other/TK-Money'},{GITHUB_REPOSITORY_ID:'1'},
    {GITHUB_REPOSITORY_OWNER_ID:'1'},{GITHUB_REF:'refs/heads/feature'},{GITHUB_EVENT_NAME:'pull_request'},
    {GITHUB_ACTOR:'other'},{GITHUB_ACTOR_ID:'1'},{GITHUB_TRIGGERING_ACTOR:'other'},
    {GITHUB_RUN_ATTEMPT:'2'},{GITHUB_SHA:'refs/heads/main'}]){
    const {api,calls}=mockApi();
    assert.throws(()=>selectMobileQaSource(context(edit),api));
    assert.equal(calls.length,0);
  }
});

test("reject invalid platform, selector, PR number, and short or injected SHA before API calls", function(){
  for(const input of [{QA_PLATFORM:'windows'},{QA_PLATFORM:'android\nmode=release'},{QA_MODE:undefined},{QA_MODE:'debug'},{QA_MODE:'build\nmode=release'},{QA_SOURCE:'branch'},{QA_SOURCE:'pr',QA_PR_NUMBER:'0',QA_EXPECTED_SHA:HEAD},
    {QA_SOURCE:'pr',QA_PR_NUMBER:'31;echo x',QA_EXPECTED_SHA:HEAD},
    {QA_SOURCE:'pr',QA_PR_NUMBER:'9007199254740993',QA_EXPECTED_SHA:HEAD},
    {QA_SOURCE:'pr',QA_PR_NUMBER:'31',QA_EXPECTED_SHA:'b'.repeat(7)},
    {QA_SOURCE:'pr',QA_PR_NUMBER:'31',QA_EXPECTED_SHA:HEAD+'\nhead=bad'},
    {QA_SOURCE:'pr',QA_PR_NUMBER:'31',QA_EXPECTED_SHA:BASE}]){
    const {api,calls}=mockApi();
    assert.throws(()=>selectMobileQaSource(context(input),api));
    assert.equal(calls.length,0);
  }
});

test('planned platforms and release fail closed without metadata or fallback', () => {
  for(const [edit,expected] of [
    [{QA_PLATFORM:'ios'},/Selected platform is not implemented/],
    [{QA_PLATFORM:'all'},/Selected platform is not implemented/],
    [{QA_MODE:'release'},/Release pipeline is not implemented/],
    [{QA_MODE:'release',QA_SOURCE:'pr',QA_PR_NUMBER:'31',QA_EXPECTED_SHA:HEAD},/Release requires reviewed main/],
    [{QA_PLATFORM:'all',QA_MODE:'release'},/Release pipeline is not implemented/],
    [{QA_PLATFORM:'ios',QA_SOURCE:'pr',QA_PR_NUMBER:'31',QA_EXPECTED_SHA:HEAD},/Selected platform is not implemented/]
  ]){
    const {api,calls}=mockApi();
    assert.throws(()=>selectMobileQaSource(context(edit),api),expected);
    assert.equal(calls.length,0);
  }
});

test("admit explicitly selected same-repo owner draft or ready PR; recheck PR and main", function(){
  for(const ready of [false,true]){
    const {api,calls}=mockApi({editPr:p=>{p.draft=!ready;}});
    assert.deepEqual(selectMobileQaSource(context({QA_SOURCE:'pr',QA_PR_NUMBER:'31',QA_EXPECTED_SHA:HEAD}),api),
      {source:'pr',platform:'android',mode:'build',signing:'ephemeral',head:HEAD,base:BASE,prNumber:'31'});
    assert.deepEqual(calls,['git/ref/heads/main','pulls/31',`compare/${BASE}...${HEAD}?per_page=1`,'pulls/31','git/ref/heads/main']);
  }
});

test('blank or omitted SHA selects the latest eligible PR HEAD on each fresh dispatch', () => {
  const newer='c'.repeat(40);
  for(const head of [HEAD,newer]) {
    for(const expected of ['',undefined]) {
      const {api,calls}=mockApi({head});
      assert.deepEqual(selectMobileQaSource(context({QA_SOURCE:'pr',QA_PR_NUMBER:'31',QA_EXPECTED_SHA:expected}),api),
        {source:'pr',platform:'android',mode:'build',signing:'ephemeral',head,base:BASE,prNumber:'31'});
      assert.deepEqual(calls,['git/ref/heads/main','pulls/31',`compare/${BASE}...${head}?per_page=1`,'pulls/31','git/ref/heads/main']);
    }
  }
});

test('explicit expected SHA rejects a newer or different PR HEAD before comparison', () => {
  const {api,calls}=mockApi({head:'c'.repeat(40)});
  assert.throws(()=>selectMobileQaSource(context({QA_SOURCE:'pr',QA_PR_NUMBER:'31',QA_EXPECTED_SHA:HEAD}),api),/HEAD differs from expected SHA/);
  assert.deepEqual(calls,['git/ref/heads/main','pulls/31']);
});

test('revalidation with admitted HEAD rejects a push after automatic selection', () => {
  const env=context({QA_SOURCE:'pr',QA_PR_NUMBER:'31'});
  const selected=selectMobileQaSource(env,mockApi().api);
  assert.throws(()=>selectMobileQaSource({...env,QA_EXPECTED_SHA:selected.head},mockApi({head:'c'.repeat(40)}).api),/HEAD differs from expected SHA/);
});

test('automatic HEAD selection rejects movement during admission and malformed remote SHA', () => {
  const env=context({QA_SOURCE:'pr',QA_PR_NUMBER:'31'});
  for(const editPr of [(p,n)=>{if(n===2)p.head.sha='c'.repeat(40);},(p,n)=>{if(n===2)p.draft=false;},
    p=>{p.head.sha='bad';},p=>{p.head.sha=BASE;},p=>{delete p.head.sha;},p=>{p.state='closed';},
    p=>{p.head.repo.id=1;},p=>{p.user.id=1;},p=>{p.base.ref='other';}]) {
    assert.throws(()=>selectMobileQaSource(env,mockApi({editPr}).api));
  }
  assert.throws(()=>selectMobileQaSource(env,mockApi({editComparison:c=>{c.behind_by=1;}}).api),/include current main/);
  assert.throws(()=>selectMobileQaSource(env,mockApi({mainMovedAt:2}).api),/Main moved/);
  const {api,calls}=mockApi();
  assert.throws(()=>selectMobileQaSource({...env,QA_PR_NUMBER:''},api),/Invalid PR number/);
  assert.equal(calls.length,0);
});

test("reject closed, foreign, deleted, non-owner, wrong target and stale head PR", function(){
  for(const editPr of [p=>{p.state='closed';},p=>{p.user.id=1;},p=>{p.user.login='other';},
    p=>{p.head.repo.id=1;},p=>{p.head.repo=null;},p=>{p.head.repo.owner.id=1;},
    p=>{p.base.repo.full_name='other/TK-Money';},p=>{p.base.ref='other';},
    p=>{p.base.sha=HEAD;},p=>{p.head.sha=BASE;},p=>{p.number=32;},p=>{delete p.draft;}])
    assert.throws(()=>selectMobileQaSource(context({QA_SOURCE:'pr',QA_PR_NUMBER:'31',QA_EXPECTED_SHA:HEAD}),mockApi({editPr}).api));
});

test("reject behind/diverged or mismatched comparison and empty PR", function(){
  for(const editComparison of [c=>{c.behind_by=1;},c=>{c.status='diverged';},
    c=>{c.merge_base_commit.sha=HEAD;},c=>{c.base_commit.sha=HEAD;},c=>{c.ahead_by=0;}])
    assert.throws(()=>selectMobileQaSource(context({QA_SOURCE:'pr',QA_PR_NUMBER:'31',QA_EXPECTED_SHA:HEAD}),mockApi({editComparison}).api),/include current main/);
});

test("reject PR movement, draft-state change, closure or main movement after comparison", function(){
  for(const editPr of [(p,n)=>{if(n===2)p.head.sha=BASE;},(p,n)=>{if(n===2)p.draft=false;},
    (p,n)=>{if(n===2)p.state='closed';}])
    assert.throws(()=>selectMobileQaSource(context({QA_SOURCE:'pr',QA_PR_NUMBER:'31',QA_EXPECTED_SHA:HEAD}),mockApi({editPr}).api));
  assert.throws(()=>selectMobileQaSource(context({QA_SOURCE:'pr',QA_PR_NUMBER:'31',QA_EXPECTED_SHA:HEAD}),mockApi({mainMovedAt:2}).api),/Main moved/);
});

test("API errors and malformed data fail closed", function(){
  assert.throws(()=>selectMobileQaSource(context(),()=>{throw Error('metadata unavailable');}));
  assert.throws(()=>selectMobileQaSource(context(),()=>null));
  assert.throws(()=>selectMobileQaSource(context({QA_SOURCE:'pr',QA_PR_NUMBER:'31',QA_EXPECTED_SHA:HEAD}),path=>path==='git/ref/heads/main'?mockApi().api(path):null));
});


test('explicit signing route admits only persistent main and rejects invalid requests before API', () => {
  const main=mockApi();
  assert.deepEqual(selectMobileQaSource(context({QA_SIGNING:'persistent-test'}),main.api),{source:'main',platform:'android',mode:'build',signing:'persistent-test',head:BASE,base:BASE,prNumber:''});
  assert.deepEqual(main.calls,['git/ref/heads/main']);
  for (const signing of [undefined,'','false','Persistent-test','ephemeral\n','persistent-test\n']) {
    const {api,calls}=mockApi();
    assert.throws(()=>selectMobileQaSource(context({QA_SIGNING:signing}),api),/Invalid signing selector/);
    assert.equal(calls.length,0);
  }
  for (const [edit,message] of [
    [{QA_SIGNING:'persistent-test',QA_SOURCE:'pr',QA_PR_NUMBER:'31',QA_EXPECTED_SHA:HEAD},/requires Android\/build\/main/],
    [{QA_SIGNING:'persistent-test',QA_PLATFORM:'ios'},/requires Android\/build\/main/],
    [{QA_SIGNING:'persistent-test',QA_MODE:'release'},/requires Android\/build\/main/]
  ]) {
    const {api,calls}=mockApi();
    assert.throws(()=>selectMobileQaSource(context(edit),api),message);
    assert.equal(calls.length,0);
  }
});

test('workflow is manual, read-only, main-orchestrated and QA build pipeline', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml', import.meta.url), 'utf8').replace(/\r\n/g,'\n').split('\n  sign:\n')[0];
  assert.match(workflow, /^name: TANIK MOBILE BUILD\n/);
  assert.match(workflow, /on:\n  workflow_dispatch:/);
  assert.match(workflow, /options: \[android, ios, all\]\n        default: android/);
  assert.match(workflow, /options: \[build, release\]\n        default: build/);
  assert.match(workflow, /options: \[main, pr\]\n        default: main/);
  assert.match(workflow, /options: \[ephemeral, persistent-test\]\n        default: ephemeral/);
  assert.equal((workflow.match(/QA_SIGNING: \$\{\{ inputs\.signing \}\}/g)||[]).length,3);
  assert.equal((workflow.match(/ADMITTED_SIGNING: \$\{\{ needs\.admit\.outputs\.signing \}\}/g)||[]).length,4);
  assert.match(workflow,/signing: \$\{\{ steps\.select\.outputs\.signing \}\}/);
  assert.match(workflow,/signing:e\.ADMITTED_SIGNING/);
  assert.match(workflow,/needs\.admit\.outputs\.signing == inputs\.signing/);
  assert.equal((workflow.match(/persistent-test\) test "\$ADMITTED_SOURCE" = main/g)||[]).length,2);
  assert.equal((workflow.match(/QA_MODE: \$\{\{ inputs\.mode \}\}/g)||[]).length,3);
  assert.equal((workflow.match(/ADMITTED_MODE: \$\{\{ needs\.admit\.outputs\.mode \}\}/g)||[]).length,4);
  assert.equal((workflow.match(/"\$ADMITTED_MODE"/g)||[]).length,2);
  assert.match(workflow,/mode: \$\{\{ steps\.select\.outputs\.mode \}\}/);
  assert.match(workflow,/mode:e\.ADMITTED_MODE/);
  assert.doesNotMatch(workflow, /\n  (push|pull_request|pull_request_target|schedule|workflow_call):/);
  assert.match(workflow, /permissions:\n  contents: read\n  pull-requests: read/);
  assert.doesNotMatch(workflow, /secrets\.|: write\b|environment:|gradlew/);
  assert.match(workflow, /ref: \$\{\{ github\.sha \}\}/);
  assert.match(workflow, /persist-credentials: false/);
  assert.match(workflow, /expected_sha:\n        description: Exact 40-character HEAD SHA \(required for Google development, optional for standard QA\)\n        required: false\n        type: string\n        default: ''/);
  const admission=workflow.split('\n  prepare:\n')[0];
  const preparation=workflow.slice(admission.length);
  assert.equal((admission.match(/QA_EXPECTED_SHA: \$\{\{ inputs\.expected_sha \}\}/g)||[]).length,2);
  assert.match(admission,/Admit exact manual build profile/);
  assert.doesNotMatch(preparation,/QA_EXPECTED_SHA: \$\{\{ inputs\.expected_sha \}\}/);
  assert.equal((preparation.match(/QA_EXPECTED_SHA: \$\{\{ needs\.admit\.outputs\.head \}\}/g)||[]).length,2);
  assert.ok(workflow.indexOf('Require fresh owner dispatch') < workflow.indexOf('actions/checkout@'));
  assert.equal((workflow.match(/GH_TOKEN:/g) || []).length, 4);
  assert.match(workflow, /npm ci --ignore-scripts/);
  assert.match(workflow, /needs: admit/);
});
