import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

test('font recovery controls reuse a scoped centralized typography policy without changing selected preferences or layout tokens', () => {
  const read = path => readFileSync(path, 'utf8');
  const provider = read('src/shared/theme/theme-provider.tsx');
  assert.match(provider, /Font.loadAsync\(fontRegistration\(family, fontFamilySources\[family\], Platform.OS\)\)/);
  assert.match(provider, /FontPurposeContext = createContext<'app' \| 'recovery'>/);
  assert.match(provider, /fontPurpose === 'recovery'/);
  assert.match(provider, /fontStyle: \(weight: AppFontWeight\) => resolveFontStyle\('system', weight, true\)/);
  assert.match(read('src/features/settings/appearance-sheet.tsx'), /<FontRecoveryTypography active=\{group === 'font'\}><BottomSheet/);
  assert.match(read('src/features/settings/font-status-notice.tsx'), /<FontRecoveryTypography><FontStatusBody \/><\/FontRecoveryTypography>/);
  const options = read('src/features/settings/use-appearance-options.ts');
  assert.match(options, /optionStyle: fontStyle\('600'\)/);
  assert.doesNotMatch(options, /resolveFontStyle\(option|previewFonts/);
  assert.match(options, /void setFont\(option\)/);
});
