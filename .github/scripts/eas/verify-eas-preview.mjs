import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function verifyPreviewChannels(channels) {
  assert(Array.isArray(channels), 'Invalid channels response');
  const matches = channels.filter(c => c.name === 'tk-preview');
  assert.equal(matches.length, 1, 'Configure one tk-preview channel before OTA');
  const preview = matches[0];
  assert.equal(preview.isPaused, false, 'Preview channel is paused');
  const branches = preview.updateBranches.filter(b => b.name === 'tk-preview');
  assert.equal(branches.length, 1, 'Link tk-preview channel to tk-preview branch');
  const id = branches[0].id;
  assert(typeof id === 'string' && id.length > 0, 'Invalid branch ID');
  for (const channel of channels) {
    const mapping = JSON.parse(channel.branchMapping);
    assert.equal(mapping.version, 0);
    assert(Array.isArray(mapping.data) && mapping.data.every(entry => typeof entry.branchId === 'string'));
    if (channel === preview) assert.deepEqual(mapping.data, [{ branchId: id, branchMappingLogic: 'true' }]);
    else assert(!mapping.data.some(entry => entry.branchId === id), 'Another channel routes to preview; refusing OTA');
  }
}

export function verifyOtaBundle(dir, platform) {
  let bytes = 0, count = 0;
  const scan = path => {
    const stat = lstatSync(path);
    assert(!stat.isSymbolicLink(), 'OTA bundle cannot contain symlinks');
    if (stat.isDirectory()) for (const name of readdirSync(path)) scan(join(path, name));
    else { assert(stat.isFile(), 'Nonregular OTA file'); bytes += stat.size; count++; }
    assert(bytes <= 536870912 && count <= 10000, 'OTA bundle exceeds review limits');
  };
  scan(dir);
  const metadata = JSON.parse(readFileSync(join(dir, 'metadata.json'), 'utf8'));
  const platforms = platform === 'all' ? ['android', 'ios'] : [platform];
  assert(platforms.every(p => ['android', 'ios'].includes(p)));
  for (const p of platforms) {
    const files = metadata.fileMetadata?.[p];
    assert(files && typeof files.bundle === 'string' && Array.isArray(files.assets), 'Missing platform export');
    for (const path of [files.bundle, ...files.assets.map(a => a.path)]) {
      assert(typeof path === 'string' && path && !isAbsolute(path) && !path.includes('\\') && path.split('/').every(part => part && part !== '.' && part !== '..'), 'Unsafe OTA metadata path');
      assert(lstatSync(join(dir, path)).isFile(), 'Missing OTA asset');
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv[2] === 'bundle') verifyOtaBundle(process.argv[3], process.argv[4]);
    else if (process.argv[2] === 'channels') {
      const channels = [];
      for (let offset = 0; ; offset += 25) {
        const result = JSON.parse(execFileSync(process.argv[3], ['channel:list', '--json', '--limit', '25', '--offset', String(offset)], { encoding: 'utf8', timeout: 60000, stdio: ['ignore', 'pipe', 'pipe'] }));
        assert(Array.isArray(result.currentPage), 'Invalid channel pagination');
        channels.push(...result.currentPage);
        if (result.currentPage.length < 25) break;
        assert(offset < 10000, 'Channel pagination exceeds review limits');
      }
      verifyPreviewChannels(channels);
    } else throw Error('Expected bundle or channels check.');
    console.log('EAS preview boundary verified.');
  } catch { console.error('EAS preview boundary could not be verified. Inspect private Expo configuration.'); process.exitCode = 1; }
}
