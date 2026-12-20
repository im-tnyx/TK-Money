import expoProject from '../../../config/expo-project.cjs';
const { resolveExpoProject } = expoProject;
// Trusted main-only source probe streamed into the verified Codespace.
// A successful Metro /status alone does not prove the current JS bundle.
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { requirePreviewListener, runSettledPreviewCommand } from './preflight-pr-codespaces-preview.mjs';

const ROOT = '/var/lib/tk-money-preview/checkout';
const LIMIT = 96 * 1024 * 1024;
const MODULE = /^src\/(?:[^/\x00-\x1f]+\/)*[^/\x00-\x1f]+\.(?:[cm]?js|jsx|ts|tsx|json)$/u;

const MAP_LIMITS = Object.freeze({ depth: 8, sections: 32768, sources: 250000 });

class SourceProbeError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}
const deny = (code, message) => { throw new SourceProbeError(code, message); };
const own = (value, key) => Object.hasOwn(value, key);
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

// Only fixed structural metadata is safe to log, not paths, mappings,
// source contents, manifest URLs or arbitrary exception strings.
export function sourceMapShape(map) {
  if (!record(map)) return 'UNKNOWN';
  const indexed = own(map, 'sections');
  const flat = own(map, 'sources') || own(map, 'sourcesContent');
  if (indexed && flat) return 'AMBIGUOUS';
  return indexed ? 'INDEXED' : flat ? 'FLAT' : 'UNKNOWN';
}

function* sourceEntries(map, budget, depth = 0) {
  if (depth > MAP_LIMITS.depth || !record(map) || map.version !== 3) {
    deny('MAP_INVALID', 'Invalid Metro source map.');
  }
  const shape = sourceMapShape(map);
  if (shape === 'INDEXED') {
    if (own(map, 'sourceRoot') || own(map, 'mappings') ||
        !Array.isArray(map.sections) || !map.sections.length) {
      deny('MAP_INVALID', 'Invalid indexed Metro source map.');
    }
    budget.sections += map.sections.length;
    if (budget.sections > MAP_LIMITS.sections) deny('MAP_LIMIT', 'Metro source map section limit exceeded.');
    let previous;
    for (const section of map.sections) {
      const offset = section?.offset;
      if (!record(section) || own(section, 'url') || !record(section.map) ||
          !record(offset) || !Number.isSafeInteger(offset.line) || offset.line < 0 ||
          !Number.isSafeInteger(offset.column) || offset.column < 0 ||
          (previous && (offset.line < previous.line ||
            (offset.line === previous.line && offset.column <= previous.column)))) {
        deny('MAP_INVALID', 'Invalid indexed Metro source map section.');
      }
      previous = offset;
      yield* sourceEntries(section.map, budget, depth + 1);
    }
    return;
  }
  // A nonempty sourceRoot changes the interpretation of relative paths.
  // Do not silently ignore it or follow external section URLs.
  if (shape !== 'FLAT' || (own(map, 'sourceRoot') && map.sourceRoot !== '' && map.sourceRoot !== null) ||
      !Array.isArray(map.sources) || !Array.isArray(map.sourcesContent) ||
      map.sources.length !== map.sourcesContent.length) {
    deny('MAP_INVALID', 'Invalid Metro source map.');
  }
  budget.sources += map.sources.length;
  if (budget.sources > MAP_LIMITS.sources) deny('MAP_LIMIT', 'Metro source map source limit exceeded.');
  for (let i = 0; i < map.sources.length; i++) yield [map.sources[i], map.sourcesContent[i]];
}

