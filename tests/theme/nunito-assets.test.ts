import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const sourceBlobs = {
  'Nunito_200ExtraLight.ttf': '96711f9574ddd92eb70678bb40a2725632df71db',
  'Nunito_300Light.ttf': 'fb050fcf27fb8e32514c8a3133e47004adcbec69',
  'Nunito_400Regular.ttf': 'be80c3f04dd43c91a0b6bba392a9a34b7409842a',
  'Nunito_500Medium.ttf': 'a6993ebb18dfb1007cb5112512c23de183dc63d6',
  'Nunito_600SemiBold.ttf': '06f29ea7c5470dc8be1e301076b78a28c869994e',
  'Nunito_700Bold.ttf': '69096898f635ab346bbbdf239255246a54c38446',
} as const;

test('bundled Nunito faces match the inspected, pinned upstream font bytes', () => {
  for (const [file, sha] of Object.entries(sourceBlobs)) {
    const bytes = readFileSync(`src/shared/assets/fonts/nunito/${file}`);
    const actual = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
    assert.equal(actual, sha, file);
  }
});
