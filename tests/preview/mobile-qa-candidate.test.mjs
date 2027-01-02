import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { selectMobileQaCandidateSource, selectMobileQaSource } from '../../scripts/native/select-mobile-qa-source.mjs';
import { requireSelection } from '../../scripts/native/prepare-mobile-qa-workspace.mjs';

const BASE='a'.repeat(40),HEAD='b'.repeat(40),MERGE='c'.repeat(40),TREE='d'.repeat(40);
const REPO='im-tnyx/TK-Money',BRANCH='qa/android-native-build-repair';
const repo={id:1475367706,full_name:REPO,owner:{id:271889561}};
function context(overrides={}) {
  return {GITHUB_REPOSITORY:REPO,GITHUB_REPOSITORY_ID:'1475367706',GITHUB_REPOSITORY_OWNER_ID:'271889561',
    GITHUB_EVENT_NAME:'pull_request',GITHUB_ACTOR:'im-tnyx',GITHUB_ACTOR_ID:'271889561',GITHUB_TRIGGERING_ACTOR:'im-tnyx',
    GITHUB_RUN_ATTEMPT:'1',GITHUB_REF:'refs/pull/35/merge',GITHUB_BASE_REF:'main',GITHUB_HEAD_REF:BRANCH,
    GITHUB_WORKFLOW_REF:REPO+'/.github/workflows/mobile-qa-candidate.yml@refs/pull/35/merge',GITHUB_WORKFLOW_SHA:MERGE,
    GITHUB_SHA:MERGE,QA_CANDIDATE_PR_NUMBER:'35',QA_CANDIDATE_HEAD:HEAD,QA_CANDIDATE_BASE:BASE,QA_CANDIDATE_REF:BRANCH,...overrides};
}
function apiFixture(options={}) {
  let mainReads=0,prReads=0;
  return path=>{
    if(path==='git/ref/heads/main') {
      mainReads++;
      return {ref:'refs/heads/main',object:{type:'commit',sha:options.mainMovedAt===mainReads?'e'.repeat(40):BASE}};
    }
    if(path==='pulls/35') {
      const p={number:35,state:'open',draft:true,user:{id:271889561,login:'im-tnyx'},head:{sha:HEAD,ref:BRANCH,repo:structuredClone(repo)},base:{sha:BASE,ref:'main',repo:structuredClone(repo)}};
      options.editPr?.(p,++prReads);return p;
    }
    if(path==='compare/'+BASE+'...'+HEAD+'?per_page=1'){
      const c={base_commit:{sha:BASE},merge_base_commit:{sha:BASE},status:'ahead',behind_by:0,ahead_by:1};
      options.editComparison?.(c);return c;
    }
    if(path==='git/commits/'+MERGE) {
      const c={sha:MERGE,tree:{sha:TREE},parents:[{sha:BASE},{sha:HEAD}]};
      options.editMerge?.(c);return c;
    }
    if(path==='git/commits/'+HEAD)return {sha:HEAD,tree:{sha:TREE}};
    throw Error('Unexpected API route: '+path);
  };
}
test('candidate selects exact event HEAD, base and matching merge tree, with ephemeral-only output',()=>{
  const selected=selectMobileQaCandidateSource(context({QA_SIGNING:'persistent-test'}),apiFixture());
  assert.deepEqual(selected,{source:'candidate',platform:'android',mode:'build',signing:'ephemeral',head:HEAD,base:BASE,prNumber:'35'});
  assert.deepEqual(requireSelection(selectMobileQaCandidateSource(context(),apiFixture()),selected),selected);
  assert.throws(()=>selectMobileQaSource(context(),apiFixture()));
});
test('candidate rejects foreign actor, ref, workflow, stale run attempt and malformed event before API calls',()=>{
  for(const change of [{GITHUB_REPOSITORY_ID:'1'},{GITHUB_ACTOR:'other'},{GITHUB_ACTOR_ID:'1'},{GITHUB_TRIGGERING_ACTOR:'other'},
    {GITHUB_EVENT_NAME:'pull_request_target'},{GITHUB_EVENT_NAME:'workflow_dispatch'},{GITHUB_RUN_ATTEMPT:'2'},
    {GITHUB_REF:'refs/heads/main'},{GITHUB_WORKFLOW_REF:'other'},{GITHUB_WORKFLOW_SHA:BASE},
    {GITHUB_HEAD_REF:'feat/finance-domain-foundation',QA_CANDIDATE_REF:'feat/finance-domain-foundation'},
    {QA_CANDIDATE_PR_NUMBER:'../35'},{QA_CANDIDATE_HEAD:'bad'},{QA_CANDIDATE_HEAD:BASE}]){
    let called=false;
    assert.throws(()=>selectMobileQaCandidateSource(context(change),()=>{called=true;throw Error('unexpected API');}));
    assert.equal(called,false);
  }
});
test('candidate rejects forks, non-owner, closed PR, moved HEAD/base, changed draft and divergent merge tree',()=>{
  for(const options of [
    {editPr:p=>{p.head.repo.id=1;}},{editPr:p=>{p.user.id=1;}},{editPr:p=>{p.state='closed';}},
    {editPr:p=>{p.head.ref='qa/android-other';}},{editPr:(p,n)=>{if(n===2)p.head.sha='e'.repeat(40);}},
    {editPr:(p,n)=>{if(n===2)p.draft=false;}},{mainMovedAt:2},
    {editComparison:c=>{c.behind_by=1;}},{editMerge:c=>{c.tree.sha='e'.repeat(40);}},
    {editMerge:c=>{c.parents.reverse();}},{editMerge:c=>{c.parents.pop();}}]){
    assert.throws(()=>selectMobileQaCandidateSource(context(),apiFixture(options)));
  }
});
test('candidate workflow uses actual shared native steps without a protected signing job',()=>{
  const manual=readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml',import.meta.url),'utf8').replace(/\r\n/g,'\n');
  const candidate=readFileSync(new URL('../../.github/workflows/mobile-qa-candidate.yml',import.meta.url),'utf8').replace(/\r\n/g,'\n');
  assert.match(candidate,/\n  pull_request:\n    types: \[opened, synchronize, reopened\]/);
  assert.match(candidate,/startsWith\(github.head_ref, 'qa\/android-'\)/);
  assert.match(candidate,/github.event.pull_request.head.repo.id == 1475367706/);
  assert.match(candidate,/ref: \$\{\{ github.event.pull_request.head.sha \}\}/);
  assert.match(candidate,/persist-credentials: false/);
  assert.match(candidate,/permissions:\n  contents: read\n  pull-requests: read/);
  assert.doesNotMatch(candidate,/pull_request_target|secrets\.|environment:|: write\b|MOBILE_SIGNING_ENABLED|protected-signing|continue-on-error|always\(\)|self-hosted/);
  assert.match(candidate,/prepare-mobile-qa-workspace\.mjs --candidate/);
  assert.match(candidate,/selectMobileQaCandidateSource\(e,githubApi\)/);
  assert.match(candidate,/role=candidate-validation/);
  assert.match(candidate,/prefix=Tanik-Android-Candidate/);
  assert.match(candidate,/test "\$ADMITTED_SIGNING" = ephemeral/);
  assert.match(candidate,/"\$ADMITTED_BASE" "\$SOURCE_SHA"/);
  assert.equal((candidate.match(/GH_TOKEN:/g)||[]).length,3);
  const step=(workflow,name)=>{
    const start=workflow.indexOf('      - name: '+name+'\n');
    assert.ok(start>=0,name);
    const end=workflow.indexOf('\n      - name: ',start+1);
    assert.ok(end>=0,name);
    return workflow.slice(start,end);
  };
  for(const name of ['Prepare Android SDK tools without emulator','Install exact locked dependencies without lifecycle scripts',
    'Generate isolated Android QA project and embed JS without credentials','Compile and inspect dual-ABI debug APK with a fresh QA-only key',
    'Upload verified QA artifact']){
    assert.equal(step(candidate,name),step(manual,name),name);
  }
  for(const name of ['Verify final APK and write provenance','Stage verified QA artifact']){
    const normalize=s=>s.replaceAll('needs.admit.outputs.','steps.select.outputs.')
      .replaceAll('"$ADMITTED_BASE" "$GITHUB_SHA"','"$ADMITTED_BASE" "$SOURCE_SHA"')
      .replace('          case "$ADMITTED_SIGNING" in\n            ephemeral) ;;\n            persistent-test) test "$ADMITTED_SOURCE" = main ;;\n            *) exit 1 ;;\n          esac','          test "$ADMITTED_SIGNING" = ephemeral\n          test "$ADMITTED_SOURCE" = candidate')
      .replace('          role=ephemeral\n          prefix=Tanik-Android-Build\n          retention=7\n          if [ "$ADMITTED_SIGNING" = persistent-test ]; then\n            role=signing-input\n            prefix=Tanik-Android-Signing-Input\n            retention=1\n          fi','          role=candidate-validation\n          prefix=Tanik-Android-Candidate\n          retention=7');
    assert.equal(step(candidate,name),normalize(step(manual,name)),name);
  }
});

