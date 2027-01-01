import {chromium} from 'playwright';
import assert from 'node:assert/strict';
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
 assert.deepEqual(errors,[]);console.log(label+' QA passed');await page.close();
 }
} finally {await browser.close();}
