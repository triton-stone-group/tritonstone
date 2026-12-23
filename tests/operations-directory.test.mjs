import test from 'node:test';
import assert from 'node:assert/strict';
import {readDirectory} from '../operations/directory.mjs';
const signal=new AbortController().signal;
test('directory uses only known Graph endpoint, basic fields, and paginated delegated read',async()=>{
 let calls=0;
 const results=await readDirectory('fixture-token',signal,async(url,options)=>{
  assert.equal(options.headers.Authorization,'Bearer fixture-token');
  assert.equal(new URL(url).pathname,'/v1.0/users');calls++;
  if(calls===1){assert.equal(new URL(url).searchParams.get('$select'),'id,displayName,mail,userPrincipalName');return {ok:true,json:async()=>({value:[{id:'1',displayName:'Fictional Person',mail:'FIRST@example.invalid',userPrincipalName:'first@example.invalid'},{id:'guest',displayName:'Guest',userPrincipalName:'person#EXT#@example.invalid'}],'@odata.nextLink':'https://graph.microsoft.com/v1.0/users?$skiptoken=fake'})};}
  return {ok:true,json:async()=>({value:[{id:'2',displayName:'Second Person',userPrincipalName:'second@example.invalid'}]})};
 });
 assert.deepEqual(results.map(x=>x.id),['1','2']);assert.equal(results[0].mail,'first@example.invalid');assert.equal(calls,2);
});
test('directory fails closed on a denied response or untrusted pagination target',async()=>{
 await assert.rejects(readDirectory('fixture-token',signal,async()=>({ok:false})),/Directory unavailable/);
 let calls=0;await assert.rejects(readDirectory('fixture-token',signal,async()=>{calls++;return {ok:true,json:async()=>({value:[],'@odata.nextLink':'https://example.invalid/users'})}}),/pagination incomplete/);assert.equal(calls,1);
});
