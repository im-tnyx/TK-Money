import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const read = (file) => readFileSync(path.join(process.cwd(), 'src/shared/theme', file), 'utf8');

test('theme entry points re-export canonical token declarations without redefining them', () => {
  const facade = read('tokens.ts');
  assert.match(facade, /export \{ themeColors, resolveThemeColors \} from '\.\/tokens\/semantic\/colors'/);
  assert.match(facade, /export \{ radius, spacing, layout, resolveSheetHorizontalPadding \} from '\.\/tokens\/foundation\/geometry'/);
  assert.match(facade, /export \{ buttonTokens \} from '\.\/tokens\/components\/button'/);
  assert.match(facade, /export \{ inputTokens \} from '\.\/tokens\/components\/input'/);
  assert.match(facade, /export \{ toggleTokens \} from '\.\/tokens\/components\/toggle'/);
  assert.match(facade, /export \{ sheetTokens \} from '\.\/tokens\/components\/sheet'/);
  assert.match(facade, /export \{ surfaceShape, cardTokens \} from '\.\/tokens\/components\/surface'/);
  assert.match(facade, /export \{ settingsRow, selectionRowTokens, swipeAction \} from '\.\/tokens\/components\/settings'/);
  assert.match(facade, /export \{ typographyTokens \} from '\.\/tokens\/typography\/roles'/);
  assert.doesNotMatch(facade, /export const |export function /);
  assert.match(read('primitives.ts'), /export \{ size, opacity \} from '\.\/tokens\/primitive\/values'/);
  assert.match(read('palette.ts'), /export \{ palette, accentPalette \} from '\.\/tokens\/foundation\/palette'/);
});

test('token families depend on lower-level owners rather than the public barrels or runtime theme', () => {
  for (const file of ['tokens/primitive/values.ts', 'tokens/foundation/palette.ts',
    'tokens/foundation/geometry.ts', 'tokens/semantic/colors.ts', 'tokens/typography/scales.ts',
    'tokens/typography/roles.ts', 'tokens/components/button.ts', 'tokens/components/input.ts', 'tokens/components/toggle.ts', 'tokens/components/surface.ts',
    'tokens/components/navigation.ts', 'tokens/components/settings.ts', 'tokens/components/sheet.ts', 'tokens/components/account-form.ts', 'tokens/components/amount-keypad.ts']) {
    const source = read(file);
    assert.doesNotMatch(source, /from ['"](?:[^'"]*theme-provider|\.\.\/\.\.\/(?:tokens|primitives|palette)|\.\.\/(?:tokens|primitives|palette))['"]/m,
      file + ' must not depend on runtime or root barrel');
    assert.doesNotMatch(source, /AsyncStorage|useAppTheme\(|useColorScheme\(|StyleSheet\.create/);
  }
  assert.match(read('tokens/components/button.ts'), /radius: radius\.full/);
  assert.match(read('tokens/foundation/geometry.ts'), /full: size\.dp999/);
  assert.match(read('tokens/components/navigation.ts'), /sidePadding: layout\.screenHorizontalPadding/);
  assert.doesNotMatch(read('tokens/semantic/colors.ts'), /['"]rgba\(/);
});

test('selection borders and icon roles have one semantic token owner', () => {
  const facade = read('tokens.ts');
  const geometry = read('tokens/foundation/geometry.ts');
  assert.match(facade, /export \{ selectionBorder, iconTokens \} from '\.\/tokens\/foundation\/geometry'/);
  assert.match(geometry, /export const selectionBorder = \{\s*unselected: 0\.5,\s*selected: size\.dp1,/);
  assert.match(geometry, /sheetRadio: size\.dp22/);
  assert.match(read('tokens/components/input.ts'), /borderWidth: selectionBorder\.unselected/);
  assert.match(read('tokens/components/account-form.ts'), /dayBorderWidth: selectionBorder\.unselected, selectedDayBorderWidth: selectionBorder\.selected/);
});
