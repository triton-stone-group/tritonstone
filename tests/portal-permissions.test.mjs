import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultGrants, normalizeGrants, grantedRoutes,availableGrants} from '../admin/permissions.mjs';
test('preserve legacy grants without giving protected functions to operators',()=>{
  assert.ok(defaultGrants('bbarnard@tritonstone.com').includes('asset:delta'));
  assert.ok(!defaultGrants('mthomas@tritonstone.com').includes('asset:delta'));
  assert.deepEqual(grantedRoutes(defaultGrants('mthomas@tritonstone.com')),['Asset Management','Device Inventory','Inventory','Employee Onboarding & Offboarding']);
  assert.deepEqual(grantedRoutes(normalizeGrants(['inventory'])),['Inventory']);
  assert.deepEqual(grantedRoutes(normalizeGrants(['asset:delta'])),['Asset Management','Device Inventory']);
});
test('permission manifest rejects unknown or administrative capabilities',()=>{
  for(const val of [[],['asset:financials'],['asset:automation'],['admin'],['inventory','inventory']])assert.throws(()=>normalizeGrants(val));
  assert.deepEqual(normalizeGrants([...availableGrants].reverse()),availableGrants);
});