function verifyEntries(map, tracked, affected, projectRoot = ROOT) {
  if (typeof projectRoot !== 'string' || !projectRoot.startsWith('/') || projectRoot.endsWith('/') ||
      projectRoot.split('/').some((part) => part === '.' || part === '..') || /[\x00-\x1f]/u.test(projectRoot)) {
    deny('MAP_PATH_INVALID', 'Invalid source verification project root.');
  }
  let affectedCount = 0;
  const seen = new Set();
  for (const [source, content] of sourceEntries(map, { sections: 0, sources: 0 })) {
    if (typeof source !== 'string') deny('MAP_PATH_INVALID', 'Malformed Metro source path.');
    // Compare only modules from the known project checkout, not dependencies.
    const absolutePrefix = projectRoot + '/';
    const filePrefix = 'file://' + absolutePrefix;
    const path = source.startsWith(filePrefix) ? source.slice(filePrefix.length)
      : source.startsWith(absolutePrefix) ? source.slice(absolutePrefix.length) : source;
    if (!MODULE.test(path)) continue;
    if (path.split('/').some((part) => part === '.' || part === '..')) {
      deny('MAP_PATH_INVALID', 'Noncanonical Metro source path.');
    }
    if (!tracked.has(path)) deny('MAP_SOURCE_UNTRACKED', 'Metro contains source outside selected Git revision.');
    if (seen.has(path)) deny('MAP_SOURCE_DUPLICATE', 'Metro source does not match the selected Git revision: duplicate module.');
    if (typeof content !== 'string' || content !== tracked.get(path)) {
      deny('MAP_SOURCE_MISMATCH', 'Metro source does not match the selected Git revision.');
    }
    seen.add(path);
    if (affected.has(path)) affectedCount++;
  }
  return { count: seen.size, affectedCount };
}

export function verifySourceMap(map, tracked, affected) {
  return verifyEntries(map, tracked, affected).affectedCount;
}

export function affectedForPlatform(tracked, affected, platform) {
  if (!['android', 'ios'].includes(platform)) throw Error('Expected one native source-map platform.');
  return new Set([...affected].filter(path => {
    const match = /^(.*?)(?:\.(android|ios|native|web|windows|macos))?(\.(?:[cm]?js|jsx|ts|tsx|json))$/.exec(path);
    if (!match || !tracked.has(path)) return false;
    const [, stem, variant, extension] = match;
    if (variant && ![platform, 'native'].includes(variant)) return false;
    if (variant === platform) return true;
    if (tracked.has(`${stem}.${platform}${extension}`)) return false;
    return variant === 'native' || !tracked.has(`${stem}.native${extension}`);
  }));
}

export function verifyPreviewSourceMap(map, tracked, affected, platform = 'all', projectRoot = ROOT) {
  const applicable = platform === 'all' ? affected : affectedForPlatform(tracked, affected, platform);
  const { count, affectedCount } = verifyEntries(map, tracked, applicable, projectRoot);
  if (!count) deny('MAP_NO_APP_MODULES', 'Metro contains no verifiable app modules.');
  // Docs/assets-only and deletion-only PRs have no surviving changed JS module.
  // Verify the current bundle instead; deleted modules still fail as untracked.
  if ([...applicable].some((path) => tracked.has(path)) && !affectedCount) {
    deny('MAP_NO_AFFECTED_MODULES', 'Metro contains no affected app modules.');
  }
  return { count, affectedCount };
}

export function metroMapUrl(manifest, platform, port = 8081) {
  const raw = manifest?.launchAsset?.url;
  if (typeof raw !== 'string' || raw.length > 4096) deny('BUNDLE_URL_MISSING', 'Missing Expo Go launch bundle.');
  let url;
  try { url = new URL(raw, 'http://127.0.0.1:8081/'); }
  catch { deny('BUNDLE_URL_INVALID', 'Unexpected Expo Go launch bundle.'); }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
      !/^\/(?:node_modules\/expo-router\/entry|\.expo\/\.virtual-metro-entry|index)\.bundle$/.test(url.pathname) ||
      url.searchParams.getAll('platform').join(',') !== platform ||
      url.searchParams.getAll('dev').join(',') !== 'true') {
    deny('BUNDLE_URL_INVALID', 'Unexpected Expo Go launch bundle.');
  }
  // Query the exact bundle parameters supplied by this local Metro manifest,
  // never follow the tunnel hostname or make an outbound HTTP request.
  url.protocol = 'http:';
  url.hostname = '127.0.0.1';
  url.port = String(port);
  url.pathname = url.pathname.replace(/\.bundle$/, '.map');
  return url.toString();
}

