import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizedAssetEvent,parseSharedListItem,sharedAssetJournal} from '../shared-asset-audit.mjs';
const a='11111111-1111-4111-8111-111111111111',b='22222222-2222-4222-8222-222222222222',id='33333333-3333-4333-8333-333333333333',assetId='44444444-4444-4444-8444-444444444444',at='2026-01-01T14:00:00Z';
const config={siteId:'tritonstonela.sharepoint.com,'+a+','+b,listId:id};
const intent={version:1,id,module:'Asset Management',method:'POST',action:'Append workbook rows',phase:'started',reason:'Fictional reassignment',actor:'Falsified name',startedAt:'2000-01-01',assetDetail:{id:assetId,key:'serial=test',asset:'DEMO-1',action:'Assignment change',at:'2026-01-01T13:59:00Z',actor:'Falsified name',note:'Wrong note',fields:{person:{before:'Example A',after:'Example B'}}}};
const listItem=(actorOid=a,phase='started')=>({id:'1',createdBy:{user:{id:actorOid,displayName:'Verified QA editor'}},createdDateTime:at,fields:{Title:a+'-'+id+'-'+(phase==='started'?'started':'outcome'),AuditPayload:JSON.stringify({...intent,phase,...(phase==='succeeded'?{status:200}:{})})}});
test('normalizes exact device field differences and reason while excluding client actor and server time claims',()=>{
 const e=normalizedAssetEvent(intent);assert.equal(e.actor,undefined);assert.equal(e.startedAt,undefined);assert.equal(e.assetDetail.actor,undefined);assert.equal(e.assetDetail.note,'Fictional reassignment');assert.deepEqual(e.assetDetail.fields.person,{before:'Example A',after:'Example B'});
 for(const bad of [{reason:''},{module:'HR video'},{assetDetail:{...intent.assetDetail,fields:{password:{before:'x',after:'y'}}}},{phase:'succeeded',status:500}])assert.throws(()=>normalizedAssetEvent({...intent,...bad}));
});
test('Microsoft creator and created time take precedence; actor spoofed title is rejected',()=>{
 const e=parseSharedListItem(listItem());assert.equal(e.actor,'Verified QA editor');assert.equal(e.actorId,a);assert.equal(e.at,at);assert.equal(e.id,a+'-'+id);
 assert.throws(()=>parseSharedListItem(listItem(b)),/creator/);
 assert.throws(()=>parseSharedListItem({...listItem(),createdBy:{}}),/authenticated creator/);
});
test('only POST creates an item; verified creator must match signed-in AD object ID',async()=>{
 const calls=[],j=sharedAssetJournal(config,async(url,init)=>{calls.push([url,init]);return new Response(JSON.stringify(listItem()),{status:201});});
 await j.append('fixture-token',intent,a);
 assert.equal(calls[0][1].method,'POST');assert.equal(calls[0][1].redirect,'error');
 const payload=JSON.parse(calls[0][1].body);assert.equal(payload.fields.Title,a+'-'+id+'-started');assert.equal(JSON.parse(payload.fields.AuditPayload).actor,undefined);
 await assert.rejects(j.append('fixture-token',intent,b),/different creator/);
 const denied=sharedAssetJournal(config,async()=>new Response('{}',{status:403}));await assert.rejects(denied.append('fixture-token',intent,a),/not confirmed/);
});
test('read supports verified pagination and marks malformed audit entries incomplete',async()=>{
 let calls=0;
 const j=sharedAssetJournal(config,async(url)=>{calls++;return new Response(JSON.stringify(calls===1?{value:[listItem(),listItem(b)],'@odata.nextLink':url.split('?')[0]+'?$skiptoken=fixture'}:{value:[listItem(a,'succeeded')]}));});
 const {events,skipped}=await j.read('fixture-token');assert.equal(events.length,2);assert.equal(skipped,1);assert.equal(events[0].actorId,events[1].actorId);assert.equal(events[0].id,events[1].id);
});
test('reads reject cross-origin redirects and expired sessions without sending bearer token',async()=>{
 let calls=0;const j=sharedAssetJournal(config,async()=>{calls++;return new Response(JSON.stringify({value:[],'@odata.nextLink':'https://unapproved.invalid/audit'}));});
 await assert.rejects(j.read('fixture-token'),/Unexpected shared audit destination/);assert.equal(calls,1);
 await assert.rejects(j.read('fixture-token',{checkSession:()=>false}),/sign-in changed/);assert.equal(calls,1);
 assert.throws(()=>sharedAssetJournal({...config,siteId:'invalid'},fetch),/not configured/);
});
