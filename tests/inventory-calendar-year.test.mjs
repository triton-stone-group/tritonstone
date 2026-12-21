import test from 'node:test';
import assert from 'node:assert/strict';
import {inventoryCalendarYears} from '../inventory/dashboard.mjs';

const jan1 = new Date(2027,0,1);
const nov30 = new Date(2027,10,30,23,59,59);
const dec1 = new Date(2027,11,1);

test('the regular calendar defaults to 2027 across New Year without showing 2028', () => {
  const dec31 = new Date(2026,11,31,23,59,59);
  assert.deepEqual(inventoryCalendarYears('',dec31), {min:2022,max:2027,selected:2027});
  assert.deepEqual(inventoryCalendarYears('',jan1), {min:2022,max:2027,selected:2027});
});

test('the regular calendar first offers next year in December without changing its default', () => {
  assert.deepEqual(inventoryCalendarYears('',nov30), {min:2022,max:2027,selected:2027});
  assert.deepEqual(inventoryCalendarYears('',dec1), {min:2022,max:2028,selected:2027});
});

test('Admin Center can select 2028 early without changing its default', () => {
  assert.deepEqual(inventoryCalendarYears('',jan1,true), {min:2022,max:2028,selected:2027});
  assert.equal(inventoryCalendarYears('?invYear=2028',jan1,true).selected,2028);
});

test('regular calendar links honor the same visibility window as the dropdown', () => {
  for (const year of [2022,2026,2027]) {
    assert.equal(inventoryCalendarYears('?invYear='+year,jan1).selected,year);
  }
  assert.equal(inventoryCalendarYears('?invYear=2028',nov30).selected,2027);
  assert.equal(inventoryCalendarYears('?invYear=2028',dec1).selected,2028);
});

test('invalid or unsupported explicit years fall back to the active year', () => {
  for (const value of ['', 'nope', '2027.5', '2021', '2029']) {
    assert.equal(inventoryCalendarYears('?invYear='+value,dec1).selected,2027);
  }
});

test('the December window repeats in later years', () => {
  assert.deepEqual(inventoryCalendarYears('',new Date(2028,0,1)), {min:2022,max:2028,selected:2028});
  assert.deepEqual(inventoryCalendarYears('',new Date(2028,11,1)), {min:2022,max:2029,selected:2028});
});
