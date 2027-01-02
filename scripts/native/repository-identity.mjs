// Shared by the trusted runner, image-installed tools and packed preview worker.
// Names only constrain routing. Admit an identity from GitHub before using it.
export const REPOSITORY_ID = 1475367706;
export const OWNER_ID = 271889561;
export const OWNER = 'im-tnyx';
const names = ['im-tnyx/TK-Money', 'im-tnyx/tnik'];

export const isRepositoryName = name => names.includes(name);

export function matchesRepository(repo, name) {
  return isRepositoryName(name) && repo?.full_name === name && repo.id === REPOSITORY_ID &&
    repo.owner?.id === OWNER_ID && (repo.owner.login === undefined || repo.owner.login === OWNER);
}

// Only for the platform-provided Actions context, never workflow inputs or PR files.
export function isActionsRepository(env) {
  return isRepositoryName(env?.GITHUB_REPOSITORY) &&
    env.GITHUB_REPOSITORY_ID === String(REPOSITORY_ID) &&
    env.GITHUB_REPOSITORY_OWNER_ID === String(OWNER_ID);
}

export function actionsRepository(env) {
  if (!isActionsRepository(env)) throw Error('Unexpected GitHub repository identity.');
  return env.GITHUB_REPOSITORY;
}

export function repositoryFromRemote(remote) {
  const name = names.find(candidate => ['https://github.com/', 'git@github.com:', 'ssh://git@github.com/']
    .some(prefix => remote === prefix + candidate || remote === prefix + candidate + '.git'));
  if (!name) throw Error('Unexpected origin repository.');
  return name;
}

// No local name, ambient credentials or redirects are needed to discover the current name.
// Intended only for routes without an Actions event or an authorized PR snapshot.
export async function publicRepository(request = fetch) {
  const response = await request('https://api.github.com/repositories/' + REPOSITORY_ID, {
    headers: { Accept: 'application/vnd.github+json' }, redirect: 'error', credentials: 'omit',
    signal: AbortSignal.timeout(15000),
  });
  if (response.status !== 200 || response.redirected) throw Error('GitHub identity unavailable.');
  const repo = await response.json();
  if (!matchesRepository(repo, repo?.full_name) || repo.owner.login !== OWNER ||
      repo.default_branch !== 'main' || repo.private !== false || repo.visibility !== 'public' ||
      repo.archived !== false || repo.disabled !== false) {
    throw Error('Unexpected GitHub repository identity.');
  }
  return repo;
}
