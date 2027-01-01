import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {firstName,greeting,cleanLayout,defaultLayout,availableWidgets,readLayout,writeLayout} from '../dashboard/personal-dashboard.mjs';
test('greetings use first names and the device local time',()=>{
 for(const [name,hour,part] of [['Alex Example',9,'morning'],['Jordan Example',12,'afternoon'],['Taylor Example',17,'evening']]){
  assert.equal(greeting({name},new Date(2027,0,1,hour)), 'Good '+part+', '+name.split(' ')[0]+'!');
 }
 assert.equal(firstName({name:'Example, Alex'}),'Alex');
 assert.equal(firstName({name:'Other Name',idTokenClaims:{given_name:'Jordan'}}),'Jordan');
});
test('personal layout defaults and catalog do not add company permissions',()=>{
 assert.deepEqual(defaultLayout().map(w=>w.id),['quick','recent']);
 assert.deepEqual(availableWidgets({links:[{group:'assets'}],owner:false}).map(w=>w[0]),['quick','recent','clock','assets']);
 assert.deepEqual(cleanLayout([{id:'quick'},{id:'quick'},{id:'unknown'},{id:'operations',wide:false}],['quick','recent']),[{id:'quick',wide:false}]);
 assert.deepEqual(cleanLayout([],['quick','recent']),[]);
});
test('account-specific OneDrive preferences survive across independent clients; stale saves fail',async()=>{
 const state=new Map();let revision=0;
 const request=async(url,init={})=>{
  const token=init.headers?.Authorization?.split(' ').at(-1);
  if(url.startsWith('https://personal.example/'))return Response.json(state.get(url.split('/').at(-1)).document);
  assert.ok(url.startsWith('https://graph.microsoft.com/v1.0/me/drive/root:/Triton%20Portal%20Dashboard%20Preferences.json'));
  const record=state.get(token);
  if(init.method==='PUT'){
   const h=init.headers;
   if(record? h['If-Match']!==record.tag : h['If-None-Match']!=='*')return new Response(null,{status:412});
   const tag='etag-'+(++revision);state.set(token,{tag,document:JSON.parse(init.body)});return Response.json({eTag:tag});
  }
  if(!record)return new Response(null,{status:404});
  return Response.json({name:'Triton Portal Dashboard Preferences.json',file:{},eTag:record.tag,'@microsoft.graph.downloadUrl':'https://personal.example/'+token});
 };
 const signal=new AbortController().signal;
 assert.deepEqual((await readLayout('account-a',signal,request)).layout,defaultLayout());
 const custom=[{id:'clock',wide:true},{id:'recent',wide:false}];
 await writeLayout('account-a',custom,null,signal,request);
 assert.deepEqual((await readLayout('account-a',signal,request)).layout,custom);
 assert.deepEqual((await readLayout('account-b',signal,request)).layout,defaultLayout());
 await assert.rejects(writeLayout('account-a',defaultLayout(),null,signal,request),/another device/);
});
test('all new approved sessions replace the deep-link destination; active session reload does not',()=>{
 const src=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
 const block=src.slice(src.indexOf('function startSession('),src.indexOf("document.addEventListener('visibilitychange',()=>{if(!document.hidden&&microsoftAccount)"));
 const section=block.slice(block.indexOf('  if(!restoredSession){'),block.indexOf('  // Retire only'));
 for(const accessMode of ['owner','asset-operator']){
  for(const restoredSession of [null,{}]){
   const calls=[];
   vm.runInNewContext(section,{restoredSession,accessMode,portalDestinationQuery:'old',position:4,furthestPosition:5,workspaceHistory:['Private'],history:{replaceState:(...x)=>calls.push(x)},portalUrl:n=>'/tritonstone/'+(n==='Dashboard'?'':'?old'),selectRoute:()=>calls.push('selected')});
   assert.equal(calls.length,restoredSession?1:2);
   if(!restoredSession)assert.equal(calls[0][2],'/tritonstone/');
  }
 }
 assert.match(src,/employeeMode\(\)&&route!=='Dashboard'&&!operatorRoutes\(\)\.includes\(route\)/);
 assert.match(src,/nav\.replaceChildren\(drawerClose,brand,navButton\('Dashboard'\),\.\.\.modules\.map\(navButton\)\)/);
});
