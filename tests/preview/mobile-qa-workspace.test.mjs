import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { NATIVE_BASELINES } from '../../scripts/native/mobile-qa-native-baseline.mjs';
import { TOOLCHAIN, validateTree, validateLock, requireSelection } from '../../scripts/native/prepare-mobile-qa-workspace.mjs';

const validPaths = ["package.json","package-lock.json","app.json","app.config.js",".nvmrc","config/expo-project.json","src/app/_layout.tsx","src/shared/assets/fonts/nunito/Nunito_400Regular.ttf"];
const rawTree = paths=>paths.map(path=>'100644 blob '+'a'.repeat(40)+'\t'+path+'\0').join('');
const validManifest = {
  "name": "tk-money",
  "version": "0.1.0",
  "private": true,
  "main": "expo-router/entry",
  "engines": {
    "node": "^24.3.0"
  },
  "dependencies": {
    ...NATIVE_BASELINES["58.1.4"].direct
  }
};

function lockFixture(version='58.1.4'){
  const packages={'':{name:'tk-money',version:'0.1.0',dependencies:{...validManifest.dependencies}},
    ...structuredClone(NATIVE_BASELINES[version].packages)};
  packages[''].dependencies={...NATIVE_BASELINES[version].direct};
  return {name:'tk-money',version:'0.1.0',lockfileVersion:3,packages};
}

test('tree permits only the root public environment template and rejects loaded env files', () => {
  assert.ok(validateTree(rawTree([...validPaths,'.env.example'])).includes('.env.example'));
  for (const path of ['.env','.env.local','.env.production','src/.env.example']) {
    assert.throws(()=>validateTree(rawTree([...validPaths,path])));
  }
});

test("tree admits full regular app sources and assets", function(){assert.deepEqual(validateTree(rawTree(validPaths)),validPaths);});
test("actual checked-out repository tree and dependency lock satisfy native admission",function(){
  const tree=execFileSync('git',['ls-tree','-r','-z','--full-tree','HEAD'],{encoding:'utf8',timeout:30000,maxBuffer:32*1024*1024});
  const paths=validateTree(tree);
  assert.ok(paths.includes('src/shared/assets/fonts/nunito/Nunito_400Regular.ttf'));
  assert.ok(paths.includes('src/app/_layout.tsx'));
  const manifest=JSON.parse(readFileSync('package.json','utf8')),lock=JSON.parse(readFileSync('package-lock.json','utf8'));
  assert.equal(validateLock(manifest,lock).expo,lock.packages['node_modules/expo'].version);
});
test("template-root assets or README alone cannot substitute for shared app assets",function(){
  for(const path of ['assets/icon.png','src/shared/assets/README.md']){
    assert.throws(()=>validateTree(rawTree([...validPaths.slice(0,-1),path])),/Tracked shared app assets missing/);
  }
  for(const path of ['config/expo-project.json','src/app/_layout.tsx']){
    assert.throws(()=>validateTree(rawTree(validPaths.filter(p=>p!==path))),/Required app source file missing/);
  }
});

test("tree rejects missing files/assets, native directories, local config and unsafe paths", function(){for(const path of ['android/build.gradle','ios/Podfile','.npmrc','src/.gitattributes','.gitmodules','.env.local','node_modules/a.js','src/../x','src/a\\b','assets/\nname'])assert.throws(()=>validateTree(rawTree([...validPaths,path])));assert.throws(()=>validateTree(rawTree(validPaths.slice(0,-1))));assert.throws(()=>validateTree(rawTree(validPaths.slice(1))));});

test("tree rejects symlinks, gitlinks and duplicate paths", function(){for(const mode of ['120000 blob','160000 commit'])assert.throws(()=>validateTree(rawTree(validPaths)+mode+' '+'a'.repeat(40)+'\tbad\0'));assert.throws(()=>validateTree(rawTree([...validPaths,validPaths[0]])));});

test("lock verifies both reviewed Expo and React Native native baselines", function(){
  for(const version of ['58.1.2','58.1.3','58.1.4','58.1.5']){
    const manifest={...validManifest,dependencies:{...NATIVE_BASELINES[version].direct}};
    assert.equal(validateLock(manifest,lockFixture(version)).expo,version);
  }
});

test("lock rejects incompatible versions, registry sources, links and missing integrity", function(){for(const edit of [l=>{l.packages['node_modules/expo'].version='58.1.6';},l=>{l.packages['node_modules/expo'].resolved='https://other.example/package.tgz';},l=>{l.packages['node_modules/expo'].link=true;},l=>{delete l.packages['node_modules/expo'].integrity;},l=>{l.packages[''].dependencies.expo='*';},l=>{l.lockfileVersion=2;}]){const l=lockFixture();edit(l);assert.throws(()=>validateLock(validManifest,l));}assert.throws(()=>validateLock({...validManifest,workspaces:['packages/*']},lockFixture()));});

