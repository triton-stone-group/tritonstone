import test from 'node:test';
import assert from 'node:assert/strict';
import {AuditError,checkClaims,validateEvent,appendOperation,handleAppend} from '../audit-service/core.mjs';
const actor={oid:'11111111-1111-4111-8111-111111111111',name:'Fictional QA editor'};
const other={oid:'22222222-2222-4222-8222-222222222222',name:'Other QA'};
const id='33333333-3333-4333-8333-333333333333';
const intent={version:1,id,module:'Asset Management',method:'PUT',action:'Save file',phase:'started'};
function memory(){
 const files=new Map();
 return {files,async create(name,event){if(files.has(name))throw new AuditError(409,'duplicate');files.set(name,event)},async get(name){return files.get(name)||null}};
}
const at=()=> '2026-01-01T00:00:00Z';
test('validates approved tenant, portal client, scope and app role',()=>{
 const config={tenant:'test-tenant',client:'test-client',scope:'Audit.Append',role:'PortalAudit.Editor'},claims={tid:config.tenant,azp:config.client,ver:'2.0',oid:actor.oid,name:actor.name,scp:config.scope,roles:[config.role]};
 assert.deepEqual(checkClaims(claims,config),actor);
 for(const bad of [{tid:'other'},{azp:'other'},{scp:'Audit.Read'},{roles:[]},{ver:'1.0'}])assert.throws(()=>checkClaims({...claims,...bad},config),/approved portal editor/);
});
test('writer accepts POST only and requires a validated bearer token',async()=>{
 let calls=0;const store=memory(),verify=async()=>{calls++;return actor},readJson=async()=>intent;
 for(const method of ['GET','DELETE','PATCH','PUT'])assert.equal((await handleAppend({method,authorization:'Bearer mock',verify,store,readJson})).status,405);
 assert.equal((await handleAppend({method:'POST',authorization:'',verify,store,readJson})).status,401);
 assert.equal(calls,0);assert.equal(store.files.size,0);
 assert.equal((await handleAppend({method:'POST',authorization:'Bearer mock',verify,store,readJson,clock:at})).status,201);
 assert.equal(calls,1);
});
test('uses authenticated actor and server time; arbitrary fields and values are excluded',async()=>{
 const store=memory();await appendOperation({input:{...intent,actor:'Forged identity',startedAt:'fake',payload:'secret',recordChanges:{created:0,updated:1,deleted:0,fields:['Status','secret personal value']}},actor,store,clock:at});
 const [event]=store.files.values();assert.equal(event.actor,actor.name);assert.equal(event.startedAt,at());assert.deepEqual(event.recordChanges.fields,['Status']);assert.equal(event.payload,undefined);assert.equal(event.verifiedActor,true);
});
test('cannot overwrite intent or completed outcome and cannot complete another actor’s operation',async()=>{
 const store=memory();await appendOperation({input:intent,actor,store,clock:at});
 await assert.rejects(appendOperation({input:intent,actor,store,clock:at}),/duplicate/);
 const outcome={...intent,phase:'succeeded',status:200};
 await assert.rejects(appendOperation({input:outcome,actor:other,store,clock:at}),/matching/);
 await assert.rejects(appendOperation({input:{...outcome,module:'HR video'},actor,store,clock:at}),/matching/);
 await appendOperation({input:outcome,actor,store,clock:at});
 await assert.rejects(appendOperation({input:{...outcome,phase:'failed',status:400},actor,store,clock:at}),/duplicate/);
 assert.equal(store.files.size,2);
});
test('denies arbitrary module, malformed id, invalid status, unrecognized actions',()=>{
 for(const bad of [{module:'secret'},{id:'../../secret'},{phase:'succeeded',status:500},{action:'arbitrary'}])assert.throws(()=>validateEvent({...intent,...bad}),AuditError);
});
test('invalid authentication and storage failure never report success or return data',async()=>{
 const store=memory();let result=await handleAppend({method:'POST',authorization:'Bearer mock',verify:async()=>{throw new AuditError(401,'invalid')},readJson:async()=>intent,store});
 assert.equal(result.status,401);assert.equal(store.files.size,0);
 result=await handleAppend({method:'POST',authorization:'Bearer mock',verify:async()=>actor,readJson:async()=>intent,store:{create:async()=>{throw Error('private storage error')}}});
 assert.equal(result.status,503);assert.doesNotMatch(JSON.stringify(result),/private storage error/);
});
