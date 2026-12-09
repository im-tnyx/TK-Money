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
  assert.match(button, /typographyTokens\.button, size === 'xs' && typographyTokens\.secondary, fontStyle\('600'\)/);
  assert.equal((button.match(/<Pressable\b/g) ?? []).length, 1);
  assert.doesNotMatch(button, /useHapticFeedback|useRouter|AsyncStorage|fetch\(/);
});

test('Custom Group sheet uses reusable ghost and full-width filled actions without duplicating controller behavior', () => {
  const sheet = read('src/features/accounts/custom-group-sheet.tsx');
  assert.match(sheet, /import \{ Button \} from '\.\.\/\.\.\/shared\/ui\/button'/);
  const shell = read('src/shared/ui/bottom-sheet.tsx');
  assert.match(sheet, /dismissLabel="Cancel" dismissDisabled=\{disabled\} onDismiss=\{sheet\?\.onDismiss\}/);
  assert.match(sheet, /actionPresentation="ghost"/);
  assert.match(shell, /<Button label=\{dismissLabel\} accessibilityLabel=\{dismissAccessibilityLabel\} variant="ghost" size="md" width="auto" disabled=\{blocked\} onPress=\{pressDismiss\}/);
  assert.match(sheet, /variant="filled" tone=\{deleting \? 'destructive' : 'accent'\} size="md" width="full"/);
  assert.match(sheet, /disabled=\{disabled\} loading=\{sheet\.isSaving\} loadingLabel="Saving…" onPress=\{sheet\.onSave\}/);
  assert.equal((sheet.match(/<Pressable\b/g) ?? []).length, 0, 'Shared shell owns backdrop and header dismissal');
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
  assert.match(button, /pill: \{ borderRadius: buttonTokens\.radius \}/);
  assert.equal((button.match(/borderRadius:/g) ?? []).length, 1);
  assert.match(button, /gap: size === 'xs' \? buttonTokens\.compactContentGap : buttonTokens\.contentGap/);
  assert.match(button, /paddingVertical: circle \? 0 : size === 'xs' \? buttonTokens\.compactVerticalPadding : buttonTokens\.verticalPadding/);
  assert.match(button, /opacity: buttonTokens\.mutedOpacity/);
  assert.match(appearance, /Math\.max\(width, buttonTokens\.sizes\[size\]\.touchHeight\)/);
  assert.doesNotMatch(button, /props\.shape|shape\?:|surfaceShape|borderRadius:\s*\d/);
  assert.doesNotMatch(appearance, /export const buttonMetrics/);
});

test('compact standalone visual height is independent of its minimum pressable touch area', () => {
  const button = read('src/shared/ui/button.tsx');
  const tokens = read('src/shared/theme/tokens/components/button.ts');
  const nav = read('src/shared/theme/tokens/components/navigation.ts');
  assert.match(tokens, /xs: \{ visualHeight: size\.dp30, touchHeight: size\.dp44/);
  assert.match(tokens, /sm: \{ visualHeight: size\.dp36, touchHeight: size\.dp44/);
  assert.match(tokens, /md: \{ visualHeight: size\.dp40, touchHeight: size\.dp44/);
  assert.match(tokens, /lg: \{ visualHeight: size\.dp46, touchHeight: size\.dp46/);
  assert.match(button, /minHeight: metrics\.touchHeight, minWidth: metrics\.touchHeight/);
  assert.match(button, /minHeight: metrics\.visualHeight/);
  assert.match(button, /circle && \{ width: metrics\.visualHeight, height: metrics\.visualHeight, alignSelf: 'center' \}/);
  assert.match(button, /const width = circle \? metrics\.touchHeight/);
  assert.doesNotMatch(button, /hitSlop|maxHeight:/);
  assert.match(nav, /backButtonSize: buttonTokens\.toolbar\.visualSize/);
  assert.match(nav, /backIconSize: buttonTokens\.toolbar\.iconSize/);
});

test('compact leading icon buttons reduce only start padding and retain zero icon gap', () => {
  const button = read('src/shared/ui/button.tsx');
  const tokens = read('src/shared/theme/tokens/components/button.ts');
  assert.match(tokens, /compactLeadingPadding: size\.dp4/);
  assert.match(button, /paddingHorizontal: circle \|\| variant === 'ghost' \? 0 : metrics\.horizontalPadding/);
  assert.match(button, /paddingStart: size === 'xs' && !circle && variant !== 'ghost' && props\.icon && props\.iconPosition !== 'end'\s*\? buttonTokens\.compactLeadingPadding : undefined/);
  assert.match(button, /gap: size === 'xs' \? buttonTokens\.compactContentGap : buttonTokens\.contentGap/);
});

test('Bank Payment Mode and Custom Group primary sheet actions share compact medium geometry', ()=>{
  const bank = read('src/features/accounts/bank-payment-modes.tsx');
  const group = read('src/features/accounts/custom-group-sheet.tsx');
  const tokens = read('src/shared/theme/tokens/components/button.ts');
  const footer = bank.slice(bank.indexOf('export function BankModeFooter'), bank.indexOf('export function SavedBankPaymentModes'));
  assert.ok(footer.length > 0);
  assert.match(group, /variant="filled" tone=\{deleting \? 'destructive' : 'accent'\} size="md" width="full"/);
  assert.match(footer, /<Button label="Apply" accessibilityLabel="Apply Payment Mode" variant="filled" size="md" width="full" disabled=\{!canApply\} onPress=\{onApply\} \/>/);
  assert.match(tokens, /md: \{ visualHeight: size\.dp40, touchHeight: size\.dp44, horizontalPadding: spacing\.md/);
  assert.equal((footer.match(/<Button\b/g) ?? []).length, 1);
});
