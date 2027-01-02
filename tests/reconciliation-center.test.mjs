import {test} from 'node:test';
import assert from 'node:assert/strict';
import {consolidateReconciliation,apiReviewCases,readApiDecisions} from '../devices/reconciliation-center.mjs';
const assets=[{id:'a',tag:'100',phone:'5550100001',title:'Device A'},{id:'b',tag:'200',phone:'5550100002',title:'Device B'},{id:'c',tag:'300',phone:'5550100002',title:'Device C'}];
test('same uniquely identified asset counted once across all sources; distinct findings remain visible',()=>{
 const q=consolidateReconciliation({assets,inventory:[{id:'i',assetId:'a',title:'Identity'}],wireless:[{id:'w',asset:'100',number:'5550100001',type:'Serial difference'},{id:'w2',asset:'100',number:'5550100001',type:'Usage'}],api:[{id:'p',assetId:'a',title:'Unconfirmed'}]});
 assert.equal(q.combined,1);assert.equal(q.raw,4);assert.equal(q.grouped,3);assert.equal(q.outstanding[0].findings.length,4);
});
test('closed saved decisions stay visible but only open work is counted',()=>{
 const q=consolidateReconciliation({assets,inventory:[{id:'i',assetId:'a'}],wireless:[{id:'w',asset:'100',number:'5550100001'}],inventoryDecisions:new Map([['i',{status:'No action needed',note:'Verified'}]]),wirelessDecisions:new Map([['w',{status:'Review later'}]])});
 assert.equal(q.combined,1);assert.equal(q.raw,1);assert.equal(q.all[0].findings[0].decision.note,'Verified');
});
test('ambiguous and conflicting identity stays separate; no matching by names',()=>{
 const q=consolidateReconciliation({assets,inventory:[{id:'i',assetId:'a'}],wireless:[{id:'w',asset:'100',number:'5550100002'},{id:'w2',asset:'200',number:'5550100001'},{id:'r',type:'Report date'}]});
 assert.equal(q.combined,4);assert.equal(q.raw,4);assert.equal(q.outstanding.filter(g=>g.id.startsWith('line|')).length,2);
});
test('duplicate source IDs do not duplicate work; an unrelated report issue stays independent',()=>{
 const q=consolidateReconciliation({assets,inventory:[{id:'i',assetId:'a'},{id:'i',assetId:'a'}],wireless:[{id:'r1',type:'Scope'},{id:'r2',type:'Timing'}]});
 assert.equal(q.raw,3);assert.equal(q.combined,3);
});
test('API fingerprints retain a decision for unchanged identity/status, reopen after changed evidence',()=>{
 const r={serial:'ABC',imei:'',model:'Example'};
 const values=[{filter:'unmatched',value:'No match'},{filter:'unmatched',value:'No match'},{filter:'na',value:'Not applicable'}];
 const make=(evidence,lookups=()=>values)=>apiReviewCases([r],{rowId:()=> 'a',lookups,evidence:()=>evidence});
 const before=make(['fixture']),again=make(['fixture']),after=make(['changed']);
 assert.equal(before[0].id,again[0].id);assert.notEqual(before[0].id,after[0].id);
 const decisions=readApiDecisions({schema:'triton-api-review-v1',decisions:[[before[0].id,{status:'No action needed',note:'Verified outside scope'}]]});
 assert.equal(consolidateReconciliation({assets,api:again,apiDecisions:decisions}).combined,0);
 assert.equal(consolidateReconciliation({assets,api:after,apiDecisions:decisions}).combined,1);
 assert.equal(make([],()=>[{filter:'positive',value:'Enrolled'},{filter:'unmatched',value:'No match'},{filter:'na',value:'Not applicable'}]).length,0);
 assert.throws(()=>readApiDecisions({schema:'triton-api-review-v1',decisions:[['a',{status:'No action needed',note:''}]]}));
});

test('duplicate records with a corroborated exact IMEI are one work item and preserve each source decision',()=>{
 const assets=[{id:'a',tag:'1323',serial:'ABC123',imei:'123456789012345',phone:'5550100001'},{id:'b',tag:'1323',serial:'ABC123',imei:'123456789012345',phone:'5550100001'},{id:'c',tag:'1108',serial:'ABC123',imei:'123456789012346'}];
 const inventory=assets.map(a=>({id:a.id,assetId:a.id}));
 const q=consolidateReconciliation({assets,inventory,wireless:[{id:'w',asset:'1323',number:'5550100001'}]});
 assert.equal(q.combined,2);assert.equal(q.raw,4);
 assert.deepEqual(q.outstanding[0].assetIds,['a','b']);
 assert.equal(q.outstanding[0].findings.length,3);
});
test('shared serial and tag with conflicting IMEIs remain separate; a missing-IMEI row cannot bridge the collision',()=>{
 const assets=[{id:'a',tag:'100',serial:'ABC123',imei:'123456789012345'},{id:'b',tag:'100',serial:'ABC123',imei:'123456789012346'},{id:'c',tag:'100',serial:'ABC123'}];
 const q=consolidateReconciliation({assets,inventory:assets.map(a=>({id:a.id,assetId:a.id}))});
 assert.equal(q.combined,3);
});
