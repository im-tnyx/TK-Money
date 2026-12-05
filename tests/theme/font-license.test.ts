import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { fontLicenseNotices } from '../../src/shared/theme/font-license-notices';

test('bundled notices exactly match the locked font packages', () => {
  for (const family of ['inter', 'manrope'] as const) {
    const packageNotice = readFileSync(`node_modules/@expo-google-fonts/${family}/LICENSE_FONT`, 'utf8');
    assert.equal(fontLicenseNotices[family], packageNotice);
    assert.match(packageNotice, /SIL OPEN FONT LICENSE Version 1\.1/);
    assert.match(packageNotice, /Copyright/);
  }
});
