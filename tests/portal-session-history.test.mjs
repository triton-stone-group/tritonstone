import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizePortalActivity,parsePortalAccessItem,sharedAssetJournal} from '../shared-asset-audit.mjs';
import {assetMatcher} from '../devices/inventory-model.mjs';
const actorId='11111111-1111-4111-8111-111111111111',sessionId='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333';
const at=(time)=>'2026-12-31T'+time+':00Z';
const e=(event,time,id=sessionId)=>({actorId,sessionId:id,at:at(time),event});
test('counts unique sign-ins and explicit sign-outs, ignores duplicate and late heartbeats',()=>{
 const rows=[e('login','15:00'),e('login','15:01'),e('heartbeat','15:05'),e('logout','15:06'),e('logout','15:07'),e('heartbeat','15:08'),e('resume','15:09',other)];
 const p=summarizePortalActivity({access:rows},{now:Date.parse(at('15:11'))}).get(actorId);
 assert.equal(p.loginCount,1);assert.equal(p.logoutCount,1);assert.equal(p.todayLogin,1);assert.equal(p.todayLogout,1);assert.equal(p.activeSessions,1);assert.equal(p.status,'active');assert.equal(p.lastLogin,at('15:00'));assert.equal(p.lastLogout,at('15:06'));
});
test('stale sessions and explicit timeouts remain distinct from logout',()=>{
 const rows=[e('login','15:00'),e('heartbeat','15:05')];
 let p=summarizePortalActivity({access:rows},{now:Date.parse(at('15:20'))}).get(actorId);
 assert.equal(p.status,'unseen');assert.equal(p.logoutCount,0);
 p=summarizePortalActivity({access:[...rows,e('timeout','15:25')]},{now:Date.parse(at('15:26'))}).get(actorId);
 assert.equal(p.status,'timed-out');assert.equal(p.timeoutCount,1);assert.equal(p.logoutCount,0);
});
test('partial employee names search immediately; exact names remain unambiguous',()=>{
 const rows=[{person:'Todd Humphrey'},{person:'Ann Smith'},{person:'Joann Smith'},{person:'Todd Humphrey'}];
 assert.deepEqual(rows.filter(assetMatcher(rows,'Tod')), [rows[0],rows[3]]);
 assert.deepEqual(rows.filter(assetMatcher(rows,'Tod Hum')), [rows[0],rows[3]]);
 assert.deepEqual(rows.filter(assetMatcher(rows,'Ann')), [rows[1]]);
});
test('server-verified access receipts retain session identity',()=>{
 const id='44444444-4444-4444-8444-444444444444';
 const row={createdBy:{user:{id:actorId,displayName:'Sample Employee'}},createdDateTime:at('15:00'),fields:{Title:actorId+'-'+id+'-access',AuditPayload:JSON.stringify({version:2,kind:'portal-access',id,sessionId,event:'login'})}};
 assert.equal(parsePortalAccessItem(row).sessionId,sessionId);
 assert.throws(()=>parsePortalAccessItem({...row,createdBy:{user:{id:other}}}));
});