function requireProbeActive(signal) {
  if (signal !== undefined && !(signal instanceof AbortSignal)) throw Error('ACTIVE_EVENT_INPUT_DENIED');
  if (signal?.aborted) throw Error('ACTIVE_REFRESH_ABORTED');
}

export async function readBounded(url, limit = LIMIT, headers = {}, port = 8081, signal) {
  requireProbeActive(signal);
  if (new URL(url).origin !== `http://127.0.0.1:${port}`) throw Error('Unexpected Metro probe endpoint.');
  let response;
  const timeout = AbortSignal.timeout(120_000);
  try { response = await fetch(url, { headers, redirect: 'error',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout }); }
  catch (error) {
    requireProbeActive(signal);
    deny(error?.name === 'TimeoutError' ? 'HTTP_TIMEOUT' : 'HTTP_FETCH_FAILED', 'Metro probe request failed.');
  }
  requireProbeActive(signal);
  if (response.status !== 200 || response.redirected || !response.body) {
    deny('HTTP_RESPONSE_FAILED', 'Metro source-map request failed.');
  }
  let size = 0;
  const chunks = [];
  try {
    for await (const chunk of response.body) {
      requireProbeActive(signal);
      size += chunk.length;
      if (size > limit) deny('HTTP_BODY_LIMIT', 'Metro response exceeds the safe limit.');
      chunks.push(chunk);
    }
  } catch (error) {
    requireProbeActive(signal);
    throw error;
  }
  requireProbeActive(signal);
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { deny('HTTP_JSON_INVALID', 'Metro response is not valid JSON.'); }
}

export function readGitSourceEvidence(root, sha, mergeBase) {
  if (!/^[0-9a-f]{40}$/.test(sha) || !/^[0-9a-f]{40}$/.test(mergeBase)) {
    throw Error('Invalid immutable source selection.');
  }
  const git = (...args) => execFileSync('git', args, {
    cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
    timeout: 30000, maxBuffer: 16 * 1024 * 1024,
  });
  if (git('rev-parse', 'HEAD').trim() !== sha || git('status', '--porcelain=v1', '--untracked-files=normal').trim()) {
    throw Error('Selected source moved or became dirty.');
  }
  const files = git('ls-files', '-z', 'src').split('\0').filter(Boolean);
  const tracked = new Map(files.filter((f) => MODULE.test(f))
    .map((f) => [f, git('show', `HEAD:${f}`)]));
  const affected = new Set(git('diff', '--no-ext-diff', '--no-renames', '--name-only', '-z',
    mergeBase, sha, '--', 'src').split('\0').filter(Boolean));
  return { tracked, affected };
}

export async function readEventGitSourceEvidence(root, sha, mergeBase, checkpoint) {
  if (!/^[0-9a-f]{40}$/.test(sha) || !/^[0-9a-f]{40}$/.test(mergeBase)) {
    throw Error('Invalid immutable source selection.');
  }
  const git = async (...args) => (await runSettledPreviewCommand('git', args, { cwd: root, checkpoint })).toString('utf8');
  if ((await git('rev-parse', 'HEAD')).trim() !== sha ||
      (await git('status', '--porcelain=v1', '--untracked-files=normal')).trim()) {
    throw Error('Selected source moved or became dirty.');
  }
  const files = (await git('ls-files', '-z', 'src')).split('\0').filter(Boolean);
  const tracked = new Map();
  for (const file of files.filter(f => MODULE.test(f))) tracked.set(file, await git('show', `HEAD:${file}`));
  const affected = new Set((await git('diff', '--no-ext-diff', '--no-renames', '--name-only', '-z',
    mergeBase, sha, '--', 'src')).split('\0').filter(Boolean));
  return { tracked, affected };
}

