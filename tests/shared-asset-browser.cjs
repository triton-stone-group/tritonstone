const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.cwd(),host='127.0.0.1';fs.mkdirSync('.audit-local',{recursive:true});
const row=(row,fields)=>({row,sheet:'MDL',fields:Object.entries(fields).map(([label,value])=>({label,key:label.toLowerCase(),value}))});
const rows=[row(12,{'Tag #':'TEST-101','Serial #':'TESTABC','Device Name':'Fictional Laptop A','Name':'Example Person A','Location':'BRANCH-A','Manufacturer':'Test Manufacturer','Device Type':'Laptop','Model':'Test Laptop','Status':'In service','Old User':'Example Former User','Notes':'12/5/25--Assigned to Example Former User. 12/14/26--Returned for repair. 12/20/26--Issued to Example Person A.'}),row(13,{'Tag #':'TEST-102','Serial #':'TESTXYZ','Device Name':'Fictional Laptop B','Name':'Example Person A','Location':'BRANCH-A','Manufacturer':'Test Manufacturer','Device Type':'Laptop','Model':'Test Laptop','Status':'In inventory'}),row(14,{'Tag #':'TEST-103','Serial #':'TESTAPPLE1','Device Name':'Fictional iPhone','Name':'Example Person A','Location':'BRANCH-A','Manufacturer':'Apple','Device Type':'Phone','Model':'iPhone 16 Pro Max','Status':'In service','IMEI':'999999999999999'})];
const key='serial=testabc|tag=test101|device=fictionallaptopa';
let edits=[['Asset key','Changed fields','Saved at UTC']];
let carrierMode='missing';
let snapshotReads=0;
const carrierRows=[{...row(3,{'Serial #':'FAKE-CELL-001','Tag #':'TEST-CELL','Device Name':'Fictional Phone','Name':'Example Person A','Location':'BRANCH-A','Device Type':'Phone','Model':'Test Phone','Cell Number':'2025550100'}),sheet:'AT&T List'},{...row(4,{'Tag #':'TEST-101','Serial #':'TESTABC','Device Name':'Fictional Laptop A','Name':'Example Person A','Location':'BRANCH-A','Device Type':'Laptop'}),sheet:'AT&T List'}];
let journal=new Map();let sharedItems=[];const fixtureOid='11111111-1111-4111-8111-111111111111';
const styles=[...fs.readFileSync('index.html','utf8').matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(x=>'<style>'+x[1]+'</style>').join('');
const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/devices/roster.css"><link rel="stylesheet" href="/assets/portal-design.css"><link rel="stylesheet" href="/assets/mobile-refinement.css">${styles}</head><body class="night"><main id="view" style="max-width:1500px;margin:0 auto;padding:10px"></main><script type="module">
import {mountRoster} from '/devices/roster.mjs';
import {configureAudit} from '/portal-audit.mjs?v=entra-history261231h';
import {discoverAuditTarget} from '/audit-target.mjs';
const admin=!new URLSearchParams(location.search).has('viewer');
configureAudit(()=>({id:'local-fixture',privatePilot:true,isOwner:admin,actorOid:'11111111-1111-4111-8111-111111111111',sharedList:()=>discoverAuditTarget({token:'fixture-only-metadata',siteName:'Fictional audit site',listName:'Fictional audit journal'}),getSharedToken:async()=> 'fixture-only-selected',getAppendToken:async()=> 'fixture-only',getReadToken:async()=> 'fixture-only'}));
const node=(tag,txt='',cls='')=>{const e=document.createElement(tag);if(txt)e.textContent=txt;if(cls)e.className=cls;return e};
await mountRoster(document.getElementById('view'),new AbortController().signal,{node,account:admin?'thumphrey@tritonstone.com':'viewer@example.invalid',userId:'fictional',assetOperator:!admin,assetGrants:admin?[]:['asset:equipment'],getToken:async()=> 'fixture-only',getPersonalToken:async()=> 'fixture-only',getWorkbookWriteToken:async()=> 'fixture-only',loadBranches:async()=>[{code:'BRANCH-A',branchName:'Test Branch A',values:{}},{code:'BRANCH-B',branchName:'Test Branch B',values:{}}]});
</script></body></html>`;
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}
 if(u.pathname==='/workbook-worker.mjs'){res.setHeader('Content-Type','text/javascript');res.end('export async function parseOffThread(type,bytes){const list=JSON.parse(new TextDecoder().decode(bytes));for(const tab of list)for(const row of tab.records||[])row.values=new Map(row.fields.map(f=>[f.key,f.value]));return list;}');return;}
 let p=path.join(root,u.pathname);
 if(!p.startsWith(root)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',p.endsWith('.mjs')?'text/javascript':p.endsWith('.css')?'text/css':'application/octet-stream');res.end(fs.readFileSync(p))
});
(async()=>{
await new Promise(resolve=>server.listen(0,host,resolve));const base='http://'+host+':'+server.address().port;
const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true,args:['--no-sandbox']});
try{
for(const size of [{width:1440,height:900},{width:390,height:844}]){
 const context=await browser.newContext({viewport:size,deviceScaleFactor:1,isMobile:size.width<500,hasTouch:size.width<500});
 const page=await context.newPage();page.setDefaultTimeout(12000);
 // Mobile Chromium exposes a layout viewport and a shifted visual viewport after scrolling/focus.
 // Use a real touch only after checking the target's visible hit point; never force an interaction.
 async function tapUI(target){
  if(size.width>=500)return target.click();
  await target.waitFor({state:'visible'});assert.ok(await target.isEnabled(),'touch target must be enabled');
  let point;
  for(let attempt=0;attempt<4;attempt++){
   point=await target.evaluate(async el=>{
   el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
   let result;
   for(let i=0;i<30;i++){
    await new Promise(resolve=>requestAnimationFrame(resolve));
    if(!el.isConnected)return {hit:false,label:'result was replaced'};
    const r=el.getBoundingClientRect(),v=visualViewport;
    const l=Math.max(r.left,v.offsetLeft),right=Math.min(r.right,v.offsetLeft+v.width),t=Math.max(r.top,v.offsetTop),bottom=Math.min(r.bottom,v.offsetTop+v.height);
    const x=(l+right)/2,y=(t+bottom)/2,hit=document.elementFromPoint(x,y);
    result={label:el.getAttribute('aria-label')||el.textContent.trim(),x:(x-v.offsetLeft)*v.scale,y:(y-v.offsetTop)*v.scale,hit:right>l&&bottom>t&&(el===hit||el.contains(hit)),viewport:{width:v.width,height:v.height,offsetLeft:v.offsetLeft,offsetTop:v.offsetTop,scale:v.scale}};
    if(result.hit)return result;
   }
   return result;
   });
   if(point.hit)break;
  }
  assert.ok(point.hit,'touch target must be hit-testable: '+JSON.stringify(point));
  assert.ok(point.x>=0&&point.y>=0&&point.x<point.viewport.width*point.viewport.scale&&point.y<point.viewport.height*point.viewport.scale,'touch must remain in the visible viewport');
  await page.touchscreen.tap(point.x,point.y);
 }
 edits=[['Asset key','Changed fields','Saved at UTC']];carrierMode='missing';snapshotReads=0;journal.clear();sharedItems=[];const errors=[];page.on('pageerror',err=>errors.push(err.message));
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),p=decodeURIComponent(url.pathname),method=req.method();
  if(url.origin===base)return route.continue();
  const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PUT,OPTIONS','access-control-allow-headers':'*'};
  const json=(data,status=200)=>route.fulfill({status,headers:cors,contentType:'application/json',body:JSON.stringify(data)});
  if(method==='OPTIONS')return route.fulfill({status:204,headers:cors});
  if(url.hostname==='fixture.invalid'&&p==='/workbook')return json([{name:'MDL',records:rows},{name:'Portal Asset Changes',records:[],changes:edits}]);
  if(url.hostname==='fixture.invalid'&&p==='/carrier')return json([{name:'AT&T List',records:carrierRows}]);
  if(url.hostname==='fixture.invalid'&&p==='/carrier-snapshot')return json({importedAt:'2026-12-20T12:00:00Z',rows:carrierRows});
  if(url.hostname==='fixture.invalid'&&p==='/people')return json({});
  if(url.hostname==='fixture.sharepoint.com'&&p==='/workspace-one-fixture'){snapshotReads++;return json({schema:1,source:'workspace-one',refreshedUtc:new Date().toISOString(),devices:{TESTAPPLE1:{serialNumber:'TESTAPPLE1',enrollmentStatus:'Enrolled',ownership:'Corporate',platform:'iOS',model:'Fictional iPhone',imei:'999999999999999'}}});}
  if(url.hostname==='fixture.sharepoint.com'&&p==='/apple-business-fixture'){snapshotReads++;return json({schema:1,source:'apple-business',refreshedUtc:new Date().toISOString(),devices:{TESTAPPLE1:{serialNumber:'TESTAPPLE1',status:'ASSIGNED',model:'Fictional iPhone',productFamily:'iPhone',imeis:['999999999999999']}}});}
  if(p.endsWith('/workspace-one-snapshot.json'))return json({'@microsoft.graph.downloadUrl':'https://fixture.sharepoint.com/workspace-one-fixture'});
  if(p.endsWith('/apple-business-snapshot.json'))return json({'@microsoft.graph.downloadUrl':'https://fixture.sharepoint.com/apple-business-fixture'});
  if(url.hostname==='cdn.sheetjs.com')return route.fulfill({status:200,headers:cors,contentType:'text/javascript',body:'export function read(){return {SheetNames:["Active List"],Sheets:{"Active List":{}}}};export const utils={sheet_to_json:()=>[["Name"],["Example Person A"],["Example Person B"]]};'});
  if(url.hostname!=='graph.microsoft.com')return route.abort();
  if(p==='/v1.0/sites'&&url.searchParams.has('search')){
   assert.equal(req.headers().authorization,'Bearer fixture-only-metadata');
   assert.equal(url.searchParams.get('search'),'Fictional audit site');
   assert.equal(url.searchParams.get('$select'),'id,displayName');
   return json({value:[{displayName:'Fictional audit site',id:'tritonstonela.sharepoint.com,22222222-2222-4222-8222-222222222222,33333333-3333-4333-8333-333333333333'}]});
  }
  if(p==='/v1.0/sites/tritonstonela.sharepoint.com,22222222-2222-4222-8222-222222222222,33333333-3333-4333-8333-333333333333/lists'){
   assert.equal(req.headers().authorization,'Bearer fixture-only-metadata');
   assert.equal(url.searchParams.get('$select'),'id,displayName');
   return json({value:[{displayName:'Fictional audit journal',id:'44444444-4444-4444-8444-444444444444'}]});
  }
  if(p.includes('/lists/44444444-4444-4444-8444-444444444444/items')){
   assert.equal(req.headers().authorization,'Bearer fixture-only-selected');
   if(method==='POST'){const fields=req.postDataJSON().fields;const item={id:String(sharedItems.length+1),fields,createdDateTime:new Date().toISOString(),createdBy:{user:{id:fixtureOid,displayName:'Microsoft-verified Test Administrator'}}};sharedItems.push(item);return json(item,201);}
   if(method==='GET')return json({value:sharedItems});
   return json({},403);
 }
 if(p.includes('/sites/tritonstonela.sharepoint.com:'))return json({id:'site123'});
  if(p.endsWith('/sites/site123/drives'))return json({value:[{id:'drive123',webUrl:'https://tritonstonela.sharepoint.com/sites/IT/Shared%20Documents'}]});
  if(p.endsWith('/AT&T List.xlsx')&&carrierMode==='live')return json({id:'carrier1',name:'AT&T List.xlsx',lastModifiedDateTime:'2026-12-23T12:00:00Z','@microsoft.graph.downloadUrl':'https://fixture.invalid/carrier'});
  if(p.endsWith('/it-att-snapshot.json')&&carrierMode==='snapshot')return json({id:'carrier2','@microsoft.graph.downloadUrl':'https://fixture.invalid/carrier-snapshot'});
  if(p.includes('MDL - Todd Staged.xlsx'))return json({id:'workbook1',name:'Fictional source.xlsx',webUrl:'https://fixture.invalid/workbook',parentReference:{id:'folder1',driveId:'drive123'},'@microsoft.graph.downloadUrl':'https://fixture.invalid/workbook'});
  if(p.includes('/root:/Triton Portal Audit - Private'))return json({id:'auditfolder',folder:{}});
  if(p.endsWith('/items/auditfolder/children'))return json({value:[...journal].map(([id,e])=>({id,name:id,file:{},createdDateTime:e.startedAt,createdBy:{user:{displayName:'Test Administrator'}}}))});
  if(p.includes('/items/auditfolder:/')&&method==='PUT'){const id=p.split('/items/auditfolder:/')[1].split(':/content')[0];const e=req.postDataJSON();journal.set(id,e);return json({id,createdDateTime:e.startedAt,createdBy:{user:{displayName:'Test Administrator'}}},201);}
  if(p.startsWith('/v1.0/me/drive/items/')&&p.endsWith('/content')){const id=p.split('/').at(-2);return journal.has(id)?json(journal.get(id)):json({},404);}
  if(p.endsWith('/tables/PortalAssetChanges'))return json({id:'table1'});
  if(p.endsWith('/tables/PortalAssetChanges/rows/add')&&method==='POST'){edits.push(...req.postDataJSON().values);return json({ok:true},201);}
  if(p.includes('KnowBe4')&&p.endsWith('/children'))return json({value:[]});
  if(p.includes('/search('))return json({value:[]});
  return json({},404);
 });
 await page.goto(base+'/?inventory=assets');
 await page.waitForFunction(()=>!document.querySelector('.mdl-actions button')?.disabled);await page.getByRole('button',{name:/^Details for /}).first().waitFor({timeout:15000});
 await page.getByRole('searchbox',{name:'Search inventory'}).fill('TESTAPPLE1');
 await page.waitForFunction(()=>{const list=document.querySelector('.mdl-results');return list&&!list.inert&&list.querySelectorAll('.mdl-audit-open').length===1&&list.querySelector('.mdl-audit-open')?.getAttribute('aria-label')==='Audit history for Fictional iPhone'});
 await tapUI(page.getByRole('button',{name:'Details for Fictional iPhone',exact:true}));
 const mobileDetail=page.locator('dialog[open]');
 await mobileDetail.getByRole('heading',{name:'Workspace ONE · read-only evidence'}).waitFor();
 await mobileDetail.getByRole('heading',{name:'Apple Business Manager · read-only evidence'}).waitFor();
 assert.ok(await mobileDetail.getByText('Enrolled',{exact:true}).isVisible());
 assert.ok(await mobileDetail.getByText('ASSIGNED',{exact:true}).isVisible());
 assert.equal(await mobileDetail.getByText(/Exact serial match/).count(),2);
 assert.equal(snapshotReads,2,'each private API snapshot read exactly once');
 assert.equal(edits.length,1,'API evidence must not write asset assignments');
 await tapUI(mobileDetail.getByRole('button',{name:'Close',exact:true}));
 await page.getByRole('searchbox',{name:'Search inventory'}).fill('TESTABC');
 await page.waitForFunction(()=>{const list=document.querySelector('.mdl-results');return list&&!list.inert&&list.querySelectorAll('.mdl-audit-open').length===1&&list.querySelector('.mdl-audit-open')?.getAttribute('aria-label')==='Audit history for Fictional Laptop A'});
 console.log('PASS',size,'both private API evidence panels, exact serial match and no inventory writes');
 await tapUI(page.getByRole('button',{name:'Audit history for Fictional Laptop A'}));
 const d=page.locator('dialog[open]');
 await d.getByRole('heading',{name:'Device audit history'}).waitFor();
 assert.ok(await d.getByText('Example Former User',{exact:true}).isVisible());
 assert.ok(await d.getByText('Current device record',{exact:true}).isVisible());
 assert.ok(await d.locator('.asset-current-grid').getByText('Example Person A',{exact:true}).isVisible());
 assert.ok(await d.locator('.asset-current-grid').getByText('BRANCH-A',{exact:true}).isVisible());
 const dimensions=await d.evaluate(el=>{const body=el.querySelector('.mdl-detail-body'),snap=el.querySelector('.asset-current-grid');return {dialogWidth:el.getBoundingClientRect().width,body:body.clientWidth,bodyScroll:body.scrollWidth,columns:getComputedStyle(snap).gridTemplateColumns,tabs:el.querySelector('.asset-tabs').scrollWidth,tabsWidth:el.querySelector('.asset-tabs').clientWidth}});
 assert.ok(dimensions.dialogWidth<=size.width);assert.ok(dimensions.bodyScroll<=dimensions.body+2,JSON.stringify(dimensions));
 await page.screenshot({path:'.audit-local/shared-device-'+size.width+'.png'});
 {
  await tapUI(d.getByRole('button',{name:'Add note / edit'}));
  await tapUI(d.getByRole('button',{name:'View assignment & device status'}));
  await d.getByLabel('Location',{exact:true}).selectOption('BRANCH-B');
  await d.getByLabel('Device status',{exact:true}).selectOption('Retired / removed from circulation');
  await d.getByLabel('Reason / note').fill('Fictional transfer and end-of-life retirement.');
  const saveButton=d.getByRole('button',{name:'Save changes',exact:true});
  await d.getByLabel('Reason / note').press('Tab');
  await tapUI(saveButton);
  try{await d.getByText('Fictional transfer and end-of-life retirement.',{exact:false}).waitFor();}catch(error){console.error('Fictional save dialog:',await d.innerText().catch(()=>page.locator('body').innerText()),'mock writes:',edits.length-1,'journal entries:',sharedItems.length,'page errors:',errors);throw error;}
  assert.equal(edits.at(-1)[0],key);
  const change=JSON.parse(edits.at(-1)[1]);assert.equal(change.location,'BRANCH-B');assert.equal(change.status,'Retired / removed from circulation');assert.equal(sharedItems.length,2);assert.equal(JSON.parse(sharedItems[0].fields.AuditPayload).phase,'started');assert.equal(JSON.parse(sharedItems[1].fields.AuditPayload).phase,'succeeded');
  assert.ok(await d.getByText('Removed from circulation',{exact:true}).isVisible());
  const fleet=await page.evaluate(async()=>{const {operationsFleet}=await import('/devices/roster.mjs');return operationsFleet({account:'thumphrey@tritonstone.com',userId:'fictional',getToken:async()=> 'fixture-only'},new AbortController().signal);});
  assert.equal(fleet.items.filter(x=>x.tag==='TEST-101').length,0,'retired asset is excluded from the active fleet');assert.ok(fleet.items.some(x=>x.tag==='TEST-102'),'active stock remains in the fleet');
  assert.equal(fleet.carrier.status,'Unavailable');
  const readFresh=()=>page.evaluate(async()=>{const {operationsFleet}=await import('/devices/roster.mjs');return operationsFleet({account:'thumphrey@tritonstone.com',userId:'fictional',getToken:async()=> 'fixture-only'},new AbortController().signal);});
  carrierMode='live';
  const live=await readFresh();assert.equal(live.carrier.status,'Live shared workbook');assert.equal(live.items.filter(x=>x.tag==='TEST-CELL').length,1);assert.equal(live.items.filter(x=>x.tag==='TEST-101').length,0,'carrier supplement must not restore retired stock');assert.ok(live.items.find(x=>x.tag==='TEST-CELL').phone);
  carrierMode='snapshot';
  const saved=await readFresh();assert.equal(saved.carrier.status,'Saved carrier snapshot');assert.equal(saved.carrier.date,'2026-12-20T12:00:00Z');assert.equal(saved.items.filter(x=>x.tag==='TEST-CELL').length,1);
  carrierMode='missing';

 }
 await tapUI(d.getByRole('button',{name:'Close',exact:true}));
 await page.getByRole('searchbox',{name:'Search inventory'}).fill('TESTXYZ');
 await page.waitForFunction(()=>{const list=document.querySelector('.mdl-results');return list&&!list.inert&&list.querySelectorAll('.mdl-audit-open').length===1&&list.querySelector('.mdl-audit-open')?.getAttribute('aria-label')==='Audit history for Fictional Laptop B'});
 await tapUI(page.getByRole('button',{name:'Audit history for Fictional Laptop B'}));
 await d.getByText('No activity recorded yet',{exact:true}).waitFor();
 await tapUI(d.getByRole('button',{name:'Close',exact:true}));
 await page.reload();await page.waitForFunction(()=>!document.querySelector('.mdl-actions button')?.disabled);await page.getByRole('button',{name:/^Details for /}).first().waitFor({timeout:15000});const workspace=page.getByRole('combobox',{name:'Asset management workspace'});
 if(await workspace.isVisible())await workspace.selectOption('admin');
 else {const dashboard=page.getByRole('button',{name:'Asset dashboard',exact:true});if(await dashboard.isVisible())await tapUI(dashboard);await tapUI(page.locator('.asset-widget-main[data-asset-destination="automation"]'));}
 await tapUI(page.getByRole('navigation',{name:'Related asset management views'}).getByRole('button',{name:'Audit log',exact:true}));
 await page.getByRole('heading',{name:'Global asset audit log'}).waitFor();
 await page.getByLabel('Search activity').fill('TEST-101');
 await page.locator('.asset-history-row').first().waitFor();
 const summary=page.locator('.asset-history-row').first();
 if((await summary.locator('..').getAttribute('open'))===null)await tapUI(summary);
 await tapUI(page.getByRole('button',{name:'Open device audit history'}));
 await d.getByText('Fictional transfer and end-of-life retirement.',{exact:false}).waitFor();
 assert.ok(await d.getByText('Microsoft-verified Test Administrator',{exact:false}).isVisible());
 assert.ok(await d.locator('.asset-current-grid').getByText('BRANCH-B',{exact:true}).isVisible());
 assert.ok(await d.locator('.asset-current-grid').getByText('Retired / removed from circulation',{exact:true}).isVisible());
 await tapUI(d.getByRole('button',{name:'Close',exact:true}));
 await page.screenshot({path:'.audit-local/shared-global-'+size.width+'.png'});
 assert.deepEqual(errors,[]);
 console.log('PASS',size,dimensions,'transfer/retirement saved, reopened; global and empty history');
 await page.goto(base+'/?inventory=employee-reports&viewer=1');
 await page.getByRole('group',{name:'Equipment view'}).waitFor();
 assert.equal(await page.getByRole('region',{name:'Employee Equipment Reports'}).count(),0);
 assert.equal(await page.getByRole('button',{name:'Employee Equipment Reports',exact:true}).count(),0);
 await page.goto(base+'/?inventory=audit&viewer=1');
 const equipmentViews=page.getByRole('group',{name:'Equipment view'});await equipmentViews.waitFor();
 assert.equal(await page.getByRole('button',{name:'Audit log',exact:true}).count(),0);
 const activeList=equipmentViews.getByRole('button',{name:/^Active Devices/});if(await activeList.isEnabled())await tapUI(activeList);
 try{await page.getByRole('button',{name:'Audit history for Fictional Laptop B'}).waitFor({timeout:20000});}catch(error){console.error('Viewer fixture rendered:',(await page.locator('body').innerText()).slice(0,1800),'Page errors:',errors);throw error;}
 assert.equal(await page.getByRole('button',{name:'Audit history for Fictional Laptop A'}).count(),0,'retired record is not in active equipment');
 await tapUI(page.getByRole('button',{name:'Audit history for Fictional Laptop B'}));
 await d.getByText('Private administrator audit details are not included in this view.').waitFor();
 assert.equal(await d.getByText('Fictional transfer and end-of-life retirement.',{exact:false}).count(),0);
 await context.close();
}
}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
