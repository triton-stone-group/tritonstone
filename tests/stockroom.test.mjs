import test from 'node:test';
import assert from 'node:assert/strict';
import {STOCKROOM,READY,AWAITING,inStockroom,isStockroomReady,stockroomChanges,stockroomSummary} from '../devices/stockroom.mjs';
import {makeAssetEvent,unavailableLifecycle} from '../devices/asset-audit.mjs';
import {normalizedAssetEvent} from '../shared-asset-audit.mjs';
const admin={admin:true},record={person:'Former employee',location:'VA RDC',status:'In service'};
test('stockroom intake is not automatically ready; no fabricated shelf or bin',()=>{
 const changes=stockroomChanges(record,{person:STOCKROOM},admin);
 assert.equal(changes.status,AWAITING);assert.equal(changes.cellularStatus,'Pending verification');
 assert.equal(changes.storageShelf,undefined);assert.equal(unavailableLifecycle({...record,...changes}),true);
});
test('explicit readiness and real branch required',()=>{
 const device={...record,...stockroomChanges(record,{person:STOCKROOM,status:READY},admin)};
 assert.equal(inStockroom(device),true);assert.equal(isStockroomReady(device),true);
 assert.throws(()=>stockroomChanges({...record,location:''},{person:STOCKROOM,status:READY},admin),/branch/);
 assert.throws(()=>stockroomChanges(record,{status:READY},admin),/IT Stockroom/);
});
test('checkout clears physical storage and prevents ready status from following employee',()=>{
 const current={person:STOCKROOM,status:READY,location:'VA RDC',storageShelf:'A',storageBin:'2'};
 const changes=stockroomChanges(current,{person:'New employee'},admin);
 assert.deepEqual(changes,{person:'New employee',status:'Reserved',storageShelf:'',storageBin:''});
 assert.equal(inStockroom({...current,...changes}),false);
 assert.throws(()=>stockroomChanges(current,{person:'New employee'}),/administrator/);
});
test('summary separates explicitly ready, pending, repair and other',()=>{
 const base={person:STOCKROOM,location:'VA RDC'};
 const summary=stockroomSummary([{...base,status:READY},{...base,status:AWAITING},{...base,status:'Under repair'},{...base,status:'Reserved'},{person:'Employee',status:READY}]);
 assert.deepEqual([summary.items.length,summary.ready.length,summary.pending.length,summary.repair.length,summary.other.length],[4,1,1,1,1]);
});
test('stockroom changes preserve audit field labels and are accepted by shared journal',()=>{
 const at='2026-12-29T20:00:00Z',id='11111111-1111-4111-8111-111111111111',key='serial=fixture';
 const detail=makeAssetEvent({...record,key},{person:STOCKROOM,status:READY,storageShelf:'A',storageBin:'2',cellularStatus:'Pending verification'},'Verified restore','Fixture',at,id);
 const normalized=normalizedAssetEvent({version:1,id,module:'Asset Management',method:'POST',action:'Append workbook rows',phase:'started',reason:'Verified restore',assetDetail:{...detail,key}});
 assert.deepEqual(normalized.assetDetail.fields.storageShelf,{before:'',after:'A'});
 assert.equal(normalized.assetDetail.fields.cellularStatus.after,'Pending verification');
});
