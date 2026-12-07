import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveDateChoiceGridLayout } from '../../src/features/accounts/date-choice-grid-layout';

test('normal font size permits eight columns only when eight 44dp targets and seven 4dp gaps fit', () => {
  const cases = [[320, 6], [331, 6], [332, 7], [379, 7], [380, 8], [381, 8], [500, 8], [1024, 8]];
  for (const [width, columns] of cases) {
    const result = resolveDateChoiceGridLayout(width!, 1);
    assert.equal(result.columns, columns, 'content width ' + width);
    assert.equal(result.minWidth, 44);
    assert.ok(typeof result.cellBasis === 'number' && result.cellBasis >= 44);
  }
  assert.deepEqual(resolveDateChoiceGridLayout(380, 1), { columns: 8, minWidth: 44, cellBasis: 44 });
  assert.equal(Math.ceil(31 / resolveDateChoiceGridLayout(380, 1).columns!), 4);
  assert.equal(Math.ceil(31 / resolveDateChoiceGridLayout(379, 1).columns!), 5);
});

test('font scaling reserves wider cells, invalid values fall back, and very narrow widths preserve the touch minimum', () => {
  assert.deepEqual(resolveDateChoiceGridLayout(380, 1.25), { columns: 6, minWidth: 55, cellBasis: 60 });
  assert.equal(resolveDateChoiceGridLayout(380, 2).columns, 4);
  assert.equal(resolveDateChoiceGridLayout(468, 1.25).columns, 8);
  assert.equal(resolveDateChoiceGridLayout(380, 0.8).minWidth, 44);
  assert.equal(resolveDateChoiceGridLayout(380, NaN).columns, 8);
  assert.deepEqual(resolveDateChoiceGridLayout(30, 1), { columns: 1, minWidth: 44, cellBasis: 44 });
  assert.deepEqual(resolveDateChoiceGridLayout(70, 3), { columns: 1, minWidth: 70, cellBasis: 70 });
  assert.deepEqual(resolveDateChoiceGridLayout(0, 1), { columns: null, minWidth: 44, cellBasis: '13%' });
  assert.deepEqual(resolveDateChoiceGridLayout(NaN, 1.25), { columns: null, minWidth: 55, cellBasis: '13%' });
});

test('computed integer basis fits the chosen row and cannot admit an extra cell', () => {
  for (const scale of [1, 1.1, 1.25, 1.5, 2, 3]) {
    for (let width = 44; width <= 1024; width++) {
      const { columns, minWidth, cellBasis } = resolveDateChoiceGridLayout(width + 0.5, scale);
      assert.ok(columns !== null && typeof cellBasis === 'number');
      assert.ok(columns >= 1 && columns <= 8);
      assert.ok(Number.isInteger(cellBasis) && cellBasis >= minWidth && minWidth >= 44);
      assert.ok(columns * cellBasis + (columns - 1) * 4 <= width);
      assert.ok((columns + 1) * cellBasis + columns * 4 > width + 0.5);
    }
  }
});
