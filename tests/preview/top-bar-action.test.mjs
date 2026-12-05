import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

test('Main Currency Change uses a themed pill with the Back button height and border', () => {
  const root = process.cwd();
  const bar = readFileSync(path.join(root, 'src/shared/ui/top-bar.tsx'), 'utf8');
  const main = readFileSync(path.join(root, 'src/features/currency/main-currency-screen.tsx'), 'utf8');
  assert.match(main, /label: 'Change', accessibilityLabel: 'Change Main Currency', disabled, onPress: onChange/);
  assert.match(bar, /<View style=\{\[styles\.textPill, \{ borderColor: colors\.backButtonBorder \}\]\}>\s*<SurfaceBackground \/>\s*<Text numberOfLines=\{1\} adjustsFontSizeToFit/);
  assert.match(bar, /textPill: \{\s*width: '100%',\s*height: topBar\.backButtonSize,\s*borderRadius: topBar\.backButtonSize \/ 2,\s*borderWidth: StyleSheet\.hairlineWidth/);
  assert.match(bar, /rightButton: \{ flex: 1, justifyContent: 'center', alignItems: 'flex-end', paddingEnd: topBar\.sidePadding \}/);
  assert.match(bar, /styles\.actionLabel, \{ color: colors\.accent \}/);
});
