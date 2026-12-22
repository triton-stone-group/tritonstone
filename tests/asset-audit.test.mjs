import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAssetEvent,readAssetEvents,assetRow,assetRowsSignature} from '../devices/asset-audit.mjs';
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
