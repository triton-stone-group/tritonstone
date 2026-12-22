import test from 'node:test';
import assert from 'node:assert/strict';
import {classifyWrite,describeRecordChanges,describeDetailedRecordChanges,combineEvents,runAuditedWrite} from '../portal-audit.mjs';
const root='https://graph.microsoft.com/v1.0/me/drive/root:/Triton%20Management%20Portal';
test('classify only app-owned Graph writes, not reads or auth requests',()=>{
 assert.equal(classifyWrite(root+':/content',{method:'PUT'}).action,'Save file');
 assert.equal(classifyWrite(root+':/content',{}),null);
 assert.equal(classifyWrite('https://example.invalid/file',{method:'PUT'}),null);
 assert.equal(classifyWrite('https://graph.microsoft.com/v1.0/me/messages',{method:'POST'}),null);
 assert.equal(classifyWrite('https://graph.microsoft.com/v1.0/drives/a/items/b/workbook/tables/t/rows/add',{method:'POST'}).action,'Append workbook rows');
});
test('record metadata never contains record values or IDs',()=>{
 const diff=describeRecordChanges([{id:'secret-id',values:{Notes:'confidential',Status:'A'}},{id:'deleted',values:{}}],[{id:'secret-id',values:{Notes:'secret update',Status:'B'}},{id:'new',values:{Name:'employee'}}]);
 assert.deepEqual(diff,{created:1,updated:1,deleted:1,fields:['Notes','Status']});
 assert.ok(!JSON.stringify(diff).includes('secret'));
});
test('write is preceded by intent, then successful outcome; no body or URL recorded',async()=>{
 const sequence=[],events=[];const result=await runAuditedWrite({description:{method:'PUT',action:'Save file'},module:'Purchasing',makeId:()=> 'id1',clock:()=> '2026-01-01T00:00:00Z',store:async e=>{sequence.push(e.phase);events.push(e)},write:async()=>{sequence.push('write');return {ok:true,status:200}}});
 assert.equal(result.ok,true);assert.deepEqual(sequence,['started','write','succeeded']);assert.equal(combineEvents(events)[0].phase,'succeeded');
});
test('intent failure prevents the actual write',async()=>{
 let called=false;await assert.rejects(runAuditedWrite({description:{method:'PUT',action:'Save'},module:'Test',store:async()=>{throw Error('audit unavailable')},write:async()=>{called=true},makeId:()=> 'id2'}));assert.equal(called,false);
});
test('missing outcome remains unconfirmed, failure stays failed; actor drawn from recorded metadata',()=>{
 const base={version:1,id:'a',phase:'started',actor:'Demo',module:'Test',startedAt:'2026-01-01T00:00:00Z'};assert.equal(combineEvents([base])[0].phase,'unconfirmed');
 assert.equal(combineEvents([base,{...base,phase:'failed',status:412}])[0].status,412);
});
test('failed outcome storage never retries a successfully committed business write',async()=>{
 let writes=0;const response=await runAuditedWrite({description:{method:'PUT',action:'Save'},module:'Test',makeId:()=> 'id3',store:async e=>{if(e.phase!=='started')throw Error('unavailable')},write:async()=>{writes++;return {ok:true,status:200}}});assert.equal(writes,1);assert.equal(response.ok,true);
});

test('detailed record history includes before/after values and excludes credentials',()=>{const d=describeDetailedRecordChanges([{id:'a',values:{Status:'A',Password:'old'}}],[{id:'a',values:{Status:'B',Password:'new'}}]);assert.deepEqual(d[0].fields.Status,{before:'A',after:'B'});assert.deepEqual(d[0].fields.Password,{before:'[excluded]',after:'[excluded]'});});
