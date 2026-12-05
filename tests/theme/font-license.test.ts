import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { fontLicenseNotices } from '../../src/shared/theme/font-license-notices';

test('bundled notices exactly match the locked Inter package and vendored Nunito asset', () => {
  const paths = {
    inter: 'node_modules/@expo-google-fonts/inter/LICENSE_FONT',
    nunito: 'src/shared/assets/fonts/nunito/LICENSE_FONT',
  } as const;
  for (const family of ['inter', 'nunito'] as const) {
    const notice = readFileSync(paths[family], 'utf8');
    assert.equal(fontLicenseNotices[family], notice);
    assert.match(notice, /SIL OPEN FONT LICENSE Version 1\.1/);
    assert.match(notice, /Copyright/);
  }
});
