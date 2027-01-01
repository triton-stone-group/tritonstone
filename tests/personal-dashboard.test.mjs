import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {firstName,greeting,cleanLayout,defaultLayout,cleanPriorities,cleanPins,moduleCards,visibleCards,mergePins,migrateLayout,availableWidgets,readLayout,writeLayout,getDashboardToken} from '../dashboard/personal-dashboard.mjs';
test('greetings use first names and the device local time',()=>{
 for(const [name,hour,part] of [['Alex Example',9,'morning'],['Jordan Example',12,'afternoon'],['Taylor Example',17,'evening']]){
  assert.equal(greeting({name},new Date(2027,0,1,hour)), 'Good '+part+', '+name.split(' ')[0]+'!');
 }
 assert.equal(firstName({name:'Example, Alex'}),'Alex');
 assert.equal(firstName({name:'Other Name',idTokenClaims:{given_name:'Jordan'}}),'Jordan');
});
test('personal layout defaults and catalog do not add company permissions',()=>{
 assert.deepEqual(defaultLayout().map(w=>w.id),['quick','priorities']);
 assert.deepEqual(availableWidgets({links:[{group:'assets'}],owner:false}).map(w=>w[0]),['quick','recent','priorities','clock','assets']);
 assert.deepEqual(cleanLayout([{id:'quick'},{id:'quick'},{id:'unknown'},{id:'operations',wide:false}],['quick','recent']),[{id:'quick',wide:true}]);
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
 await writeLayout('account-a',custom,null,signal,request,'90210',[{id:'one',text:'Review inventory',done:false}],['inventory','assets']);
 assert.deepEqual((await readLayout('account-a',signal,request)).layout,custom);
 assert.equal((await readLayout('account-a',signal,request)).weatherZip,'90210');
 assert.equal((await readLayout('account-b',signal,request)).weatherZip,'');
 assert.deepEqual((await readLayout('account-a',signal,request)).quickPins,['inventory','assets']);
 assert.equal((await readLayout('account-b',signal,request)).quickPins,null);
 const current=await readLayout('account-a',signal,request);
 await writeLayout('account-a',current.layout,current.etag,signal,request,'23320',current.priorities,current.quickPins);
 assert.deepEqual((await readLayout('account-a',signal,request)).quickPins,['inventory','assets']);
 assert.deepEqual((await readLayout('account-a',signal,request)).priorities,[{id:'one',text:'Review inventory',done:false}]);
 assert.deepEqual((await readLayout('account-b',signal,request)).priorities,[]);
 assert.deepEqual((await readLayout('account-b',signal,request)).layout,defaultLayout());
 await assert.rejects(writeLayout('account-a',defaultLayout(),null,signal,request),/another device/);
 state.set('legacy',{tag:'legacy-etag',document:{version:1,widgets:[{id:'quick',wide:true}]}});
 assert.deepEqual((await readLayout('legacy',signal,request)).layout,[{id:'quick',wide:true}]);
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

test('dashboard uses existing admin-consented scopes silently and rejects account switches without opening a consent popup',async()=>{
 const account={homeAccountId:'a'},calls=[];
 const silent={acquireTokenSilent:async request=>{calls.push(request.scopes);return {account,accessToken:'already-consented'}},acquireTokenPopup:()=>assert.fail('must not open consent')};
 for(const write of [false,true])assert.equal(await getDashboardToken(silent,account,write,()=>true),'already-consented');
 assert.deepEqual(calls,[['Files.Read'],['Files.ReadWrite']]);
 await assert.rejects(getDashboardToken({acquireTokenSilent:async()=>{throw Error('interaction required')},acquireTokenPopup:()=>assert.fail('popup forbidden')},account,true,()=>true),/No new permission/);
 await assert.rejects(getDashboardToken({acquireTokenSilent:async()=>({account:{homeAccountId:'other'},accessToken:'other'})},account,true,()=>true),/same Triton/);
 const source=fs.readFileSync(new URL('../index.html',import.meta.url),'utf8');
 assert.match(source,/const portalSignInScopes=\['Files.Read','Files.ReadWrite','Sites.Read.All','Files.Read.All'\]/);
});

test('compact migration retains custom layouts and switches only the old default, preserves personal priorities safely',()=>{
 assert.deepEqual(migrateLayout(2,[{id:'quick'},{id:'recent'},{id:'weather',wide:true}]),defaultLayout());
 assert.deepEqual(migrateLayout(2,[{id:'clock',wide:true},{id:'weather'},{id:'quick'}]),[{id:'clock',wide:true},{id:'quick',wide:true}]);
 assert.deepEqual(migrateLayout(3,[]),[]);
 assert.deepEqual(cleanPriorities([{id:'x',text:' follow up ',done:false},{id:'x',text:'duplicate'},{id:'y',text:' '}]),[{id:'x',text:'follow up',done:false}]);
 assert.ok(!availableWidgets({links:[{route:'Task Tracker'}],owner:false}).some(w=>w[0]==='assigned'));
 assert.ok(availableWidgets({links:[{route:'Task Tracker'}],owner:false,loadAssigned:()=>{}}).some(w=>w[0]==='assigned'));
});

test('visual launcher exposes only granted main modules, and personalization preserves temporarily hidden pins',()=>{
 const links=['Asset Management','Equipment','Locations','Device Inventory','Inventory','HR: Employee Records','Task Tracker'].map(route=>({route,open:()=>route}));
 const cards=moduleCards(links);
 assert.deepEqual(cards.map(c=>c.id),['assets','inventory','tasks','hr']);
 assert.equal(cards[0].open(),'Asset Management');
 assert.equal(moduleCards([{route:'Device Inventory'}])[0].route,'Device Inventory');
 assert.deepEqual(moduleCards([{route:'Equipment'},{route:'Locations'}]),[]);
 assert.deepEqual(visibleCards(cards,['contracts','inventory','assets']).map(c=>c.id),['inventory','assets']);
 assert.deepEqual(visibleCards(cards,[]),[]);
 assert.equal(visibleCards(cards,undefined),cards);
 assert.deepEqual(cleanPins(['assets','assets','unknown']),['assets']);
 assert.deepEqual(mergePins(['inventory'],['contracts','assets'],cards.map(c=>c.id)),['inventory','contracts']);
});
