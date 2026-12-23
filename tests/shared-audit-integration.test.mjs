import test from 'node:test';
import assert from 'node:assert/strict';
const oid='11111111-1111-4111-8111-111111111111',site='22222222-2222-4222-8222-222222222222',web='33333333-3333-4333-8333-333333333333',list='44444444-4444-4444-8444-444444444444';
const config={siteId:'tritonstonela.sharepoint.com,'+site+','+web,listId:list};
const calls=[],destination='https://graph.microsoft.com/v1.0/drives/fictional/items/fictional/workbook/tables/AssetTest/rows/add';
let deny=false,changeSession=false,session;
const fake=async(url,init)=>{
 let u=String(url);calls.push([u,init]);if(u.includes('/lists/')){
  if(deny)return new Response('{}',{status:403});
  const fields=JSON.parse(init.body).fields;
  if(changeSession)session={...session,id:'different'};
  return new Response(JSON.stringify({id:'1',createdBy:{user:{id:oid,displayName:'Fictional tester'}},createdDateTime:'2026-01-01T10:00:00Z',fields}),{status:201});
 }
 if(u===destination)return new Response('{}',{status:200});
 throw Error('Unexpected request in fixture: '+u);
};
globalThis.fetch=fake;
const {configureAudit,makeAuditedFetch,combineEvents}=await import('../portal-audit.mjs');
const setContext=()=>{session={id:'fixture',privatePilot:true,isOwner:false,sharedList:config,actorOid:oid,getSharedToken:async()=>'fixture-token',getReason:async()=>'Fictional transfer'};configureAudit(()=>session);calls.length=0;deny=false;changeSession=false;};
test('shared audit intent must be accepted before the device write; outcome is appended after',async()=>{
 setContext();const req=makeAuditedFetch('Asset Management',{reason:'Fictional transfer'});
 const result=await req(destination,{method:'POST'});assert.equal(result.status,200);assert.equal(calls.length,3);
 assert.ok(calls[0][0].includes('/lists/'));assert.equal(calls[1][0],destination);assert.ok(calls[2][0].includes('/lists/'));
 assert.equal(JSON.parse(JSON.parse(calls[0][1].body).fields.AuditPayload).phase,'started');
 assert.equal(JSON.parse(JSON.parse(calls[2][1].body).fields.AuditPayload).phase,'succeeded');
});
test('denied audit intent means no equipment update; nonasset operations remain owner-gated',async()=>{
 setContext();deny=true;await assert.rejects(makeAuditedFetch('Asset Management',{reason:'test'})(destination,{method:'POST'}),/not confirmed/);assert.equal(calls.length,1);
 calls.length=0;await assert.rejects(makeAuditedFetch('Employee Onboarding')(destination,{method:'POST'}));assert.equal(calls.length,0);
});
test('account switch after append prevents the equipment write',async()=>{
 setContext();changeSession=true;await assert.rejects(makeAuditedFetch('Asset Management',{reason:'test'})(destination,{method:'POST'}),/sign-in changed/);assert.equal(calls.length,1);
});
test('no matches between an intent and inconsistent outcomes',()=>{
 const e={id:'fake',version:1,storage:'SharePoint',actorId:oid,module:'Asset Management',method:'POST',action:'Append workbook rows',reason:'test',phase:'started',at:'2026-01-01T10:00:00Z'};
 assert.equal(combineEvents([e,{...e,phase:'succeeded',reason:'different'}])[0].phase,'unconfirmed');
 assert.equal(combineEvents([{...e,phase:'succeeded'}])[0].phase,'unconfirmed');
 assert.equal(combineEvents([e,{...e,phase:'succeeded',status:200,at:'2026-01-01T10:00:01Z'}])[0].phase,'succeeded');
});

test('failed private target discovery does not fall back to a private write or asset change',async()=>{setContext();session={...session,sharedList:async()=>{throw Error('target unavailable')}};await assert.rejects(makeAuditedFetch('Asset Management',{reason:'Fictional transfer'})(destination,{method:'POST'}),/target unavailable/);assert.equal(calls.length,0);});
