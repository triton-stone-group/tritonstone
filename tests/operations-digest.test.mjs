import test from 'node:test';
import assert from 'node:assert/strict';
import {digestSnapshot} from '../operations/digest.mjs';
test('digest is dated, aggregate only, and distinguishes unavailable data',()=>{
 const body=digestSnapshot({assets:[{person:'Fictional Person',serial:'FAKE-001'}],assetsOK:true,quality:[],transitions:[],transitionsOK:false,alerts:[{kind:'Task',date:'2026-12-20',title:'PRIVATE TASK'}],sources:[{name:'Primary asset workbook',ok:true},{name:'Transition records',ok:false}]},new Date('2026-12-23T13:00:00Z'),'https://example.invalid/?portal-section=IT+Operations+Center');
 assert.match(body,/8:00 AM/);assert.match(body,/Overdue items: 1/);assert.match(body,/Open employee transitions: Unavailable/);assert.match(body,/not an independently refreshed 8 AM inventory/);assert.doesNotMatch(body,/Fictional Person|FAKE-001|PRIVATE TASK/);
});
import {digestHtml,publishDigest,digestFilePath} from '../operations/digest.mjs';
const fake={assets:[{person:'Fictional Person',serial:'FAKE-001'}],assetsOK:true,quality:[],transitions:[],transitionsOK:false,alerts:[{kind:'Task',date:'2026-12-20',title:'PRIVATE TASK'}],sources:[{name:'Primary asset workbook',ok:true},{name:'Transition records',ok:false}]};
const date=new Date('2026-12-23T13:00:00Z'),portalURL='https://example.invalid/?portal-section=IT+Operations+Center';
test('email HTML is escaped, includes private dated summary, and does not contain identities',()=>{
 const body=digestHtml({...fake,sources:[{name:'Test <script>',ok:false}]},date,portalURL);
 assert.ok(body.startsWith('<!-- triton-operations-digest:v1 -->'));
 assert.match(body,/2026-12-23T13:00:00.000Z/);assert.match(body,/Test &lt;script&gt;/);assert.doesNotMatch(body,/Fictional Person|FAKE-001|PRIVATE TASK|<script>/);
 assert.throws(()=>digestHtml(fake,date,'http://example.invalid/'));
});
test('snapshot writes only a fixed private file using the owner token',async()=>{
 const calls=[];
 const result=await publishDigest({model:fake,date,portalURL,token:'fixture',signal:new AbortController().signal,stillCurrent:()=>true,fetcher:async(url,options)=>{calls.push([url,options]);return calls.length===1?{ok:false,status:404}:{ok:true}}});
 assert.equal(result.date,date.toISOString());assert.equal(calls.length,2);
 assert.equal(decodeURIComponent(new URL(calls[0][0]).pathname),'/v1.0/me/drive/root:'+digestFilePath);
 assert.equal(calls[1][1].method,'PUT');assert.equal(calls[1][1].headers.Authorization,'Bearer fixture');assert.doesNotMatch(calls[1][1].body,/Fictional Person|FAKE-001|PRIVATE TASK/);
});
test('existing non-digest content is not overwritten and no token goes to download host',async()=>{
 const calls=[];
 await assert.rejects(publishDigest({model:fake,date,portalURL,token:'fixture',signal:new AbortController().signal,stillCurrent:()=>true,fetcher:async(url,options)=>{calls.push([url,options]);return calls.length===1?{ok:true,json:async()=>({file:{},eTag:'etag','@microsoft.graph.downloadUrl':'https://example.invalid/download'})}:{ok:true,text:async()=>'<p>Not the digest</p>'}}}),/not a portal digest/);
 assert.equal(calls.length,2);assert.equal(calls[1][1].headers,undefined);
});
test('a newer saved snapshot wins over an older concurrent refresh; session change is denied',async()=>{
 const opts={model:fake,date,portalURL,token:'fixture',signal:new AbortController().signal,stillCurrent:()=>true};
 let calls=0;
 const result=await publishDigest({...opts,fetcher:async()=>{calls++;return calls===1?{ok:true,json:async()=>({file:{},eTag:'etag','@microsoft.graph.downloadUrl':'https://example.invalid/download'})}:{ok:true,text:async()=>digestHtml(fake,new Date(date.getTime()+1000),portalURL)}}});
 assert.equal(result.existing,true);assert.equal(calls,2);
 await assert.rejects(publishDigest({...opts,stillCurrent:()=>false,fetcher:()=>{throw Error('unexpected fetch')}}),/session changed/);
});
