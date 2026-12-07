import assert from 'node:assert/strict';
import test from 'node:test';
import { size } from '../../src/shared/theme/primitives';
import { cardTokens, layout, radius, surfaceShape } from '../../src/shared/theme/tokens';

test('Card uses the existing surface radius and exact row/content geometry', () => {
  assert.equal(cardTokens.radius, surfaceShape.cornerRadius);
  assert.equal(cardTokens.radius, radius.xl);
  assert.equal(cardTokens.radius, 24);
  assert.deepEqual(cardTokens.layouts.rows, { padding: 0, gap: 0 });
  assert.deepEqual(cardTokens.layouts.content, { padding: 16, gap: 24 });
  assert.equal(cardTokens.layouts.content.padding, layout.cardHorizontalPadding);
  assert.equal(cardTokens.layouts.content.gap, size.dp24);
});