test('candidate checkpoint is fast by default and full only for an exact commit trailer',{skip:process.platform==='win32'},t=>{
  const candidate=readFileSync(new URL('../../.github/workflows/mobile-qa-candidate.yml',import.meta.url),'utf8');
  const checkpoint=candidate.slice(candidate.indexOf('  checkpoint:\n'),candidate.indexOf('\n  validate:\n'));
  const full=candidate.slice(candidate.indexOf('\n  validate:\n'));
  assert.match(checkpoint,/name: Select Android candidate checkpoint \(no APK\)/);
  assert.match(full,/needs: checkpoint/);
  assert.match(full,/needs\.checkpoint\.outputs\.full == 'true'/);
  assert.doesNotMatch(checkpoint,/prepare-mobile-qa-toolchain|compile-mobile-qa-apk|upload-artifact|GH_TOKEN:/);
  const fragment=checkpoint.slice(checkpoint.indexOf('        run: |\n')+'        run: |\n'.length).trimEnd();
  const commands=fragment.split('\n').map(line=>line.slice(10)).join('\n');
  const root=mkdtempSync(join(tmpdir(),'tanik-qa-checkpoint-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const git=args=>execFileSync('git',args,{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
  git(['init','-q']);git(['config','user.name','Fixture']);git(['config','user.email','fixture@example.invalid']);
  git(['config','commit.gpgsign','false']);
  const output=join(root,'output'),summary=join(root,'summary');
  const run=(message,override={})=>{
    git(['commit','--allow-empty','-q','-m',message]);
    writeFileSync(output,'');writeFileSync(summary,'');
    const result=spawnSync('bash',['-c',commands],{cwd:root,encoding:'utf8',
      env:{...process.env,GITHUB_RUN_ATTEMPT:'1',EXPECTED_HEAD:git(['rev-parse','HEAD']),GITHUB_OUTPUT:output,GITHUB_STEP_SUMMARY:summary,...override}});
    return {...result,output:readFileSync(output,'utf8'),summary:readFileSync(summary,'utf8')};
  };
  for(const message of ['fix: ordinary checkpoint','fix: mention Android-QA: full in subject','fix: example\n\nAndroid-QA: full\nnot a trailer']){
    const r=run(message);assert.equal(r.status,0,r.stderr);assert.equal(r.output,'full=false\n');assert.match(r.summary,/NOT APK acceptance/);
  }
  const selected=run('fix: native checkpoint\n\nAndroid-QA: full');
  assert.equal(selected.status,0,selected.stderr);assert.equal(selected.output,'full=true\n');
  for(const message of ['fix: bad mode\n\nAndroid-QA: fast','fix: duplicate mode\n\nAndroid-QA: full\nAndroid-QA: full','fix: wrong case\n\nandroid-qa: full']){
    const r=run(message);assert.notEqual(r.status,0);assert.equal(r.output,'');
  }
  assert.notEqual(run('fix: wrong head',{EXPECTED_HEAD:'a'.repeat(40)}).status,0);
  assert.notEqual(run('fix: rerun',{GITHUB_RUN_ATTEMPT:'2'}).status,0);
});

test('candidate source must match the admitted renamed workflow and both immutable PR endpoints', () => {
  const name = 'im-tnyx/tnik';
  const env = context({ GITHUB_REPOSITORY: name,
    GITHUB_WORKFLOW_REF: name + '/.github/workflows/mobile-qa-candidate.yml@refs/pull/35/merge' });
  const renamed = p => { p.head.repo.full_name = name; p.base.repo.full_name = name; };
  assert.equal(selectMobileQaCandidateSource(env, apiFixture({ editPr: renamed })).head, HEAD);
  assert.throws(() => selectMobileQaCandidateSource(env, apiFixture()));
  assert.throws(() => selectMobileQaCandidateSource({ ...env, GITHUB_WORKFLOW_REF: context().GITHUB_WORKFLOW_REF },
    apiFixture({ editPr: renamed })));
  assert.throws(() => selectMobileQaCandidateSource(env, apiFixture({ editPr: (p, round) => {
    renamed(p);
    if (round === 2) p.base.repo.owner.id = 1;
  } })));
});