export function requireServedExpoProject(manifest, expected = resolveExpoProject()) {
  const expo = manifest?.extra?.expoClient;
  if (expo?.owner !== expected.owner || expo?.slug !== expected.slug ||
      expo?.extra?.eas?.projectId !== expected.projectId ||
      manifest?.extra?.eas?.projectId !== expected.projectId ||
      expo?.updates?.url !== `https://u.expo.dev/${expected.projectId}`) {
    throw Error('Served Expo project identity changed.');
  }
}

export async function verifyServedSource(sha, platform, mergeBase, signal, checkpoint) {
  requireProbeActive(signal);
  if (!/^[0-9a-f]{40}$/.test(sha) || !/^[0-9a-f]{40}$/.test(mergeBase) || !['android', 'ios', 'all'].includes(platform)) {
    throw Error('Invalid immutable source selection.');
  }
  const git = (...args) => checkpoint
    ? runSettledPreviewCommand('git', args, { cwd: ROOT, checkpoint }).then(output => output.toString('utf8'))
    : execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  if ((await git('rev-parse', 'HEAD')).trim() !== sha ||
      (await git('status', '--porcelain=v1', '--untracked-files=normal')).trim()) {
    throw Error('Codespace source moved or became dirty.');
  }
  const expectedProject = resolveExpoProject();
  const { tracked, affected } = checkpoint
    ? await readEventGitSourceEvidence(ROOT, sha, mergeBase, checkpoint)
    : readGitSourceEvidence(ROOT, sha, mergeBase);
  requireProbeActive(signal);
  const outcomes = [];
  for (const p of platform === 'all' ? ['android', 'ios'] : [platform]) {
    let stage = 'LISTENER', shape = 'UNKNOWN';
    try {
      requireProbeActive(signal);
      const listener = await requirePreviewListener();
      requireProbeActive(signal);
      const { port } = listener;
      stage = 'MANIFEST';
      const manifest = await readBounded(`http://127.0.0.1:${port}/`, 65536, { 'expo-platform': p }, port, signal);
      requireServedExpoProject(manifest, expectedProject);
      stage = 'LISTENER_AFTER_MANIFEST';
      await requirePreviewListener(listener);
      requireProbeActive(signal);
      stage = 'BUNDLE_URL';
      const url = metroMapUrl(manifest, p, port);
      stage = 'SOURCE_MAP';
      const map = await readBounded(url, LIMIT, {}, port, signal);
      requireProbeActive(signal);
      shape = sourceMapShape(map);
      stage = 'SOURCE_CONTENT';
      const evidence = verifyPreviewSourceMap(map, tracked, affected, p);
      stage = 'LISTENER_AFTER_MAP';
      await requirePreviewListener(listener);
      requireProbeActive(signal);
      outcomes.push({ platform: p, status: 'PASS', shape, ...evidence });
    } catch (error) {
      requireProbeActive(signal);
      const reason = error instanceof SourceProbeError ? error.code : 'STAGE_FAILED';
      outcomes.push({ platform: p, status: 'FAILED', stage, reason, shape });
    }
  }
  if ((await git('rev-parse', 'HEAD')).trim() !== sha ||
      (await git('status', '--porcelain=v1', '--untracked-files=normal')).trim()) {
    throw Error('Codespace source changed during verification.');
  }
  requireProbeActive(signal);
  for (const result of outcomes) {
    if (result.status === 'PASS') {
      console.log(`Metro ${result.platform}: PASS (${result.count} app modules verified; ${result.affectedCount} affected; map=${result.shape}).`);
    } else {
      console.log(`Metro ${result.platform}: FAILED (stage=${result.stage}; reason=${result.reason}; map=${result.shape}; source counts unavailable).`);
    }
  }
  if (outcomes.some(({ status }) => status !== 'PASS')) throw Error('ACTIVE_SOURCE_PROBE_FAILED');
  return outcomes;
}

if (process.argv[1] === '-' && !import.meta.url.startsWith('data:')) {
  verifyServedSource(...process.argv.slice(3)).catch(() => { console.error('Metro source verification failed closed.'); process.exitCode = 1; });
}
