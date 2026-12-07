import assert from 'node:assert/strict';
import test from 'node:test';
import { size } from '../../src/shared/theme/primitives';
import { cardTokens, inputTokens, radius, spacing, selectionBorder } from '../../src/shared/theme/tokens';
import { fontSize, fontWeight } from '../../src/shared/theme/tokens/typography/scales';

test('all input variants share the 46dp minimum height and one outline radius/stroke without implicit padding', () => {
  assert.deepEqual(Object.keys(inputTokens), ['plain', 'outline', 'padding', 'displayName', 'displayAmount']);
  assert.deepEqual(inputTokens.plain, { minHeight: 46 });
  assert.deepEqual(inputTokens.outline, { minHeight: 46, borderWidth: 0.5, borderRadius: 24 });
  assert.equal(inputTokens.plain.minHeight, size.dp46);
  assert.equal(inputTokens.outline.minHeight, size.dp46);
  assert.equal(inputTokens.outline.minHeight, inputTokens.plain.minHeight);
  assert.equal(inputTokens.outline.borderWidth, selectionBorder.unselected);
  assert.equal(inputTokens.outline.borderRadius, radius.xl);
  assert.equal(inputTokens.outline.borderRadius, cardTokens.radius);
  for (const geometry of [inputTokens.plain, inputTokens.outline]) {
    assert.equal('paddingHorizontal' in geometry, false);
    assert.equal('paddingVertical' in geometry, false);
    assert.equal('maxHeight' in geometry, false);
    assert.equal('height' in geometry, false);
  }
});

test('InputField padding is zero by default and inset is an explicit token preset', () => {
  assert.deepEqual(inputTokens.padding.none, { paddingHorizontal: 0, paddingVertical: 0 });
  assert.deepEqual(inputTokens.padding.inset, { paddingHorizontal: 12, paddingVertical: 8 });
  assert.equal(inputTokens.padding.inset.paddingHorizontal, spacing.md);
  assert.equal(inputTokens.padding.inset.paddingVertical, spacing.sm);
});

test('reference input typography is independent of normal body and amount roles', () => {
  assert.deepEqual(inputTokens.displayName, { fontSize: 24, fontWeight: '600' });
  assert.deepEqual(inputTokens.displayAmount, { fontSize: 24, fontWeight: '400' });
  assert.equal(inputTokens.displayAmount.fontSize, fontSize.sp24);
  assert.equal(inputTokens.displayName.fontWeight, fontWeight.w600);
  assert.equal(inputTokens.displayAmount.fontWeight, fontWeight.w400);
});
