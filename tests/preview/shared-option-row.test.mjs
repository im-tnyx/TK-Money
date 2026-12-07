import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const read = file => readFileSync(path.join(process.cwd(), file), 'utf8');
test('sheet option rows use one governed material, geometry, role, radio and explicit feedback profiles', () => {
  const row = read('src/shared/ui/option-row.tsx');
  assert.equal((row.match(/<SurfaceBackground\b/g) ?? []).length, 1);
  assert.match(row, /accessibilityRole=\{action \? 'button' : 'radio'\}/);
  assert.match(row, /accessibilityState=\{action \? \{ disabled, busy \} : \{ checked: selected, disabled, busy \}\}/);
  assert.match(row, /disabled=\{disabled\} onPress=\{onPress\}/);
  assert.match(row, /!action && <SelectionControl selected=\{selected\}/);
  assert.match(row, /plain \? \(pressed \|\| disabled\) && styles\.plainMuted : pressed && \(preview \? styles\.previewPressed : styles\.emphasisPressed\)/);
  assert.match(row, /plainMuted: \{ opacity: settingsLayoutTokens\.optionMutedOpacity \}/);
  assert.match(row, /emphasisPressed: \{ opacity: selectionRowTokens\.dimOpacity \}/);
  assert.match(row, /previewPressed: \{ opacity: selectionRowTokens\.pressedOpacity \}/);
  assert.match(row, /fontFamily: fontPreview\.fontFamily, fontWeight: fontPreview\.fontWeight/);
  assert.doesNotMatch(row, /useState\(|useEffect\(|useHapticFeedback|useRouter|AsyncStorage|BlurView/);
  const views = [
    ['src/features/accounts/account-group-picker.tsx', 'plain'],
    ['src/features/currency/currency-option-sheet.tsx', 'emphasis'],
    ['src/features/settings/appearance-options.tsx', 'preview'],
  ];
  for (const [file, profile] of views) {
    const view = read(file);
    assert.match(view, new RegExp('<OptionRow[^>]*profile="' + profile + '"'));
    assert.doesNotMatch(view, /<SurfaceBackground\b|<SelectionControl\b/);
  }
});
