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
  const req=route.request(),url=new URL(req.url()),path=decodeURIComponent(url.pathname);
  const send=(body,status=200)=>route.fulfill({status,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:JSON.stringify(body)});
  if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,PUT,OPTIONS'}});
  if(path.includes('/sites/tritonstonela.sharepoint.com:/sites/IT'))return send({id:'site-id'});
  if(path.includes('/sites/site-id/drives'))return send({value:[{id:'drive-id',webUrl:'https://tritonstonela.sharepoint.com/sites/IT/Shared%20Documents'}]});
  if(path.includes('/root:/Triton Management Portal/Portal Audit Events'))return send({id:'audit-folder',folder:{}});
  if(path.includes('/items/audit-folder:/')){if(deny)return send({error:'denied'},403);journal.push(JSON.parse(req.postData()));return send({id:'event-file'},201);}
  if(path.includes('/Fictional:/content')){businessWrites++;return send({id:'test-record'},200);}
  return send({error:'Unexpected request'},404);
 });
 await page.goto('http://127.0.0.1:8765/tests/portal-audit-fixture.html');
 await page.getByLabel('Search audit journal').fill('Purchasing');
 assert.equal(await page.locator('.portal-audit-card').count(),1);
 await page.getByLabel('Search audit journal').fill('');
 await page.getByLabel('Filter outcome').selectOption('unconfirmed');
 assert.equal(await page.locator('.portal-audit-card').count(),1);
 assert.match(await page.locator('.portal-audit-card').innerText(),/Asset Management/);
 assert.match(await page.locator('#asset').innerText(),/Fictional test transfer/);
 const chooser=page.getByLabel('Choose a mapped location');await chooser.selectOption('0');
 await page.getByRole('button',{name:'Branch details & equipment'}).click();
 assert.equal(await page.locator('#branch').innerText(),'Fictional branch');
 await page.getByRole('button',{name:'United States'}).click();
 await page.getByRole('button',{name:'Zoom in'}).click();
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+2);
 assert.equal(overflow,false,label+' horizontal overflow');
 await page.getByRole('button',{name:'Save test record'}).click();
 await page.getByText('Test saved',{exact:true}).waitFor();
 assert.equal(businessWrites,1);assert.deepEqual(journal.map(e=>e.phase),['started','succeeded']);assert.ok(!JSON.stringify(journal).includes('PRIVATE_TEST_VALUE'));
 deny=true;await page.getByRole('button',{name:'Save test record'}).click();await page.getByText('Test blocked',{exact:true}).waitFor();assert.equal(businessWrites,1);
 assert.deepEqual(errors,[]);console.log(label+' QA passed');await page.close();
 }
} finally {await browser.close();}
