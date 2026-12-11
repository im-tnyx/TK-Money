import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const read = (file) => readFileSync(path.join(process.cwd(), file), 'utf8');

test('shared Card owns clipped material, layout presets and optional non-interactive outline', () => {
  const card = read('src/shared/ui/card.tsx');
  const surface = read('src/shared/ui/surface-background.tsx');
  assert.match(card, /layout = 'rows', border = 'none'/);
  assert.match(card, /<View style=\{\[styles\.card, cardTokens\.layouts\[layout\]\]\}>\s*<SurfaceBackground \/>\s*\{children\}/);
  assert.match(card, /card: \{ borderRadius: cardTokens\.radius, overflow: 'hidden' \}/);
  assert.match(card, /colors\[resolveSurfaceChrome\(resolvedSurfaceStyle\)\.borderRole\]/);
  assert.match(card, /border === 'outline' && <View accessible=\{false\} pointerEvents="none"/);
  assert.match(card, /StyleSheet\.absoluteFill, styles\.outline, \{ borderColor \}/);
  assert.match(card, /outline: \{ borderRadius: cardTokens\.radius, borderWidth: StyleSheet\.hairlineWidth \}/);
  assert.doesNotMatch(card, /<Pressable|BlurView|useRouter|useHapticFeedback|AsyncStorage|useState\(|useEffect\(/);
  assert.equal((card.match(/<SurfaceBackground\b/g) ?? []).length, 1);
  assert.match(surface, /variant = 'card'/);
  assert.match(surface, /resolveSurfaceMaterial\(variant, resolvedSurfaceStyle, glassEffect, Platform\.OS,/);
  assert.match(surface, /pointerEvents="none"/);
});

test('existing row containers reuse Card; only the final Credit Card calculated section is wrapped', () => {
  const more = read('src/features/settings/more-screen.tsx');
  const settings = read('src/features/settings/app-settings-screen.tsx');
  const credit = read('src/features/accounts/credit-card-fields.tsx');
  const groups = read('src/features/accounts/account-groups-screen.tsx');
  const sub = read('src/features/currency/sub-currency-screen.tsx');
  const display = read('src/features/currency/currency-display-settings.tsx');
  const currency = read('src/features/currency/currency-ui.tsx');
  for (const source of [more, settings, groups, sub, display]) {
    assert.match(source, /import \{ Card \} from '\.\.\/\.\.\/shared\/ui\/card'/);
    assert.doesNotMatch(source, /<CurrencyCard|<SurfaceBackground|styles\.referenceCard|styles\.card\b/);
  }
  assert.equal((more.match(/<Card>/g) ?? []).length, 3);
  assert.match(settings, /<Card key=\{cardIndex\}>/);
  assert.match(settings, /<Card>\s*<SelectionRow label="Haptic feedback" accessibilityRole="switch"/);
  assert.match(credit, /import \{ Card \} from '\.\.\/\.\.\/shared\/ui\/card'/);
  assert.equal((credit.match(/<Card\b/g) ?? []).length, 1);
  assert.match(credit, /<Card layout="content" border="outline">/);
  assert.match(credit, /<\/Card>\s*<\/>;\s*\}/);
  assert.doesNotMatch(credit, /<SurfaceBackground\b|styles\.referenceCard/);
  assert.match(credit, /<AccountNameField label="Name" value=/);
  for (const source of [groups, sub]) {
    assert.match(source, /<SwipeDeleteRow[\s\S]*?<Card><SelectionRow[\s\S]*?<\/Card>\s*<\/SwipeDeleteRow>/);
  }
  assert.match(display, /<Card>/);
  assert.match(currency, /export \{ Card as CurrencyCard \} from '\.\.\/\.\.\/shared\/ui\/card'/);
  assert.doesNotMatch(currency, /function CurrencyCard|styles\.card\b|<SurfaceBackground/);
});
