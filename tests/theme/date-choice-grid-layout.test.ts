import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveDateChoiceGridLayout } from '../../src/features/accounts/date-choice-grid-layout';

test('eight compact columns fit at 316dp content, including common phone widths with 16dp side gutters', () => {
  const cases = [[235, 5], [236, 6], [275, 6], [276, 7], [315, 7], [316, 8], [328, 8], [343, 8], [358, 8], [380, 8], [500, 8], [1024, 8]];
  for (const [width, columns] of cases) {
    const result = resolveDateChoiceGridLayout(width!, 1);
    assert.equal(result.columns, columns, 'content width ' + width);
    assert.equal(result.minWidth, 36);
    assert.ok(typeof result.cellBasis === 'number' && result.cellBasis >= 36);
  }
  assert.deepEqual(resolveDateChoiceGridLayout(316, 1), { columns: 8, minWidth: 36, cellBasis: 36 });
  for (const screenWidth of [348, 360, 375, 390, 412, 430]) {
    const { columns } = resolveDateChoiceGridLayout(screenWidth - 32, 1);
    assert.equal(columns, 8, 'screen width with standard gutters ' + screenWidth);
    for (const days of [28, 29, 30, 31]) assert.equal(Math.ceil(days / columns!), 4);
  }
  assert.equal(Math.ceil(31 / resolveDateChoiceGridLayout(315, 1).columns!), 5);
});

test('font scaling widens cells without shrinking text; narrow widths preserve the compact minimum', () => {
  assert.deepEqual(resolveDateChoiceGridLayout(380, 1.25), { columns: 7, minWidth: 45, cellBasis: 50 });
  assert.equal(resolveDateChoiceGridLayout(380, 2).columns, 5);
  assert.equal(resolveDateChoiceGridLayout(388, 1.25).columns, 8);
  assert.equal(resolveDateChoiceGridLayout(328, 0.8).minWidth, 36);
  assert.equal(resolveDateChoiceGridLayout(328, NaN).columns, 8);
  assert.deepEqual(resolveDateChoiceGridLayout(30, 1), { columns: 1, minWidth: 36, cellBasis: 36 });
  assert.deepEqual(resolveDateChoiceGridLayout(70, 3), { columns: 1, minWidth: 70, cellBasis: 70 });
  assert.deepEqual(resolveDateChoiceGridLayout(0, 1), { columns: null, minWidth: 36, cellBasis: '13%' });
  assert.deepEqual(resolveDateChoiceGridLayout(NaN, 1.25), { columns: null, minWidth: 45, cellBasis: '13%' });
});

test('computed integer basis fits the chosen row and cannot admit an extra cell', () => {
  for (const scale of [1, 1.1, 1.25, 1.5, 2, 3]) {
    for (let width = 36; width <= 1024; width++) {
      const { columns, minWidth, cellBasis } = resolveDateChoiceGridLayout(width + 0.5, scale);
      assert.ok(columns !== null && typeof cellBasis === 'number');
      assert.ok(columns >= 1 && columns <= 8);
      assert.ok(Number.isInteger(cellBasis) && cellBasis >= minWidth && minWidth >= 36);
      assert.ok(columns * cellBasis + (columns - 1) * 4 <= width);
      assert.ok((columns + 1) * cellBasis + columns * 4 > width + 0.5);
    }
  }
});
