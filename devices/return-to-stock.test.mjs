import test from 'node:test';
import assert from 'node:assert/strict';
import {canReturnToStock,stockChecklist,stockReturnPlan,verifyStockReturnRows} from './return-to-stock.mjs';
import {makeAssetEvent,assetRow,readAssetEvents,unavailableLifecycle} from './asset-audit.mjs';
const r={key:'serial=fiction123',serial:'FICTION123',imei:'fictional',person:'Former User',location:'BRANCH',status:'In service',manufacturer:'Apple',category:'Phones',model:'iPhone 16 Pro Max'};
const locations=new Map([['STOCK','Stockroom']]);
const checked=Object.fromEntries(stockChecklist(r).map(([k])=>[k,true]));
const args={record:r,locations,location:'STOCK',checks:checked,notes:'Shelf A',available:true};
test('Apple return requires ABM and UEM checks',()=>{assert.ok(stockChecklist(r).some(([k])=>k==='abm'));assert.ok(stockChecklist(r).some(([k])=>k==='uem'));assert.throws(()=>stockReturnPlan({...args,checks:{...checked,uem:false}}),/Complete all/);});
test('returns an existing record to available and preserves past assignment in audit',()=>{const p=stockReturnPlan(args);assert.deepEqual(p.changes,{person:'',location:'STOCK',status:'In inventory'});assert.equal(unavailableLifecycle({...r,...p.changes}),false);assert.match(p.reason,/Former User/);const event=makeAssetEvent(r,p.changes,p.reason,'test-user','2026-12-29T00:00:00Z','test-event');const rows=[['Asset key','Changed fields','Saved at UTC'],assetRow(r.key,p.changes,event)];assert.equal(readAssetEvents(rows)[0].fields.person.before,'Former User');assert.equal(readAssetEvents(rows)[0].action,'Returned to inventory');assert.ok(verifyStockReturnRows(rows,r.key,event,p.changes));rows.push([r.key,JSON.stringify({status:'Reserved'}),'later']);assert.equal(verifyStockReturnRows(rows,r.key,event,p.changes),false);});
test('pending record is not available',()=>{const p=stockReturnPlan({...args,available:false,checks:{received:true,wiped:true}});assert.equal(p.changes.status,'Unavailable');assert.ok(unavailableLifecycle({...r,...p.changes}));assert.match(p.reason,/Pending: Workspace ONE/);});
test('invalid and conflicting assets blocked; stock location must be directory-backed',()=>{assert.equal(canReturnToStock({...r,key:'review:unknown'}),false);assert.equal(canReturnToStock({...r,status:'Lost'}),false);assert.throws(()=>stockReturnPlan({...args,location:'MISSING'}),/Choose the actual/);assert.throws(()=>stockReturnPlan({...args,checks:{...checked,received:false}}),/Confirm physical/);});
test('verifies exact audit event and effective fields',()=>{const p=stockReturnPlan(args);const event=makeAssetEvent(r,p.changes,p.reason,'test-user','2026-12-29T00:00:00Z','test-event');assert.equal(verifyStockReturnRows([[],[r.key,JSON.stringify(p.changes),event.at]],r.key,event,p.changes),false);});
test('non-Apple checklist uses management and condition; no fake ABM attestation',()=>{const checks=stockChecklist({...r,manufacturer:'Dell',category:'Computers',model:'Latitude'}).map(([key])=>key);assert.ok(checks.includes('management'));assert.ok(!checks.includes('abm'));});

test('guided control only enables available once all checks and location are confirmed',async()=>{
  class El {constructor(tag,txt=''){this.tag=tag;this.textContent=txt;this.children=[];this.events={};this.style={};this.value='';this.checked=false;this.disabled=false;}append(...items){this.children.push(...items);}setAttribute(){}addEventListener(name,fn){this.events[name]=fn;} }
  globalThis.Option=class {constructor(label,value){this.label=label;this.value=value;}};
  const {mountStockReturn}=await import('./return-to-stock.mjs');let saved=[];
  const panel=mountStockReturn({node:(tag,txt)=>new El(tag,txt),record:r,locations,onSave:async p=>saved.push(p),onCancel:()=>{}});
  const walk=(e)=>[e,...(e.children||[]).flatMap(walk)];const all=walk(panel),select=all.find(e=>e.tag==='select'),boxes=all.filter(e=>e.type==='checkbox'),available=all.find(e=>e.textContent==='Return to Stock — Available'),pending=all.find(e=>e.textContent==='Record pending verification');
  assert.ok(available.disabled&&pending.disabled);select.value='STOCK';select.events.change();boxes[0].checked=true;boxes[0].events.change();assert.ok(available.disabled);assert.equal(pending.disabled,false);
  for(const box of boxes){box.checked=true;box.events.change();}assert.equal(available.disabled,false);assert.equal(pending.disabled,true);await available.onclick();assert.equal(saved.length,1);assert.deepEqual(saved[0].changes,{person:'',location:'STOCK',status:'In inventory'});assert.ok(available.disabled);
});
