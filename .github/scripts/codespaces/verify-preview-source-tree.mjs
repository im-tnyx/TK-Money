// Trusted Live Preview policy: inspect immutable Git objects, not working
// tree contents or a moving pull-request file list. No checkout or network.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TextDecoder } from 'node:util';

const SHA = /^[0-9a-f]{40}$/u;
const ALLOWED = /^(?:(?:src|assets|tests|docs|\.ai)\/.+|README\.md|DESIGN\.md|CHANGELOG\.md)$/u;
const deny = code => { throw Error(code); };
const canonical = path => typeof path === 'string' && path.length > 0 &&
  !/[\\\x00-\x1f\x7f]/u.test(path) &&
  path.split('/').every(part => part && part !== '.' && part !== '..');

// Source prefixes do not imply inert files. Reserve nested tool inputs at
// every depth, even when a file is data (e.g. package.json Babel fields).
// Root main tooling remains trusted and outside the source-only change scope.
// This conservative name policy is not a sandbox or a proof of inert content.
const RESERVED_COMPONENTS = new Set([
  'node_modules', 'bower_components',
  'package.json', 'package-lock.json', 'npm-shrinkwrap.json',
  'yarn.lock', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'bun.lock', 'bun.lockb',
  'app.json', 'expo.json', 'deno.json', 'deno.jsonc', 'deno.lock',
]);

function reservedComponent(part) {
  const name = part.toLowerCase();
  return name.startsWith('.') || RESERVED_COMPONENTS.has(name) ||
    /^(?:babelrc|tsconfig|jsconfig)(?:\.|$)/u.test(name) ||
    /\.config(?:\.|$)/u.test(name) ||
    /(?:^|\.)(?:loader|register|preload)(?:\.|$)/u.test(name) ||
    /\.node$/u.test(name);
}

export function isAllowedPreviewPath(path) {
  return canonical(path) && ALLOWED.test(path) &&
    !path.split('/').slice(1).some(reservedComponent);
}

function records(value, empty = false) {
  if (empty && value === '') return [];
  if (typeof value !== 'string' || !value.endsWith('\0')) deny('ACTIVE_SOURCE_SCOPE_DENIED');
  const entries = value.slice(0, -1).split('\0');
  if (entries.some(entry => !entry)) deny('ACTIVE_SOURCE_SCOPE_DENIED');
  return entries;
}

function requireTree(tree) {
  const paths = new Set();
  for (const entry of records(tree)) {
    const match = /^100(?:644|755) blob [0-9a-f]{40}\t(.+)$/u.exec(entry);
    if (!match || !canonical(match[1]) || paths.has(match[1]) ||
        (ALLOWED.test(match[1]) && !isAllowedPreviewPath(match[1]))) deny('ACTIVE_SOURCE_SCOPE_DENIED');
    paths.add(match[1]);
  }
}

function requireDiff(diff, nonempty = false) {
  const paths = records(diff, true);
  if ((nonempty && !paths.length) || new Set(paths).size !== paths.length ||
      paths.some(path => !isAllowedPreviewPath(path))) deny('ACTIVE_SOURCE_SCOPE_DENIED');
}

export function requireSourceDiff(diff, tree) {
  requireDiff(diff);
  requireTree(tree);
}

function gitRead(root, args) {
  try {
    // Ignore ambient Git config overrides, credentials, replacement objects
    // and external diff drivers. Only read immutable local objects.
    const env = { HOME: process.env.HOME, PATH: process.env.PATH,
      LANG: 'C', LC_ALL: 'C', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
      GIT_NO_REPLACE_OBJECTS: '1', GIT_TERMINAL_PROMPT: '0', GIT_OPTIONAL_LOCKS: '0' };
    const output = execFileSync('git', ['--no-replace-objects', ...args], {
      cwd: root, env, timeout: 30_000, maxBuffer: 16 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(output);
  } catch { deny('ACTIVE_SOURCE_GIT_FAILED'); }
}

export function checkLiveSourceTree(root, base, head, mergeBase, previousHead) {
  const commits = [base, head, mergeBase, ...(previousHead === undefined ? [] : [previousHead])];
  if (typeof root !== 'string' || !root || !commits.every(value => typeof value === 'string' && SHA.test(value))) {
    deny('ACTIVE_SOURCE_TUPLE_DENIED');
  }
  for (const sha of new Set(commits)) {
    if (gitRead(root, ['rev-parse', '--verify', sha + '^{commit}']) !== sha + '\n') deny('ACTIVE_SOURCE_TUPLE_DENIED');
  }
  if (gitRead(root, ['merge-base', '--all', base, head]) !== mergeBase + '\n') {
    deny('ACTIVE_SOURCE_MERGE_BASE_DENIED');
  }
  const diff = (before, after) => gitRead(root, ['diff', '--no-ext-diff', '--no-textconv',
    '--no-renames', '--no-relative', '--ignore-submodules=none', '--name-only', '-z',
    before, after, '--']);
  // PR-relative policy, actual current-main tree policy, and when refreshing
  // the actual previous checkout. A stale PR cannot roll protected files back.
  requireDiff(diff(mergeBase, head), true);
  requireDiff(diff(base, head));
  if (previousHead !== undefined) requireDiff(diff(previousHead, head));
  requireTree(gitRead(root, ['ls-tree', '-r', '-z', '--full-tree', base]));
  requireTree(gitRead(root, ['ls-tree', '-r', '-z', '--full-tree', head]));
}

// File CLI and the trusted SSH stdin wrapper invoke this explicitly.
// Importing from another stdin entrypoint must never inspect its arguments,
// print validation results, or change its exit code.
export function runLiveSourceTreeCli(args) {
  try {
    if (args.length !== 3) deny('ACTIVE_SOURCE_TUPLE_DENIED');
    checkLiveSourceTree(process.cwd(), ...args);
    console.log('LIVE_SOURCE_TREE_PASS: immutable source-only regular-file trees verified.');
  } catch (error) {
    const code = /^ACTIVE_SOURCE_[A-Z_]+$/.test(error?.message ?? '') ? error.message : 'ACTIVE_SOURCE_SCOPE_DENIED';
    console.error(code);
    process.exitCode = 1;
  }
}

if (import.meta.url.startsWith('file:') && process.argv[1] && process.argv[1] !== '-' &&
    resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runLiveSourceTreeCli(process.argv.slice(2));
}
