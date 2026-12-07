import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveCivilCalendarGridLayout, resolveDateChoiceGridLayout, splitDateChoiceRows } from '../../src/features/accounts/date-choice-grid-layout';

test('eight columns fit at 316dp content, including common phone widths with 16dp side gutters', () => {
  const cases = [[235, 5], [236, 6], [275, 6], [276, 7], [315, 7], [316, 8], [328, 8], [343, 8], [358, 8], [380, 8], [500, 8], [1024, 8]];
  for (const [width, columns] of cases) {
    assert.deepEqual(resolveDateChoiceGridLayout(width!, 1), { columns, minWidth: 36 }, 'content width ' + width);
  }
  for (const screenWidth of [348, 360, 375, 390, 412, 430]) {
    assert.equal(resolveDateChoiceGridLayout(screenWidth - 32, 1).columns, 8);
  }
  assert.deepEqual(resolveDateChoiceGridLayout(0, 1), { columns: 8, minWidth: 36 });
});

test('modest font scaling reserves only the text allowance; larger type may use fewer columns', () => {
  for (const scale of [1, 1.1, 1.2, 1.25]) {
    for (const screenWidth of [360, 375, 390, 412]) {
      assert.equal(resolveDateChoiceGridLayout(screenWidth - 32, scale).columns, 8, screenWidth + ' at scale ' + scale);
    }
  }
  assert.deepEqual(resolveDateChoiceGridLayout(328, 1.25), { columns: 8, minWidth: 37 });
  assert.deepEqual(resolveDateChoiceGridLayout(380, 2), { columns: 6, minWidth: 54 });
  assert.deepEqual(resolveDateChoiceGridLayout(30, 1), { columns: 1, minWidth: 36 });
  assert.deepEqual(resolveDateChoiceGridLayout(70, 3), { columns: 1, minWidth: 70 });
  assert.deepEqual(resolveDateChoiceGridLayout(NaN, 1.25), { columns: 8, minWidth: 37 });
  assert.deepEqual(resolveDateChoiceGridLayout(328, 0.8), { columns: 8, minWidth: 36 });
  assert.deepEqual(resolveDateChoiceGridLayout(328, NaN), { columns: 8, minWidth: 36 });
});

test('explicit rows preserve all dates and guarantee four rows at eight columns', () => {
  for (const count of [28, 29, 30, 31]) {
    const choices = Array.from({ length: count }, (_, index) => index + 1);
    const rows = splitDateChoiceRows(choices, 8);
    assert.deepEqual(rows.map(row => row.length), [8, 8, 8, count - 24]);
    assert.deepEqual(rows.flat(), choices);
    assert.equal(splitDateChoiceRows(choices, 7).length, Math.ceil(count / 7));
  }
  assert.deepEqual(splitDateChoiceRows([], 8), []);
  assert.deepEqual(splitDateChoiceRows([1, 2, 3], 0), [[1], [2], [3]]);
});

test('measured layout admits the maximum available columns without exceeding the width budget', () => {
  for (const scale of [1, 1.1, 1.25, 1.5, 2, 3]) {
    for (let width = 36; width <= 1024; width++) {
      const { columns, minWidth } = resolveDateChoiceGridLayout(width + 0.5, scale);
      assert.ok(columns >= 1 && columns <= 8 && minWidth >= 36);
      assert.ok(columns * minWidth + (columns - 1) * 4 <= width);
      assert.ok(columns === 8 || (columns + 1) * minWidth + columns * 4 > width);
    }
  }
});

test('Month and Year share three columns by default; larger text can reduce period columns without shrinking labels', () => {
  for (const width of [316, 328, 343, 358, 380, 398]) {
    assert.equal(resolveDateChoiceGridLayout(width, 1, true).columns, 3);
    assert.equal(resolveDateChoiceGridLayout(width, 1.25, true).columns, 3);
  }
  assert.deepEqual(resolveDateChoiceGridLayout(0, 1, true), { columns: 3, minWidth: 56 });
  assert.equal(resolveDateChoiceGridLayout(220, 1, true).columns, 3);
  assert.equal(resolveDateChoiceGridLayout(328, 2, true).columns, 3);
  assert.equal(splitDateChoiceRows(Array.from({ length: 12 }, (_, i) => i + 1), 3).length, 4);
  assert.equal(resolveDateChoiceGridLayout(328, 1).columns, 8);
});

test('civil Date, Month and Year reserve four matching rows at ordinary widths and keep recurring grids independent', () => {
  for (const width of [0, 316, 328, 358, 380]) {
    const common = resolveCivilCalendarGridLayout(width, 1);
    assert.deepEqual(common, { rows: 4, minRowHeight: 40 });
    assert.equal(common.rows * common.minRowHeight + (common.rows - 1) * 4, 172);
    for (const [count, period] of [[28, false], [29, false], [30, false], [31, false], [12, true], [3, true]] as const) {
      const choices = Array.from({ length: count }, (_, i) => i + 1);
      const { columns } = resolveDateChoiceGridLayout(width, 1, period);
      const rows = splitDateChoiceRows(choices, columns, common.rows);
      assert.equal(rows.length, 4);
      assert.deepEqual(rows.flat(), choices);
    }
  }
  assert.equal(splitDateChoiceRows(Array.from({ length: 28 }, (_, i) => i + 1), 7).length, 4);
});

test('shared civil row budget prevents short-month and partial-year page clipping at responsive widths', () => {
  for (const [width, scale] of [[276, 1], [235, 1], [328, 2], [220, 3], [80, 3]] as const) {
    const common = resolveCivilCalendarGridLayout(width, scale);
    const days = resolveDateChoiceGridLayout(width, scale).columns;
    const periods = resolveDateChoiceGridLayout(width, scale, true).columns;
    assert.equal(common.rows, Math.max(Math.ceil(31 / days), Math.ceil(12 / periods)));
    for (const [count, columns] of [[28, days], [31, days], [12, periods], [3, periods]] as const) {
      const choices = Array.from({ length: count }, (_, i) => i + 1);
      const rows = splitDateChoiceRows(choices, columns, common.rows);
      assert.equal(rows.length, common.rows);
      assert.deepEqual(rows.flat(), choices);
    }
    assert.ok(common.minRowHeight >= 40);
  }
  assert.deepEqual(resolveCivilCalendarGridLayout(276, 1), { rows: 5, minRowHeight: 40 });
  assert.deepEqual(resolveCivilCalendarGridLayout(328, 2), { rows: 7, minRowHeight: 50 });
  assert.deepEqual(splitDateChoiceRows([1, 2, 3], 3, 4), [[1, 2, 3], [], [], []]);
});
