// Image-installed source selection. Nothing in the ambient checkout is loaded.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareWorkspace } from '../native/prepare-mobile-qa-workspace.mjs';
import { requireProductionProject } from '../native/mobile-qa-identity.mjs';
import project from '../../config/expo-project.cjs';

import { publicRepository } from '../native/repository-identity.mjs';
const main = 'refs/heads/main';
const root = fileURLToPath(new URL('../../', import.meta.url));
const git = (cwd, args) => execFileSync('/usr/bin/git', ['-c', 'credential.helper=', '-c', 'http.followRedirects=false', ...args], {
  cwd, encoding: 'utf8', timeout: 120000, stdio: ['ignore','pipe','pipe'],
  env: { PATH: '/usr/bin:/bin', HOME: process.env.HOME, GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1', GIT_TERMINAL_PROMPT: '0' },
});

export function admitMain(head, tree, advertised) {
  if (![head, tree].every(value => typeof value === 'string' && /^[0-9a-f]{40}$/.test(value)) ||
      advertised !== head+'\t'+main+'\n') throw Error('Exact live main required.');
  return {source:'main',platform:'android',mode:'build',signing:'ephemeral',head,base:head,prNumber:''};
}

const advertisedMain = repository => git(root, ['ls-remote','--exit-code','--refs',
  'https://github.com/' + repository + '.git', main]);

async function prepare(head, tree) {
  const identity = await publicRepository();
  const config = JSON.parse(readFileSync(join(root,'config/expo-project.json'),'utf8'));
  requireProductionProject({...config,...project.resolveExpoProject()});
  const current = () => admitMain(head, tree, advertisedMain(identity.full_name));
  const admitted = current();
  const env = {RUNNER_TEMP:process.env.RUNNER_TEMP,GITHUB_WORKSPACE:root,
    ADMITTED_PR_NUMBER:'',ADMITTED_SOURCE:'main',ADMITTED_PLATFORM:'android',ADMITTED_MODE:'build',
    ADMITTED_SIGNING:admitted.signing,ADMITTED_HEAD:head,ADMITTED_BASE:head};
  const result = prepareWorkspace(env, undefined, current, identity);
  if (git(result.workspace,['rev-parse','HEAD^{tree}']) !== tree+'\n') throw Error('Source tree changed.');
  const inputs = ['app.config.js','config/expo-project.json','config/expo-project.cjs',
    'scripts/codespaces/android-main.mjs','scripts/codespaces/android-host.py','scripts/codespaces/install-android-sdk.sh',
    ...readdirSync(join(root,'scripts/native')).map(name=>'scripts/native/'+name)];
  for (const path of inputs) {
    if (!readFileSync(join(root,path)).equals(readFileSync(join(result.workspace,path)))) {
      throw Error('Trusted image differs from main. Rebuild from reviewed main.');
    }
  }
  return { ...result, repository: identity.full_name };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length === 4 && process.argv[2] === '--current') {
    const identity = await publicRepository();
    if (identity.full_name !== process.argv[3]) throw Error('Repository changed during build.');
    process.stdout.write(advertisedMain(identity.full_name));
  } else {
    if (process.argv.length !== 4) throw Error('Approved HEAD and tree required.');
    process.stdout.write(JSON.stringify(await prepare(...process.argv.slice(2))));
  }
}
