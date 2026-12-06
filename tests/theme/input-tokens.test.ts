import assert from 'node:assert/strict';
import test from 'node:test';
import { size } from '../../src/shared/theme/primitives';
import { cardTokens, inputTokens, radius, spacing } from '../../src/shared/theme/tokens';
import { fontSize, fontWeight } from '../../src/shared/theme/tokens/typography/scales';

test('shared input geometry preserves padding and uses the same radius as Card for both outlines', () => {
  assert.deepEqual(inputTokens.plain, { minHeight: 46, paddingHorizontal: 0, paddingVertical: 8 });
  assert.deepEqual(inputTokens.outline, { minHeight: 48, paddingHorizontal: 12, borderWidth: 1, borderRadius: 24 });
  assert.deepEqual(inputTokens.softOutline, { minHeight: 48, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 24 });
  assert.equal(inputTokens.plain.minHeight, size.dp46);
  assert.equal(inputTokens.outline.minHeight, size.dp48);
  assert.equal(inputTokens.outline.borderWidth, size.dp1);
  assert.equal(inputTokens.outline.borderRadius, radius.xl);
  assert.equal(inputTokens.outline.borderRadius, cardTokens.radius);
  assert.equal(inputTokens.softOutline.borderRadius, cardTokens.radius);
  assert.equal(inputTokens.softOutline.borderRadius, radius.xl);
  assert.equal(inputTokens.plain.paddingVertical, spacing.sm);
  assert.equal(inputTokens.outline.paddingHorizontal, spacing.md);
  // Do not accidentally override native vertical padding in the Bank editor.
  assert.equal('paddingVertical' in inputTokens.outline, false);
  for (const geometry of [inputTokens.plain, inputTokens.outline, inputTokens.softOutline]) {
    assert.equal('maxHeight' in geometry, false);
    assert.equal('height' in geometry, false);
  }
});

test('reference input typography is independent of normal body and amount roles', () => {
  assert.deepEqual(inputTokens.displayName, { fontSize: 24, fontWeight: '600' });
  assert.deepEqual(inputTokens.displayAmount, { fontSize: 24, fontWeight: '400' });
  assert.equal(inputTokens.displayAmount.fontSize, fontSize.sp24);
  assert.equal(inputTokens.displayName.fontWeight, fontWeight.w600);
  assert.equal(inputTokens.displayAmount.fontWeight, fontWeight.w400);
});