test("admission requires every immutable field to remain equal", function(){const selection={source:'pr',platform:'android',mode:'build',signing:'ephemeral',head:'b'.repeat(40),base:'a'.repeat(40),prNumber:'31'};assert.deepEqual(requireSelection(selection,{...selection}),selection);for(const key of Object.keys(selection))assert.throws(()=>requireSelection(selection,{...selection,[key]:'changed'}));const missing={...selection};delete missing.mode;assert.throws(()=>requireSelection(missing,missing));const missingSigning={...selection};delete missingSigning.signing;assert.throws(()=>requireSelection(missingSigning,missingSigning));});

test('preparation uses pinned native tooling, scratch paths and no release signing', () => {
  const workflow = readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml', import.meta.url), 'utf8').replace(/\r\n/g,'\n').split('\n  sign:\n')[0];
  const shell = readFileSync(new URL('../../scripts/native/prepare-mobile-qa-toolchain.sh', import.meta.url), 'utf8');
  assert.match(workflow, /runs-on: ubuntu-24\.04/);
  assert.match(workflow, /node-version: '24\.22\.3'/);
  assert.match(workflow, /package-manager-cache: false/);
  assert.match(workflow, /npm ci --ignore-scripts/);
  assert.match(workflow, /--userconfig="\$userconfig" --globalconfig="\$globalconfig"/);
  assert.doesNotMatch(workflow, /--userconfig=\/dev\/null --globalconfig=\/dev\/null/);
  assert.match(workflow, /MANIFEST_DIGEST/);
  assert.match(workflow, /LOCK_DIGEST/);
  assert.doesNotMatch(workflow, /assembleDebug|assembleRelease|secrets\./);
  for (const version of [TOOLCHAIN.node, TOOLCHAIN.npm, TOOLCHAIN.platform, ...TOOLCHAIN.buildTools, TOOLCHAIN.ndk, TOOLCHAIN.cmake]) assert.ok(shell.includes(version));
  assert.match(shell, /JAVA_HOME_17_X64/);
  assert.doesNotMatch(shell, /sdkmanager[^\n]*--licenses|yes \|/);
});

test('native npm preparation executes with distinct private empty configuration files', { skip:process.platform!=='linux' }, t => {
  const root=mkdtempSync(join(realpathSync(tmpdir()),'tanik-npm-fixture-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const workflow=readFileSync(new URL('../../.github/workflows/mobile-qa-build.yml',import.meta.url),'utf8');
  const start=workflow.indexOf('          cache="$(mktemp -d "$RUNNER_TEMP/tanik-mobile-qa-npm.XXXXXXXX")"');
  assert.ok(start>=0);
  const rest=workflow.slice(start),end=rest.indexOf('\n          test "$(sha256sum package.json');
  assert.ok(end>0);
  const commands=rest.slice(0,end).split('\n').map(line=>line.slice(10)).join('\n');
  // Execute the exact workflow fragment with a deterministic npm stub which
  // models npm 11's duplicate-config rejection, without downloading packages.
  const bin=join(root,'bin'); mkdirSync(bin);
  const npm=join(bin,'npm');
  writeFileSync(npm,[
    '#!/bin/bash',
    'set -euo pipefail',
    '[[ "$1" == ci ]]',
    'user=; global=; scripts=false; cache=; registry=; cache_next=false',
    'for arg in "$@"; do',
    '  if [[ "$cache_next" == true ]]; then cache="$arg"; cache_next=false; continue; fi',
    '  case "$arg" in',
    '    --userconfig=*) user="${arg#*=}" ;;',
    '    --globalconfig=*) global="${arg#*=}" ;;',
    '    --cache=*) cache="${arg#*=}" ;;',
    '    --cache) cache_next=true ;;',
    '    --registry=*) registry="${arg#*=}" ;;',
    '    --ignore-scripts) scripts=true ;;',
    '  esac',
    'done',
    'test "$scripts" = true',
    'test "$registry" = https://registry.npmjs.org',
    'test "$user" != "$global"',
    'test "$(realpath "$user")" != "$(realpath "$global")"',
    'for f in "$user" "$global"; do',
    '  [[ "$f" == "$cache/"* ]]',
    '  test -f "$f" && test ! -L "$f" && test ! -s "$f"',
    '  test "$(stat -c %a "$f")" = 600',
    'done',
    'printf "npm isolation fixture PASS\\n"',
  ].join('\n')+'\n',{mode:0o700});
  const run=spawnSync('bash',['-euo','pipefail','-c',commands],{env:{...process.env,RUNNER_TEMP:root,PATH:bin+':'+process.env.PATH},encoding:'utf8'});
  assert.equal(run.status,0,run.stdout+run.stderr);
  assert.match(run.stdout,/npm isolation fixture PASS/);
});
