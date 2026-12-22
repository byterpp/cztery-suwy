import { test } from 'node:test';
import assert from 'node:assert/strict';
import { easter, isHoliday, isOpenDay } from '../src/calendar.js';

const ymd = (d) => [d.getFullYear(), d.getMonth() + 1, d.getDate()];

test('Easter Sunday', () => {
  assert.deepEqual(ymd(easter(2025)), [2025, 4, 20]);
  assert.deepEqual(ymd(easter(2026)), [2026, 4, 5]);
  assert.deepEqual(ymd(easter(2027)), [2027, 3, 28]);
});

test('fixed and movable Polish public holidays', () => {
  for (const [y, m, d] of [[2026, 12, 24], [2026, 12, 25], [2027, 1, 6], [2027, 3, 29], [2027, 5, 27], [2026, 11, 11]]) {
    assert.ok(isHoliday(new Date(y, m - 1, d, 12)), `${y}-${m}-${d}`);
  }
  assert.ok(!isHoliday(new Date(2026, 11, 23, 12)));
});

test('closed on Sundays, open on Saturdays', () => {
  assert.ok(!isOpenDay(new Date(2027, 0, 10)));
  assert.ok(isOpenDay(new Date(2027, 0, 9)));
});
