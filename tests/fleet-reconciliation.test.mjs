import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reconcileFleet} from '../devices/fleet-reconciliation.mjs';
test('counts each active asset once, never counts retired, regardless of source overlaps',()=>{
 const items=[{id:1},{id:2},{id:3},{id:4},{id:5,retired:true}];
 const f=(filter,match)=>({filter,match});
 const states={1:[f('positive'),f('positive'),f('positive')],2:[f('unmatched'),f('review'),f('na')],3:[f('unmatched'),f('unmatched'),f('na')],4:[f('negative'),f('review'),f('na')],5:[f('positive')]};
 const a=reconcileFleet(items,{isActive:r=>!r.retired,lookups:r=>states[r.id]});
 assert.equal(a.active,4);assert.equal(a.retired,1);
 assert.deepEqual(a.groups.matched.map(r=>r.id),[1,4]);assert.deepEqual(a.groups.review.map(r=>r.id),[2]);assert.deepEqual(a.groups.unmatched.map(r=>r.id),[3]);assert.deepEqual(a.sourceReview.map(r=>r.id),[2,4]);
});
test('an exact Intune pending match establishes identity but remains a review',()=>{
 const record={id:1};const {groups,sourceReview}=reconcileFleet([record],{isActive:()=>true,lookups:()=>[{filter:'review',match:{id:'fixture'}},{filter:'unmatched'},{filter:'na'}]});
 assert.deepEqual(groups.matched,[record]);assert.deepEqual(sourceReview,[record]);
});
