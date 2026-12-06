import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const read = (file) => readFileSync(path.join(process.cwd(), file), 'utf8');

test('shared Button owns semantic styling, width, accessible icon content and blocked presses', () => {
  const button = read('src/shared/ui/button.tsx');
  const appearance = read('src/shared/ui/button-appearance.ts');
  assert.match(appearance, /ButtonVariant = 'filled' \| 'outline' \| 'ghost'/);
  assert.match(appearance, /ButtonWidth = 'auto' \| 'full' \| number/);
  assert.match(button, /iconOnly: true; icon: ButtonIcon; accessibilityLabel: string/);
  assert.match(button, /const blocked = isButtonBlocked\(disabled, loading\)/);
  assert.match(button, /accessibilityState=\{\{ disabled: blocked, busy: loading \}\}/);
  assert.match(button, /disabled=\{blocked\}/);
  assert.match(button, /onPress=\{\(\) => \{ if \(!blocked\) onPress\(\); \}\}/);
  assert.match(button, /resolveButtonAppearance\(colors, isDark, variant, tone\)/);
  assert.match(button, /resolveButtonWidth\(props\.width \?\? 'auto', size\)/);
  assert.match(button, /typographyTokens\.button, fontStyle\('600'\)/);
  assert.equal((button.match(/<Pressable\b/g) ?? []).length, 1);
  assert.doesNotMatch(button, /useHapticFeedback|useRouter|AsyncStorage|fetch\(/);
});

test('Custom Group sheet uses reusable ghost and full-width outline actions without duplicating controller behavior', () => {
  const sheet = read('src/features/accounts/custom-group-sheet.tsx');
  assert.match(sheet, /import \{ Button \} from '\.\.\/\.\.\/shared\/ui\/button'/);
  assert.match(sheet, /<Button label="Cancel" variant="ghost" size="md" width="auto" disabled=\{disabled\} onPress=\{sheet\.onDismiss\}/);
  assert.match(sheet, /variant="outline" tone=\{deleting \? 'destructive' : 'accent'\} size="md" width="full"/);
  assert.match(sheet, /disabled=\{disabled\} loading=\{sheet\.isSaving\} loadingLabel="Saving…" onPress=\{sheet\.onSave\}/);
  assert.equal((sheet.match(/<Pressable\b/g) ?? []).length, 1, 'Backdrop dismissal is not a visual button');
  assert.doesNotMatch(sheet, /styles\.cancel|styles\.action|styles\.muted/);
});

test('all Button variants and widths consume the same tokenized pill radius with no caller override', () => {
  const button = read('src/shared/ui/button.tsx');
  const geometry = read('src/shared/theme/tokens/foundation/geometry.ts');
  const tokens = read('src/shared/theme/tokens/components/button.ts');
  const primitives = read('src/shared/theme/tokens/primitive/values.ts');
  const appearance = read('src/shared/ui/button-appearance.ts');
  assert.match(primitives, /dp999: 999/);
  assert.match(geometry, /export const radius = \{[\s\S]*?full: size\.dp999/);
  assert.match(tokens, /export const buttonTokens = \{\s*radius: radius\.full/);
  assert.match(button, /const metrics = buttonTokens\.sizes\[size\]/);
  assert.match(button, /borderRadius: buttonTokens\.radius,/);
  assert.equal((button.match(/borderRadius:/g) ?? []).length, 1);
  assert.match(button, /gap: buttonTokens\.contentGap/);
  assert.match(button, /paddingVertical: circle \? 0 : buttonTokens\.verticalPadding/);
  assert.match(button, /opacity: buttonTokens\.mutedOpacity/);
  assert.match(appearance, /Math\.max\(width, buttonTokens\.sizes\[size\]\.minHeight\)/);
  assert.doesNotMatch(button, /props\.shape|shape\?:|surfaceShape|borderRadius:\s*\d/);
  assert.doesNotMatch(appearance, /export const buttonMetrics/);
});
