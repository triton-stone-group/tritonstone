import test from 'node:test';
import assert from 'node:assert/strict';
import {inventoryCalendarYears} from '../inventory/dashboard.mjs';

test('the 2027 schedule stays the default over New Year while 2028 becomes selectable', () => {
  const dec31 = new Date(2026,11,31,23,59,59);
  const jan1 = new Date(2027,0,1);
  assert.deepEqual(inventoryCalendarYears('', dec31.getFullYear()), {min:2022,max:2027,selected:2027});
  assert.deepEqual(inventoryCalendarYears('', jan1.getFullYear()), {min:2022,max:2028,selected:2027});
});

test('explicit historical, current, and next-year links are preserved', () => {
  for (const year of [2022,2026,2027,2028]) {
    assert.equal(inventoryCalendarYears('?invYear='+year,2027).selected,year);
  }
});

test('invalid or unsupported explicit years fall back to the active year', () => {
  for (const value of ['', 'nope', '2027.5', '2021', '2029']) {
    assert.equal(inventoryCalendarYears('?invYear='+value,2027).selected,2027);
  }
});

test('later years use the current year and keep next year selectable', () => {
  assert.deepEqual(inventoryCalendarYears('',2028), {min:2022,max:2029,selected:2028});
});
