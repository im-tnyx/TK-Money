import assert from 'node:assert/strict';
import test from 'node:test';

import { parseHapticFeedback } from '../../src/data/preferences/haptic-feedback-preference';

test('haptic feedback defaults on and restores the saved On/Off choice', () => {
  assert.equal(parseHapticFeedback(null), true);
  assert.equal(parseHapticFeedback('on'), true);
  assert.equal(parseHapticFeedback('off'), false);
  assert.equal(parseHapticFeedback('invalid'), true);
});
