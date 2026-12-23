import test from 'node:test';
import assert from 'node:assert/strict';
import {discoverAuditTarget} from '../audit-target.mjs';
const site='example.sharepoint.com,11111111-1111-4111-8111-111111111111,22222222-2222-4222-8222-222222222222';
const list='33333333-3333-4333-8333-333333333333';
const config={token:'fictional-token',siteName:'Fictional audit',listName:'Fictional journal'};
test('discovers exact authorized target with read-only metadata, no published resource identifiers',async()=>{
 const calls=[];const fetcher=async(url,opts)=>{calls.push([new URL(url),opts]);return new Response(JSON.stringify({value:new URL(url).pathname.endsWith('/sites')?[{id:site,displayName:config.siteName},{id:'irrelevant',displayName:'Other'}]:[{id:list,displayName:config.listName}]}))};
 assert.deepEqual(await discoverAuditTarget({...config,fetcher}),{siteId:site,listId:list});
 assert.equal(calls.length,2);
 assert.ok(calls.every(([u,o])=>u.origin==='https://graph.microsoft.com'&&u.searchParams.get('$select')==='id,displayName'&&!o.method&&o.redirect==='error'));
});
test('rejects duplicate exact audit sites before looking up a list',async()=>{
 let calls=0;await assert.rejects(discoverAuditTarget({...config,fetcher:async()=>{calls++;return new Response(JSON.stringify({value:[{id:site,displayName:config.siteName},{id:site,displayName:config.siteName}]}))}}),/exactly one/);assert.equal(calls,1);
});
test('rejects cross-origin pagination without passing the bearer token there',async()=>{
 let calls=0;await assert.rejects(discoverAuditTarget({...config,fetcher:async()=>{calls++;return new Response(JSON.stringify({value:[],'@odata.nextLink':'https://example.org/sites'}))}}),/continuation/);assert.equal(calls,1);
});
test('session changes prevent target use',async()=>assert.rejects(discoverAuditTarget({...config,checkSession:()=>false,fetcher:async()=>{throw Error('unexpected')}}),/session changed/));
