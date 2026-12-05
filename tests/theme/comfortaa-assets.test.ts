import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const sourceBlobs = {
  'Comfortaa_300Light.ttf': '6748f45e63b19c282388ac73a47f81a4b6baf467',
  'Comfortaa_400Regular.ttf': '8f7d3f5485ea6aeb666b383dda3a8544f19b4523',
  'Comfortaa_500Medium.ttf': '42e85a0d14fa2fc8694e2e67a4de5df4ab398cad',
  'Comfortaa_600SemiBold.ttf': '5d34ded064c067b891d14bef52ea08f2fd605c1c',
  'Comfortaa_700Bold.ttf': '1e74fea2b0001e86f367bb16977c99727d3beff4',
} as const;

test('bundled Comfortaa faces match the inspected, pinned upstream font bytes', () => {
  for (const [file, sha] of Object.entries(sourceBlobs)) {
    const bytes = readFileSync(`src/shared/assets/fonts/comfortaa/${file}`);
    const actual = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
    assert.equal(actual, sha, file);
  }
});
