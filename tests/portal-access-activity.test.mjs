import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePortalAccessItem,summarizePortalActivity,sharedAssetJournal} from '../shared-asset-audit.mjs';
const oid='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',id='33333333-3333-4333-8333-333333333333';
const at='2026-12-31T18:12:00Z';
const item={id:'1',createdBy:{user:{id:oid}},createdDateTime:at,fields:{Title:oid+'-'+id+'-access',AuditPayload:JSON.stringify({version:1,kind:'portal-access',id,event:'opened'})}};
test('access receipt uses verified Microsoft creator and timestamp, not client claims',()=>{
 assert.deepEqual(parsePortalAccessItem(item),{actorId:oid,actor:oid,at,event:'opened'});
 assert.throws(()=>parsePortalAccessItem({...item,createdBy:{user:{id:other}}}));
 assert.throws(()=>parsePortalAccessItem({...item,createdBy:{}}));
});
test('only real access receipts or successful asset events indicate activity',()=>{
 const summary=summarizePortalActivity({access:[parsePortalAccessItem(item)],events:[{actorId:other,at,phase:'started'},{actorId:oid,at:'2026-12-31T18:00:00Z',phase:'succeeded'}]});
 assert.equal(summary.size,1);assert.equal(summary.get(oid).source,'Portal session');assert.equal(summary.get(oid).at,at);
});
test('access receipt is separate from asset mutations, read with authenticated metadata',async()=>{
 const config={siteId:'tritonstonela.sharepoint.com,11111111-1111-4111-8111-111111111111,22222222-2222-4222-8222-222222222222',listId:'33333333-3333-4333-8333-333333333333'};
 const journal=sharedAssetJournal(config,async(url,opts)=>{
  assert.equal(opts.headers.Authorization,'Bearer mock');
  if(opts.method==='POST'){
   const {fields}=JSON.parse(opts.body),d=JSON.parse(fields.AuditPayload);
   assert.equal(d.kind,'portal-access');assert.deepEqual(Object.keys(d).sort(),['event','id','kind','version']);assert.equal(fields.Title,oid+'-'+d.id+'-access');
   return new Response(JSON.stringify({...item,fields}),{status:201});
  }
  return new Response(JSON.stringify({value:[item]}),{status:200});
 });
 assert.equal((await journal.appendAccess('mock',oid)).at,at);
 const history=await journal.read('mock');assert.equal(history.events.length,0);assert.equal(history.access.length,1);assert.equal(history.skipped,0);
 const denied=sharedAssetJournal(config,async()=>new Response('{}',{status:403}));
 await assert.rejects(denied.appendAccess('mock',oid),/not confirmed/);
});
