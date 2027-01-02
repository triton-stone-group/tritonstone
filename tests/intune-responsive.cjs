const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=process.cwd(),host='127.0.0.1';
const row=(row,fields)=>({row,sheet:'MDL',fields:Object.entries(fields).map(([label,value])=>({label,key:label.toLowerCase(),value}))});
const rows=[row(12,{'Tag #':'TEST-101','Serial #':'TESTABC','Device Name':'Fictional Laptop A','Name':'Example Person A','Location':'BRANCH-A','Manufacturer':'Test Manufacturer','Device Type':'Laptop','Model':'Test Laptop','Status':'In service','Old User':'Example Former User','Notes':'12/5/25--Assigned to Example Former User. 12/14/26--Returned for repair. 12/20/26--Issued to Example Person A.'}),row(13,{'Tag #':'TEST-102','Serial #':'TESTXYZ','Device Name':'Fictional Laptop B','Name':'Example Person A','Location':'BRANCH-A','Manufacturer':'Test Manufacturer','Device Type':'Laptop','Model':'Test Laptop','Status':'In inventory'})];
const iphone=(rowNum,tag,serial,model,imei,phone)=>row(rowNum,{'Tag #':tag,'Serial #':serial,'Device Name':tag+' '+model,'Name':'Example Phone User','Location':'BRANCH-A','Manufacturer':'Apple','Device Type':model.includes('iPad')?'Tablet':'Smartphone','Model':model,'IMEI':imei,'Cell Number':phone,'Status':'In service','OS':'iOS'});
rows.push(iphone(14,'ACTIVE-1','ACTIVE-SERIAL','iPhone 16 Pro','111111111111111','5550100001'),iphone(15,'UNKNOWN-1','UNKNOWN-SERIAL','iPhone 16','222222222222222','5550100002'),iphone(16,'SUSPENDED-1','SUSPENDED-SERIAL','iPhone 15','333333333333333','5550100003'),iphone(17,'WIFI-1','WIFI-SERIAL','iPad Wi-Fi only','',''));
const carrier=(rowNum,serial,imei,phone,status)=>({...row(rowNum,{'Serial #':serial,'IMEI':imei,'Cell Number':phone,'Line Status':status}),sheet:'AT&T List'});
const carrierRows=[carrier(2,'ACTIVE-SERIAL','111111111111111','5550100001','Active'),carrier(3,'UNKNOWN-SERIAL','222222222222222','5550100002',''),carrier(4,'SUSPENDED-SERIAL','333333333333333','5550100003','Suspended')];
const key='serial=testabc|tag=test101|device=fictionallaptopa';
let edits=[['Asset key','Changed fields','Saved at UTC']];
let journal=new Map();
const styles=[...fs.readFileSync('index.html','utf8').matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(x=>'<style>'+x[1]+'</style>').join('');
const html=`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/devices/roster.css"><link rel="stylesheet" href="/assets/portal-design.css"><link rel="stylesheet" href="/assets/mobile-refinement.css">${styles}</head><body class="night"><main id="view" style="max-width:1500px;margin:0 auto;padding:10px"></main><script type="module">
import {mountRoster} from '/devices/roster.mjs';
import {configureAudit} from '/portal-audit.mjs?v=audit261222c';
const admin=!new URLSearchParams(location.search).has('viewer');
configureAudit(()=>({id:'local-fixture',privatePilot:true,isOwner:admin,getAppendToken:async()=> 'fixture-only',getReadToken:async()=> 'fixture-only'}));
const node=(tag,txt='',cls='')=>{const e=document.createElement(tag);if(txt)e.textContent=txt;if(cls)e.className=cls;return e};
await mountRoster(document.getElementById('view'),new AbortController().signal,{node,account:admin?'thumphrey@tritonstone.com':'viewer@example.invalid',userId:'fictional',getToken:async()=> 'fixture-only',getIntuneToken:async()=>{throw Error('Unexpected direct Intune authentication')},getPersonalToken:async()=> 'fixture-only',getWorkbookWriteToken:async()=> 'fixture-only',loadBranches:async()=>[{code:'BRANCH-A',branchName:'Test Branch A',values:{},directions:()=>null},{code:'BRANCH-B',branchName:'Test Branch B',values:{},directions:()=>null}]});
</script></body></html>`;
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost');
 if(u.pathname==='/'){res.setHeader('Content-Type','text/html');res.end(html);return;}
 if(u.pathname==='/workbook-worker.mjs'){res.setHeader('Content-Type','text/javascript');res.end('export async function parseOffThread(type,bytes){const list=JSON.parse(new TextDecoder().decode(bytes));for(const tab of list)for(const row of tab.records||[])row.values=new Map(row.fields.map(f=>[f.key,f.value]));return list;}');return;}
 let p=path.join(root,u.pathname);
 if(!p.startsWith(root)||!fs.existsSync(p)||fs.statSync(p).isDirectory()){res.writeHead(404);res.end();return;}
 res.setHeader('Content-Type',p.endsWith('.mjs')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.svg')?'image/svg+xml':'application/octet-stream');res.end(fs.readFileSync(p))
});
(async()=>{
await new Promise(resolve=>server.listen(0,host,resolve));const base='http://'+host+':'+server.address().port;
const browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),headless:true,args:['--no-sandbox']});
try{
for(const size of [{width:1440,height:900},{width:390,height:844}]){
 const context=await browser.newContext({viewport:size,deviceScaleFactor:1,isMobile:size.width<500,hasTouch:size.width<500});
 const page=await context.newPage();page.setDefaultTimeout(12000);edits=[['Asset key','Changed fields','Saved at UTC']];journal.clear();const errors=[];page.on('pageerror',err=>errors.push(err.message));
 await context.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),p=decodeURIComponent(url.pathname),method=req.method();
  if(url.origin===base)return route.continue();
  const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PUT,OPTIONS','access-control-allow-headers':'*'};
  const json=(data,status=200)=>route.fulfill({status,headers:cors,contentType:'application/json',body:JSON.stringify(data)});
  assert.ok(['GET','HEAD','OPTIONS'].includes(method),'No mutation allowed in read-only fixture');
  if(method==='OPTIONS')return route.fulfill({status:204,headers:cors});
  if(url.hostname==='fixture.invalid'&&p==='/workbook')return json([{name:'MDL',records:rows},{name:'AT&T List',records:carrierRows},{name:'Portal Asset Changes',records:[],changes:edits}]);
  if(url.hostname==='fixture.invalid'&&p==='/people')return json({});
  if(url.hostname==='cdn.sheetjs.com')return route.fulfill({status:200,headers:cors,contentType:'text/javascript',body:'export function read(){return {SheetNames:["Active List"],Sheets:{"Active List":{}}}};export const utils={sheet_to_json:()=>[["Name"],["Example Person A"],["Example Person B"]]};'});
  if(url.hostname==='tritonstonela.sharepoint.com'&&p==='/intune-fixture'){
   const d={id:'00000000-0000-4000-8000-000000000001',serialNumber:'TESTABC',imei:'',manufacturer:'Test Manufacturer',model:'Test Laptop',operatingSystem:'Windows',osVersion:'11',managementAgent:'mdm',deviceRegistrationState:'registered',enrolledDateTime:'2026-01-01T00:00:00Z',lastSyncDateTime:new Date().toISOString(),complianceState:'compliant',managedDeviceOwnerType:'company'};
   return json({schema:1,source:'intune',complete:true,total:1,refreshedUtc:new Date().toISOString(),devices:[d]});
  }
  if(url.hostname==='tritonstonela.sharepoint.com'&&p==='/ws-fixture'){return json({schema:1,source:'workspace-one',refreshedUtc:new Date().toISOString(),devices:{'ACTIVE-SERIAL':{serialNumber:'ACTIVE-SERIAL',imei:'111111111111111',enrollmentStatus:'Enrolled',ownership:'Corporate',lastSeen:new Date().toISOString()}}});}
  if(url.hostname==='tritonstonela.sharepoint.com'&&p==='/abm-fixture'){return json({schema:1,source:'apple-business',refreshedUtc:new Date().toISOString(),devices:{'ACTIVE-SERIAL':{serialNumber:'ACTIVE-SERIAL',imeis:['111111111111111'],status:'Assigned'}}});}
  if(url.hostname!=='graph.microsoft.com')return route.abort();
  if(p.includes('intune-snapshot.json'))return json({name:'intune-snapshot.json','@microsoft.graph.downloadUrl':'https://tritonstonela.sharepoint.com/intune-fixture'});
  if(p.includes('workspace-one-snapshot.json'))return json({'@microsoft.graph.downloadUrl':'https://tritonstonela.sharepoint.com/ws-fixture'});
  if(p.includes('apple-business-snapshot.json'))return json({'@microsoft.graph.downloadUrl':'https://tritonstonela.sharepoint.com/abm-fixture'});
  if(p.includes('/sites/tritonstonela.sharepoint.com:'))return json({id:'site123'});
  if(p.endsWith('/sites/site123/drives'))return json({value:[{id:'drive123',webUrl:'https://tritonstonela.sharepoint.com/sites/IT/Shared%20Documents'}]});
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
 await page.goto(base+'/?inventory=automation');
 const panel=page.locator('.intune-health-panel');
 await panel.getByText('Daily snapshot current',{exact:false}).waitFor({timeout:20000});
 await panel.getByRole('heading',{name:'Active equipment enrollment review'}).waitFor();
 const tiles=panel.locator('.intune-review-tile');
 assert.equal(await tiles.count(),10);
 await panel.getByRole('heading',{name:'Combined asset reconciliation'}).waitFor();
 const combined=panel.getByRole('button',{name:/External identity confirmed/});
 const combinedReview=panel.getByRole('button',{name:/Unconfirmed · needs review/});
 const combinedUnmatched=panel.getByRole('button',{name:/No external match/});
 const count=async tile=>Number(await tile.locator('strong').innerText());
 assert.equal(await count(combined),2,'overlapping Workspace ONE and Apple matches count once');
 assert.equal(await count(combined)+await count(combinedReview)+await count(combinedUnmatched),6,'all six fixture assets counted exactly once');
 const enrolled=panel.getByRole('button',{name:/^1 Enrolled Exact device match$/});
 assert.equal(await enrolled.locator('strong').innerText(),'1');
 assert.equal(await panel.getByRole('button',{name:/Workspace ONE enrolled/}).locator('strong').innerText(),'1');
 const bounds=await panel.evaluate(e=>({panel:e.clientWidth,scroll:e.scrollWidth,tiles:[...e.querySelectorAll('.intune-review-tile')].map(x=>[x.clientWidth,x.scrollWidth]),body:document.documentElement.clientWidth,bodyScroll:document.documentElement.scrollWidth}));
 assert.ok(bounds.scroll<=bounds.panel+2,JSON.stringify(bounds));
 assert.ok(bounds.tiles.every(([w,s])=>s<=w+2),JSON.stringify(bounds));
 assert.ok(bounds.bodyScroll<=bounds.body+2,JSON.stringify(bounds));
 await combined.click();
 await page.locator('.mdl-result').first().waitFor();
 assert.equal(await page.locator('.mdl-result').count(),2,'combined match drill-down includes two unique assets');
 await page.goto(base+'/?inventory=automation');
 await enrolled.waitFor();
 await enrolled.click();
 const card=page.locator('.mdl-result').first();await card.waitFor();
 const chip=card.locator('[data-integration="intune"]');
 await chip.getByText('Enrolled',{exact:true}).waitFor();
 assert.match(await chip.getAttribute('href'),/managedDeviceId\/00000000-0000-4000-8000-000000000001$/);
 assert.match(await page.locator('.equipment-service-filters + .intune-sync-health').textContent(),/Daily snapshot current/);
 const brands=await card.locator('.asset-integration-brand').evaluateAll(async imgs=>{await Promise.all(imgs.map(img=>img.decode()));return imgs.map(img=>{const css=getComputedStyle(img);return {kind:img.closest('[data-integration]').dataset.integration,src:img.src,w:img.getBoundingClientRect().width,h:img.getBoundingClientRect().height,naturalWidth:img.naturalWidth,alt:img.alt,background:css.backgroundColor,border:css.borderTopWidth,radius:css.borderRadius,shadow:css.boxShadow,padding:css.padding};});});
 assert.deepEqual(brands.map(b=>b.kind).sort(),['apple','cell','intune','mdm']);
 assert.ok(brands.every(b=>b.src===base+'/assets/integration-brands/'+b.kind+'.svg?v=transparent-270102'&&b.w>=28&&b.h>=28&&b.naturalWidth>0&&b.alt===''),JSON.stringify(brands));
 assert.ok(brands.every(b=>b.background==='rgba(0, 0, 0, 0)'&&b.border==='0px'&&b.radius==='0px'&&b.shadow==='none'&&b.padding==='0px'),JSON.stringify(brands));
 assert.match(fs.readFileSync('assets/integration-brands/apple.svg','utf8'),/<path fill="#fff" d=/);
 assert.equal(await card.locator('[data-integration="cell"] .asset-cell-indicator').count(),1);
 assert.equal(await card.locator('[data-integration="cell"] .asset-cell-bar').count(),4);
 const layout=await card.evaluate(e=>({row:e.clientWidth,scroll:e.scrollWidth,chips:[...e.querySelectorAll('.asset-quick-chip')].map(x=>[x.clientWidth,x.scrollWidth]),body:document.documentElement.clientWidth,bodyScroll:document.documentElement.scrollWidth}));
 assert.ok(layout.scroll<=layout.row+2&&layout.chips.every(([w,s])=>s<=w+2)&&layout.bodyScroll<=layout.body+2,JSON.stringify(layout));
 assert.deepEqual(errors,[]);
 console.log('PASS Intune health and exact-device card',size.width,bounds,layout);
 await context.close();
}
}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1});
