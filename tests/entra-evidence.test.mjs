import test from 'node:test';
import assert from 'node:assert/strict';
import {parseEntraEvidenceItem,summarizePortalActivity} from '../shared-asset-audit.mjs';
test('owner-reviewed Entra history is deduplicated and never counted as live portal login',()=>{
const owner='11111111-1111-4111-8111-111111111111',actor='22222222-2222-4222-8222-222222222222',id='33333333-3333-4333-8333-333333333333',requestId='44444444-4444-4444-8444-444444444444';
const e={version:1,kind:'entra-authentication-evidence',source:'Microsoft Entra interactive sign-in logs',appId:'24b7adfe-8225-4789-8449-67b5b0056f11',id,actorId:actor,events:[{requestId,at:'2026-12-31T18:00:08Z',outcome:'success'}]};
const item={createdBy:{user:{id:owner}},createdDateTime:'2026-12-31T21:00:00Z',fields:{Title:owner+'-'+id+'-entra-evidence',AuditPayload:JSON.stringify(e)}};
const receipts=parseEntraEvidenceItem(item,owner);
assert.throws(()=>parseEntraEvidenceItem(item,actor));
const p=summarizePortalActivity({entra:[...receipts,...receipts]},{now:Date.parse('2026-12-31T21:02:00Z')}).get(actor);
assert.equal(p.entraCount,1);assert.equal(p.loginCount,0);assert.equal(p.activeSessions,0);assert.equal(p.lastEntra,'2026-12-31T18:00:08Z');assert.equal(p.at,null);
});