import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const rosterSource=readFileSync(new URL('../devices/roster.mjs',import.meta.url),'utf8');
const quickEvidence=rosterSource.slice(rosterSource.indexOf('  function attachQuickEvidence('),rosterSource.indexOf('  async function showDetails('));
const quickStyles=rosterSource.slice(rosterSource.indexOf('.mdl-roster .mdl-result:has(>.asset-quick-evidence)'),rosterSource.indexOf('.mdl-roster .mdl-result small,.mdl-roster .mdl-result strong{'));
const baseStyles=readFileSync(new URL('../devices/roster.css',import.meta.url),'utf8');
const browser=await chromium.launch({headless:true});
try {
 for(const [label,viewport] of [['desktop',{width:1440,height:900}],['mobile',{width:390,height:844}]]){
 const page=await browser.newPage({viewport,isMobile:label==='mobile',hasTouch:label==='mobile'});
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.route('https://tile.openstreetmap.org/**',route=>route.fulfill({status:200,contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+XhOQAAAAASUVORK5CYII=','base64')}));
 let deny=false, businessWrites=0;const journal=[];
 await page.route('https://graph.microsoft.com/**',async route=>{
  const req=route.request(),path=decodeURIComponent(new URL(req.url()).pathname);
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,PUT,OPTIONS'}});
  if(path.includes('/me/drive/root:/Triton Portal Audit - Private'))return route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:'{"id":"private-folder","folder":{}}'});
  if(path.includes('/me/drive/items/private-folder:/')){
   assert.equal(req.method(),'PUT'); assert.equal(req.headers()['if-none-match'],'*');assert.equal(new URL(req.url()).searchParams.get('@microsoft.graph.conflictBehavior'),'fail');
   if(deny)return route.fulfill({status:403,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:'{"error":"denied"}'});
   journal.push(JSON.parse(req.postData()));
   return route.fulfill({status:201,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:'{"id":"private-event","createdDateTime":"2026-01-01T00:00:00Z","createdBy":{"user":{"id":"test-user","displayName":"Test User"}}}'});
  }
  if(path.includes('/Fictional:/content')){businessWrites++;return route.fulfill({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:'{"id":"test-record"}'});}
  return route.fulfill({status:404,body:'unexpected request'});
 });
 await page.goto('http://127.0.0.1:8765/tests/portal-audit-fixture.html');
 await page.getByLabel('Search audit journal').fill('Purchasing');
 assert.equal(await page.locator('.portal-audit-card').count(),1);
 assert.match(await page.locator('.portal-audit-card').innerText(),/Fictional purchase correction/);
 assert.match(await page.locator('.portal-audit-card').innerText(),/Pending/);
 assert.match(await page.locator('.portal-audit-card').innerText(),/Received/);
 await page.getByLabel('Search audit journal').fill('');
 await page.getByLabel('Filter outcome').selectOption('unconfirmed');
 assert.equal(await page.locator('.portal-audit-card').count(),1);
 assert.match(await page.locator('.portal-audit-card').innerText(),/Asset Management/);
 assert.match(await page.locator('.portal-audit-card').innerText(),/Fictional asset move/);
 assert.match(await page.locator('.portal-audit-card').innerText(),/FAKE-1/);
 assert.match(await page.locator('#asset').innerText(),/Fictional test transfer/);
 const chooser=page.getByLabel('Choose a mapped location');
 await page.getByRole('button',{name:'Fictional branch · 4 assets · A',exact:true}).waitFor();
 await chooser.selectOption('0');
 assert.equal(await page.locator('#branch').innerText(),'Fictional branch','Selecting a mapped location must immediately navigate to its card');
 assert.match(await page.locator('.branch-map-info').innerText(),/Fictional branch · 4 assets/);
 await page.locator('#branch').evaluate(el=>el.textContent='');
 await page.getByRole('button',{name:'Go to location card',exact:true}).click();
 assert.equal(await page.locator('#branch').innerText(),'Fictional branch','Explicit location card navigation must still work');
 await page.getByRole('button',{name:'Fictional branch 2 · 2 assets · B',exact:true}).click();
 assert.equal(await chooser.inputValue(),'1');
 assert.equal(await page.locator('#branch').innerText(),'Fictional branch 2');
 await page.getByRole('button',{name:'United States'}).click();
 assert.equal(await chooser.inputValue(),'');
 assert.equal(await page.getByRole('button',{name:'Go to location card',exact:true}).count(),0);
 await page.getByRole('button',{name:'Zoom in'}).click();
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+2);
 assert.equal(overflow,false,label+' horizontal overflow');
 await page.getByRole('button',{name:'Save test record'}).click();
 await page.getByText('Test saved',{exact:true}).waitFor();
 assert.equal(businessWrites,1);assert.deepEqual(journal.map(e=>e.phase),['started','succeeded']);assert.ok(!JSON.stringify(journal).includes('PRIVATE_TEST_VALUE'));assert.equal(journal[0].reason,'Fictional test reason');
 deny=true;await page.getByRole('button',{name:'Save test record'}).click();await page.getByText('Test blocked',{exact:true}).waitFor();assert.equal(businessWrites,1);
 assert.deepEqual(errors,[]);
 await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+baseStyles+'\n'+quickStyles+'</style><section class="mdl-roster night"><div class="mdl-result"><span>iPhone 16 Pro Max</span><span>Portsmouth</span><span>TEST123</span><span class="mdl-device-actions"><button>Details</button></span></div><div class="stock-device-row" style="display:flex;gap:12px"><div class="stock-info"><strong>iPhone 16 Pro Max</strong></div><button>Details</button></div></section>');
 await page.evaluate(async source=>{
  const {snapshotQuickLook,consoleShortcut}=await import('/devices/quick-look.mjs');
  const {attQuickLook,parseAttSnapshot,indexAttPortalIdentifiers}=await import('/devices/att-inventory.mjs');
  const {intuneQuickLook,intuneDeviceHref,parseIntuneSnapshot,indexPortalIdentifiers}=await import('/devices/intune-inventory.mjs');
  const node=(tag,text='',cls='')=>{const e=document.createElement(tag);e.textContent=text;e.className=cls;return e};
  const integrationBrandBase=new URL('/assets/integration-brands/',location.href);
  let admin=true,demo=false,ready=true,preview=false,loadGeneration=1,signal={aborted:false};
  const appleAsset=r=>/iphone/i.test(r.model),displayPhone=v=>v||'',workspaceSerial=v=>v?.trim().toUpperCase()||'';
  const record={model:'iPhone 16 Pro Max',serial:'TEST123',imei:'123456789012345',phone:'(555) 555-0100',sources:[]};
  const records=[record],now=new Date().toISOString(),result=match=>({data:{devices:{TEST123:match}},time:Date.now(),stale:false});
  const attPortalIndex=()=>indexAttPortalIdentifiers(records),intunePortalIndex=()=>indexPortalIdentifiers(records);
  const getIntuneToken=async()=> 'fixture-only';
  const quickSnapshotResults={
   carrier:parseAttSnapshot({schema:1,source:'att-mobility-ebonding',complete:true,refreshedUtc:now,lines:[{phone:record.phone,serialNumber:record.serial,imei:record.imei,status:'active',statusVerifiedUtc:now}]}),
   mdm:result({serialNumber:'TEST123',imei:record.imei,enrollmentStatus:'Enrolled'}),
   abm:result({serialNumber:'TEST123',imeis:[record.imei],status:'Assigned'}),
   intune:parseIntuneSnapshot({schema:1,source:'intune',complete:true,total:1,refreshedUtc:now,devices:[{id:'00000000-0000-4000-8000-000000000001',serialNumber:'TEST123',imei:record.imei,manufacturer:'Apple',model:'iPhone 16 Pro Max',operatingSystem:'iOS',osVersion:'18',managementAgent:'mdm',deviceRegistrationState:'registered',enrolledDateTime:now,lastSyncDateTime:now,complianceState:'compliant',managedDeviceOwnerType:'company'}]})
  };
  const syncQuickSnapshotGeneration=()=>{};
  const quickRead=async kind=>quickSnapshotResults[kind];
  eval(source+'\nattachQuickEvidence(document.querySelector(".mdl-result"),record);attachQuickEvidence(document.querySelector(".stock-info"),record);');
 },quickEvidence);
 await page.waitForFunction(()=>document.querySelectorAll('.asset-quick-chip.asset-quick-tone-positive').length===8);
 assert.equal(await page.locator('.asset-quick-chip').count(),8);
 assert.equal(await page.locator('.asset-integration-brand').count(),8);
 assert.ok(await page.locator('.asset-integration-brand').evaluateAll(async imgs=>{await Promise.all(imgs.map(img=>img.decode()));return imgs.every(img=>img.naturalWidth>0);}));
 for(const strip of await page.locator('.asset-quick-evidence').all()){
  const details=strip.locator('.asset-quick-verification');
  assert.equal(await details.getAttribute('open'),null);
  assert.equal(await details.locator('.asset-quick-note').first().isVisible(),false);
  await details.locator('summary').click();
 }
 for(const [kind,value] of [['mdm','Enrolled'],['intune','Enrolled'],['apple','Assigned']]){
  const chips=page.locator('.asset-quick-chip[data-integration="'+kind+'"]');
  assert.equal(await chips.count(),2);
  for(const chip of await chips.all()){
   assert.equal(await chip.locator('b').innerText(),value);
   const note=chip.locator('..').locator('[data-verification="'+kind+'"] .asset-quick-note');
   assert.ok(await note.isVisible());
   if(kind==='intune')assert.match(await note.innerText(),/Verified/);
   assert.equal(await chip.locator('b').evaluate(e=>getComputedStyle(e).color),'rgb(72, 245, 140)');
  }
 }
 assert.equal(await page.locator('[data-integration="intune"][data-exact-device="1"]').count(),2);
 for(const details of await page.locator('.asset-quick-verification').all()){
  await details.locator('summary').click();
  assert.equal(await details.getAttribute('open'),null);
 }
 const quickOverflow=await page.evaluate(()=>({page:document.documentElement.scrollWidth-innerWidth,chips:[...document.querySelectorAll('.asset-quick-chip')].filter(e=>e.scrollWidth>e.clientWidth+2||e.getBoundingClientRect().right>e.parentElement.getBoundingClientRect().right+2).map(e=>({text:e.textContent,scroll:e.scrollWidth,client:e.clientWidth,right:e.getBoundingClientRect().right,parent:e.parentElement.getBoundingClientRect().right}))}));
 assert.ok(quickOverflow.page<=2&&!quickOverflow.chips.length,label+' quick evidence overflow: '+JSON.stringify(quickOverflow));
 assert.deepEqual(errors,[]);console.log(label+' QA passed');await page.close();
 }
} finally {await browser.close();}
