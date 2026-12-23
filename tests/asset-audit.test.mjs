import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAssetEvent,readAssetEvents,assetRow,assetRowsSignature,unavailableLifecycle,currentLifecycleStatus,buildAssetHistory} from '../devices/asset-audit.mjs';
import {branchPosition,project} from '../devices/branch-map.mjs';
const record={key:'serial=abc',tag:'DEMO-001',location:'A',person:'Demo'};
const time='2026-12-22T18:00:00Z', actor='demo@example.invalid';
test('transfer and reason share one workbook row with exact prior and new values',()=>{
 const event=makeAssetEvent(record,{location:'B'},'Replacement at branch B',actor,time,'event1');
 assert.equal(event.action,'Location transfer');
 assert.deepEqual(event.fields.location,{before:'A',after:'B'});
 const row=assetRow(record.key,{location:'B'},event);
 assert.equal(JSON.parse(row[1]).location,'B');
 assert.deepEqual(readAssetEvents([[],row]),[{...event,key:record.key}]);
});
test('standalone notes are recorded with no changes to asset fields',()=>{
 const event=makeAssetEvent(record,{},'Inspected',actor,time,'event2');
 assert.equal(event.action,'Note added');assert.deepEqual(event.fields,{});
 assert.equal(readAssetEvents([[],assetRow(record.key,{},event)])[0].note,'Inspected');
});
test('empty or whitespace-only reason is rejected',()=>assert.throws(()=>makeAssetEvent(record,{location:'B'},'  ',actor,time,'event3'),/reason/));
test('legacy records do not fabricate history and write test rows are excluded',()=>{
 const rows=[[],['serial=abc','{"location":"A"}',time],['write-test:abc','{}',time]];
 const [event]=readAssetEvents(rows);
 assert.equal(event.actor,'Not recorded');assert.equal(event.fields.location.before,null);assert.equal(readAssetEvents(rows).length,1);
});
test('concurrent changes to another asset do not conflict but same asset does',()=>{
 const rows=[[],['serial=abc','{}',time]];
 assert.equal(assetRowsSignature(rows,record.key),assetRowsSignature([...rows,['other','{}',time]],record.key));
 assert.notEqual(assetRowsSignature(rows,record.key),assetRowsSignature([...rows,['serial=abc','{}',time]],record.key));
});
test('map prioritizes validated directory coordinates, explicitly labels city fallback, never invents unmapped positions',()=>{
 assert.deepEqual(branchPosition({Latitude:'35.1',Longitude:'-80.3',City:'Charlotte',State:'NC'}),{lat:35.1,lon:-80.3,approx:false});
 assert.equal(branchPosition({City:'Charlotte',State:'North Carolina'}).approx,true);
 assert.equal(branchPosition({Latitude:'',Longitude:'',City:'Unknown',State:'VA'}),null);
 assert.deepEqual(project(0,0,2),[512,512]);
});

test('all eight previously unmapped directory entries resolve to approximate city coordinates',()=>{
 const cities=[['Doraville','GA'],['West Chester','OH'],['Lenexa','KS'],['Loxley','AL'],['Portsmouth','VA'],['Portsmouth','VA'],['Glen Allen','VA'],['Shreveport','LA']];
 for(const [City,State] of cities){const p=branchPosition({City,State});assert.ok(p&&p.approx&&p.lat>18&&p.lat<72&&p.lon<-60,City);}
});

test('lifecycle status records the before/after and removes equipment from availability',()=>{
 const r={...record,status:'In inventory'};
 const e=makeAssetEvent(r,{status:'Retired / removed from circulation'},'Asset damaged beyond repair',actor,time,'status1');
 assert.equal(e.action,'Removed from circulation');
 assert.deepEqual(e.fields.status,{before:'In inventory',after:'Retired / removed from circulation'});
 assert.equal(unavailableLifecycle({...r,status:'Retired / removed from circulation'}),true);
 assert.equal(unavailableLifecycle(r),false);
 assert.equal(currentLifecycleStatus({sources:[{values:new Map([['status','Under repair']])}]}),'Under repair');
 assert.equal(unavailableLifecycle({status:'In inventory',sources:[{values:new Map([['status','Under repair']])}]}),false);
 assert.equal(currentLifecycleStatus({sources:[{values:new Map([['notes','retired in 2024']])}]}),'');
});
test('custody and status changes retain the same equipment key even after assignment changes',()=>{
 const r={...record,status:'In service'};
 const e1=makeAssetEvent(r,{person:'New Employee',location:'B'},'Reassignment',actor,time,'custody');
 const e2=makeAssetEvent({...r,person:'New Employee',location:'B'},{status:'Retired / removed from circulation'},'End of life',actor,'2026-12-23T01:00:00Z','retire');
 const current={...r,person:'New Employee',location:'B',status:'Retired / removed from circulation'};
 const saved=readAssetEvents([[],assetRow(r.key,{person:'New Employee',location:'B'},e1),assetRow(r.key,{status:current.status},e2)]);
 const other={...current,key:'serial=other',tag:'DEMO-002'};
 const groups=buildAssetHistory([current,other],saved);
 assert.equal(groups.length,1);
 assert.equal(groups[0].record.key,r.key);
 assert.deepEqual(groups[0].entries.map(e=>e.action),['Removed from circulation','Location transfer']);
 assert.equal(groups[0].entries[1].fields.person.before,'Demo');
});
