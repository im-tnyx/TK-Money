import { requireServedExpoProject } from '../../.github/scripts/codespaces/verify-codespace-served-source.mjs';
import { runtimeFingerprint } from '../../scripts/codespaces/start-codespace-expo.mjs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import projectConfig from '../../config/expo-project.cjs';
import { buildMetroProgram } from '../../.github/scripts/codespaces/build-active-preview-program.mjs';
import { buildRequestSummary } from '../../.github/scripts/eas/build-preview-summary.mjs';
import { requireProject } from '../../.github/scripts/eas/select-eas-preview.mjs';
const { resolveExpoProject, requireExpoProject } = projectConfig;
const require = createRequire(import.meta.url);
const configure = require('../../app.config.js');
const fixture = { EXPO_OWNER: 'fixture-owner', EXPO_SLUG: 'fixture-app', EAS_PROJECT_ID: '11111111-2222-4333-8444-555555555555' };
function withIdentity(env, check) {
  const before = { ...process.env };
  try {
    for (const key of Object.keys(fixture)) delete process.env[key];
    Object.assign(process.env, env);
    return check();
  } finally {
    for (const key of Object.keys(fixture)) {
      if (before[key] === undefined) delete process.env[key]; else process.env[key] = before[key];
    }
  }
}

test('missing and malformed identity fails before config or publication without a fallback', () => {
  for (const key of Object.keys(fixture)) {
    for (const value of [undefined, '', '  ']) {
      const env = { ...fixture, [key]: value };
      assert.throws(() => resolveExpoProject(env), new RegExp(key));
      withIdentity(Object.fromEntries(Object.entries(env).filter(([,v]) => v !== undefined)), () => {
        assert.throws(() => configure({config:{slug:'old-app',owner:'old-owner'}}), new RegExp(key));
      });
    }
  }
  for (const [key,value] of [['EXPO_OWNER','owner/path'],['EXPO_SLUG','app?query'],['EXPO_SLUG','app\nother'],['EAS_PROJECT_ID','https://other.example'],['EAS_PROJECT_ID','11111111-2222-4333-8444-555555555555\nother']]) {
    assert.throws(() => resolveExpoProject({...fixture,[key]:value}),new RegExp(key));
  }
  assert.deepEqual(resolveExpoProject(Object.fromEntries(Object.entries(fixture).map(([k,v])=>[k,' '+v+' ']))),resolveExpoProject(fixture));
});

test('switching all three deployment values changes only resolved identity and preserves config metadata', () => {
  withIdentity(fixture, () => {
    const base = {name:'Tanik',slug:'ignored',owner:'ignored',updates:{enabled:false,requestHeaders:{'expo-channel-name':'tk-preview'}},extra:{feature:'keep',eas:{other:'keep',projectId:'ignored'}},android:{permissions:['CAMERA']},ios:{supportsTablet:true}};
    const snapshot = structuredClone(base);
    const resolved = configure({config:base});
    assert.equal(resolved.owner,fixture.EXPO_OWNER);
    assert.equal(resolved.slug,fixture.EXPO_SLUG);
    assert.equal(resolved.extra.eas.projectId,fixture.EAS_PROJECT_ID);
    assert.equal(resolved.updates.url,`https://u.expo.dev/${fixture.EAS_PROJECT_ID}`);
    assert.equal(resolved.updates.enabled,false);
    assert.deepEqual(resolved.updates.requestHeaders,base.updates.requestHeaders);
    assert.equal(resolved.extra.feature,'keep');
    assert.equal(resolved.extra.eas.other,'keep');
    assert.equal(resolved.android.package,'com.tanik');
    assert.equal(resolved.ios.bundleIdentifier,'com.tanik');
    assert.deepEqual(base,snapshot);
    const project = resolveExpoProject();
    requireProject(project,'publish_update','all');
    for (const key of ['owner','slug','projectId']) assert.throws(()=>requireExpoProject({...project,[key]:'other'}),/identity/);
    const head = 'a'.repeat(40);
    const build = {id:'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',platform:'ANDROID',app:{id:project.projectId,slug:project.slug,ownerAccount:{name:project.owner}},gitCommitHash:head,buildProfile:'preview',distribution:'INTERNAL',status:'IN_QUEUE'};
    assert.match(buildRequestSummary([build],head,'android'),/accounts\/fixture-owner\/projects\/fixture-app\/builds/);
    assert.throws(()=>buildRequestSummary([{...build,app:{...build.app,id:'other'}}],head,'android'),/verified/);
  });
});

test('packed trusted programs resolve runner identity with no local imports or credential forwarding', () => {
  withIdentity(fixture, () => {
    const read = path => readFileSync(new URL('../../'+path,import.meta.url),'utf8');
    for (const path of ['scripts/codespaces/start-codespace-expo.mjs','.github/scripts/codespaces/verify-codespace-served-source.mjs']) {
      const packed = buildMetroProgram(path,read);
      assert.doesNotMatch(packed,/from ['"]\.\./);
      // No main execution: evaluate its complete imports with an empty remote environment.
      const program = `const m = await import('data:text/javascript;base64,${Buffer.from(packed).toString('base64')}'); console.log(JSON.stringify([process.env.EXPO_OWNER,process.env.EXPO_SLUG,process.env.EAS_PROJECT_ID,process.env.EXPO_TOKEN]));`;
      const result = spawnSync(process.execPath,['--input-type=module','-'],{input:program,env:{PATH:process.env.PATH,HOME:process.env.HOME},encoding:'utf8',timeout:10000});
      assert.equal(result.status,0,result.stderr);
      assert.deepEqual(JSON.parse(result.stdout),[fixture.EXPO_OWNER,fixture.EXPO_SLUG,fixture.EAS_PROJECT_ID,null]);
    }
    assert.throws(()=>buildMetroProgram('app.config.js',read),/DENIED/);
  });
});


test('served-manifest identity is checked against the independent deployment environment', () => {
  const project = resolveExpoProject(fixture);
  const manifest = {extra:{eas:{projectId:project.projectId},expoClient:{owner:project.owner,slug:project.slug,extra:{eas:{projectId:project.projectId}},updates:{url:`https://u.expo.dev/${project.projectId}`}}}};
  requireServedExpoProject(manifest,project);
  for (const edit of [m=>{m.extra.expoClient.owner='other';},m=>{m.extra.expoClient.slug='other';},m=>{m.extra.expoClient.extra.eas.projectId='other';},m=>{m.extra.eas.projectId='other';},m=>{m.extra.expoClient.updates.url='https://u.expo.dev/other';},m=>{delete m.extra.expoClient;}]) {
    const changed = structuredClone(manifest);edit(changed);
    assert.throws(()=>requireServedExpoProject(changed,project),/identity/);
  }
});

test('a deployment identity change prevents reuse of an old Metro runtime', () => {
  const head = execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
  withIdentity(fixture,()=>{
    const before = runtimeFingerprint(head);
    for (const [key,value] of [['EXPO_OWNER','other-owner'],['EXPO_SLUG','other-app'],['EAS_PROJECT_ID','aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee']]) {
      process.env[key]=value;
      assert.notEqual(runtimeFingerprint(head),before);
      process.env[key]=fixture[key];
    }
  });
});
